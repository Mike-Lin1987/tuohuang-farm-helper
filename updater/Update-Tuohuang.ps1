[CmdletBinding()]
param(
    [ValidateSet('Enable', 'Disable', 'Check', 'Status', 'Scheduled')]
    [string] $Action = 'Status'
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$script:Repo = 'Mike-Lin1987/tuohuang-farm-helper'
$script:LatestUrl = "https://api.github.com/repos/$script:Repo/releases/latest"
$script:TaskName = 'TuohuangFarmHelperUpdate'
$script:ZipLimit = 2MB
$script:FileLimit = 2MB
$script:TotalLimit = 8MB
$script:CoreScripts = @('rules.js', 'merchant.js', 'magnet.js', 'settings.js', 'game.js')
$script:Utf8 = New-Object Text.UTF8Encoding -ArgumentList $false, $true
$script:UpdaterSource = $PSCommandPath
Add-Type -AssemblyName System.IO.Compression

function Get-SafeAttributes([string] $Path) {
    try {
        $attributes = [IO.File]::GetAttributes($Path)
    } catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] {
        return $null
    }
    if ($attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Reparse point is not allowed: $Path"
    }
    return $attributes
}

function Assert-SafeDirectoryPath([string] $Path) {
    $current = New-Object IO.DirectoryInfo($Path)
    while ($null -ne $current) {
        $attributes = Get-SafeAttributes $current.FullName
        if ($null -ne $attributes -and -not ($attributes -band [IO.FileAttributes]::Directory)) {
            throw "Expected a directory: $($current.FullName)"
        }
        $current = $current.Parent
    }
}

function Test-SafeFile([string] $Path) {
    $attributes = Get-SafeAttributes $Path
    if ($null -eq $attributes) { return $false }
    if ($attributes -band [IO.FileAttributes]::Directory) { throw "Expected a file: $Path" }
    return $true
}

function Read-SafeBytes([string] $Path, [int] $Limit) {
    if (-not (Test-SafeFile $Path)) { throw "Missing file: $Path" }
    $file = [IO.File]::OpenRead($Path)
    try {
        if ($file.Length -gt $Limit) { throw "File is too large: $Path" }
        $bytes = New-Object byte[] ([int] $file.Length)
        $offset = 0
        while ($offset -lt $bytes.Length) {
            $count = $file.Read($bytes, $offset, $bytes.Length - $offset)
            if ($count -eq 0) { throw "File changed while reading: $Path" }
            $offset += $count
        }
        return ,$bytes
    } finally { $file.Dispose() }
}

function Write-AtomicBytes([string] $Path, [byte[]] $Bytes) {
    $exists = Test-SafeFile $Path
    $temp = "$Path.new"
    if (Test-SafeFile $temp) { [IO.File]::Delete($temp) }
    $stream = [IO.File]::Open($temp, 'CreateNew', 'Write', 'None')
    try {
        $stream.Write($Bytes, 0, $Bytes.Length)
        $stream.Flush($true)
    } finally { $stream.Dispose() }
    if ($exists) { [IO.File]::Replace($temp, $Path, [NullString]::Value) }
    else { [IO.File]::Move($temp, $Path) }
}

function Read-JsonFile([string] $Path, [int] $Limit) {
    $bytes = Read-SafeBytes $Path $Limit
    return ConvertFrom-Json -InputObject $script:Utf8.GetString($bytes)
}

function Write-JsonFile([string] $Path, $Value) {
    $json = ConvertTo-Json -InputObject $Value -Depth 12 -Compress
    Write-AtomicBytes $Path $script:Utf8.GetBytes($json)
}

function Get-Field($Object, [string] $Name) {
    if ($null -eq $Object) { return $null }
    $property = $Object.PSObject.Properties[$Name]
    if ($null -eq $property -or $property.Name -cne $Name) { return $null }
    return ,$property.Value
}

function ConvertTo-ReleaseVersion($Value) {
    if ($Value -isnot [string] -or $Value -cnotmatch '\A(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}\z') {
        throw 'Expected a Chrome version with three numeric components.'
    }
    $version = [version] $Value
    if ($version.Major -gt 65535 -or $version.Minor -gt 65535 -or $version.Build -gt 65535 -or $version -eq [version]'0.0.0') {
        throw 'Invalid Chrome version components.'
    }
    return $version
}

function Assert-JsonFields($Object, [string[]] $Fields) {
    if ($Object -isnot [pscustomobject]) { throw 'Expected a JSON object.' }
    foreach ($property in $Object.PSObject.Properties) {
        if ($Fields -cnotcontains $property.Name) { throw "Unexpected manifest field: $($property.Name)" }
    }
}

function Get-ManifestInfo([byte[]] $Bytes) {
    $manifest = ConvertFrom-Json -InputObject $script:Utf8.GetString($Bytes)
    Assert-JsonFields $manifest @('manifest_version', 'name', 'version', 'description', 'permissions', 'background', 'action', 'content_scripts')
    $manifestVersion = Get-Field $manifest 'manifest_version'
    $name = Get-Field $manifest 'name'
    $permissions = Get-Field $manifest 'permissions'
    if ($manifestVersion -isnot [ValueType] -or $manifestVersion -ne 3 -or
        $name -isnot [string] -or [string]::IsNullOrWhiteSpace($name) -or
        $permissions -isnot [array] -or $permissions.Count -ne 2 -or
        $permissions -cnotcontains 'activeTab' -or $permissions -cnotcontains 'scripting') {
        throw 'Unexpected extension type, name or permissions.'
    }
    $background = Get-Field $manifest 'background'
    Assert-JsonFields $background @('service_worker')
    if ((Get-Field $background 'service_worker') -cne 'background.js') { throw 'Unexpected background service worker.' }
    $action = Get-Field $manifest 'action'
    Assert-JsonFields $action @('default_title')
    if ((Get-Field $action 'default_title') -isnot [string]) { throw 'Invalid extension action.' }
    $content = Get-Field $manifest 'content_scripts'
    if ($content -isnot [array] -or $content.Count -ne 1) { throw 'Expected one game content script group.' }
    Assert-JsonFields $content[0] @('matches', 'js', 'run_at')
    $matches = Get-Field $content[0] 'matches'
    $scripts = Get-Field $content[0] 'js'
    if ($matches -isnot [array] -or $matches.Count -ne 1 -or $matches[0] -cne 'https://tuohuang.app/game/*' -or
        (Get-Field $content[0] 'run_at') -cne 'document_idle' -or
        $scripts -isnot [array] -or $scripts.Count -gt 24) {
        throw 'Unexpected content script origin, timing or file list.'
    }
    foreach ($required in $script:CoreScripts) {
        if ($scripts -cnotcontains $required) { throw "Missing required content script: $required" }
    }
    $files = @('manifest.json', 'background.js')
    foreach ($file in $scripts) {
        if ($file -isnot [string] -or $file -cnotmatch '\A[a-z][a-z0-9_-]{0,63}\.js\z' -or
            $file -match '\A(con|prn|aux|nul|com[1-9]|lpt[1-9])\.' -or $files -contains $file) {
            throw 'Invalid or duplicate local script name.'
        }
        $files += $file
    }
    $version = ConvertTo-ReleaseVersion (Get-Field $manifest 'version')
    $description = Get-Field $manifest 'description'
    if ($null -ne $description -and $description -isnot [string]) { throw 'Invalid extension description.' }
    # Re-encode the validated object so Chrome and PowerShell see the same JSON fields.
    $safeJson = ConvertTo-Json -InputObject $manifest -Depth 10 -Compress
    return @{ Name = $name; Version = $version; Files = $files; Bytes = $script:Utf8.GetBytes($safeJson) }
}

function Read-ExtensionDirectory([string] $Path) {
    Assert-SafeDirectoryPath $Path
    $manifest = Get-ManifestInfo (Read-SafeBytes (Join-Path $Path 'manifest.json') 64KB)
    $files = @([IO.Directory]::EnumerateFileSystemEntries($Path))
    if ($files.Count -ne $manifest.Files.Count) { throw 'Unexpected files in the extension directory.' }
    foreach ($file in $files) {
        if ($manifest.Files -cnotcontains [IO.Path]::GetFileName($file) -or -not (Test-SafeFile $file)) {
            throw 'Unexpected file in the extension directory.'
        }
    }
    return $manifest
}

function Get-ReleaseDetails($Release) {
    $tag = Get-Field $Release 'tag_name'
    if ((Get-Field $Release 'draft') -isnot [bool] -or (Get-Field $Release 'draft') -or
        (Get-Field $Release 'prerelease') -isnot [bool] -or (Get-Field $Release 'prerelease') -or
        $tag -isnot [string] -or -not $tag.StartsWith('v', [StringComparison]::Ordinal)) {
        throw 'GitHub did not return a stable release.'
    }
    $version = ConvertTo-ReleaseVersion $tag.Substring(1)
    $fileName = "tuohuang-farm-helper-$tag.zip"
    $url = "https://github.com/$script:Repo/releases/download/$tag/$fileName"
    $assets = @(Get-Field $Release 'assets' | ForEach-Object { $_ } | Where-Object { (Get-Field $_ 'name') -ceq $fileName })
    if ($assets.Count -ne 1) { throw 'Expected one official ZIP asset for the release.' }
    $asset = $assets[0]
    $size = Get-Field $asset 'size'
    $digest = Get-Field $asset 'digest'
    if ((Get-Field $asset 'state') -cne 'uploaded' -or (Get-Field $asset 'browser_download_url') -cne $url -or
        ($size -isnot [int] -and $size -isnot [long]) -or $size -lt 1 -or $size -gt $script:ZipLimit -or
        $digest -isnot [string] -or $digest -cnotmatch '\Asha256:[0-9a-f]{64}\z') {
        throw 'Invalid official ZIP URL, size or SHA-256 metadata.'
    }
    return @{ Version = $version; Url = $url; Size = $size; Digest = $digest.Substring(7) }
}

function Assert-AssetBytes([byte[]] $Bytes, $Asset) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $digest = [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
    if ($Bytes.Length -ne $Asset.Size -or $digest -cne $Asset.Digest) {
        throw 'Release ZIP size or SHA-256 does not match.'
    }
}

function Test-AssetRedirect([uri] $Url) {
    return $Url.Scheme -ceq 'https' -and $Url.IsDefaultPort -and -not $Url.UserInfo -and -not $Url.Fragment -and
        @('release-assets.githubusercontent.com', 'objects.githubusercontent.com') -ccontains $Url.Host -and
        $Url.AbsolutePath.StartsWith('/github-production-release-asset', [StringComparison]::Ordinal)
}

function Get-GitHubBytes([uri] $Url, [int] $Limit, [bool] $IsAsset) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    for ($redirects = 0; $redirects -le 3; $redirects++) {
        $request = [Net.WebRequest]::CreateHttp($Url)
        $request.AllowAutoRedirect = $false
        $request.Timeout = 15000
        $request.ReadWriteTimeout = 15000
        $request.UserAgent = 'TuohuangFarmHelperUpdater'
        if (-not $IsAsset) { $request.Accept = 'application/vnd.github+json' }
        try { $response = $request.GetResponse() }
        catch [Net.WebException] {
            if ($null -ne $_.Exception.Response) { $_.Exception.Response.Dispose() }
            throw
        }
        try {
            $code = [int] $response.StatusCode
            if ($code -ge 300 -and $code -lt 400) {
                $next = $null
                if (-not $IsAsset -or -not [uri]::TryCreate($response.Headers['Location'], [UriKind]::Absolute, [ref] $next) -or
                    -not (Test-AssetRedirect $next)) {
                    throw 'GitHub returned an unexpected redirect.'
                }
                $Url = $next
                continue
            }
            if ($code -ne 200 -or $response.ContentLength -gt $Limit) { throw 'Unexpected GitHub response status or size.' }
            $stream = $response.GetResponseStream()
            $memory = New-Object IO.MemoryStream
            try {
                $buffer = New-Object byte[] 8192
                $deadline = [DateTime]::UtcNow.AddSeconds(30)
                while (($count = $stream.Read($buffer, 0, $buffer.Length)) -gt 0) {
                    if ($memory.Length + $count -gt $Limit -or [DateTime]::UtcNow -gt $deadline) {
                        throw 'GitHub response exceeded the size or time limit.'
                    }
                    $memory.Write($buffer, 0, $count)
                }
                return ,$memory.ToArray()
            } finally { $stream.Dispose(); $memory.Dispose() }
        } finally { $response.Dispose() }
    }
    throw 'Too many redirects from GitHub.'
}

function Read-ReleasePackage([byte[]] $Bytes, $Asset, [string] $ExpectedName) {
    Assert-AssetBytes $Bytes $Asset
    $archiveStream = New-Object IO.MemoryStream(,$Bytes)
    try {
        $zip = New-Object IO.Compression.ZipArchive($archiveStream, [IO.Compression.ZipArchiveMode]::Read, $false)
        try {
            if ($zip.Entries.Count -gt 27) { throw 'Too many files in the release ZIP.' }
            $root = "tuohuang-farm-helper-v$($Asset.Version)/"
            $flat = $false
            $wrapped = $false
            $folderEntry = $false
            $total = 0
            $files = @{}
            foreach ($entry in $zip.Entries) {
                $path = $entry.FullName
                $type = ($entry.ExternalAttributes -shr 16) -band 0xF000
                if (($entry.ExternalAttributes -band 0x400) -ne 0) { throw 'ZIP reparse attributes are not allowed.' }
                if ($path -ceq $root) {
                    if ($folderEntry -or $entry.Length -ne 0 -or (@(0, 0x4000) -notcontains $type)) {
                        throw 'Invalid ZIP directory entry.'
                    }
                    $folderEntry = $true
                    $wrapped = $true
                    continue
                }
                if ($path.StartsWith($root, [StringComparison]::Ordinal)) {
                    $wrapped = $true
                    $path = $path.Substring($root.Length)
                } else { $flat = $true }
                if (($flat -and $wrapped) -or
                    ($path -cne 'manifest.json' -and $path -cnotmatch '\A[a-z][a-z0-9_-]{0,63}\.js\z') -or
                    ($entry.ExternalAttributes -band 0x10) -ne 0 -or
                    (@(0, 0x8000) -notcontains $type) -or $files.ContainsKey($path)) {
                    throw 'Unexpected ZIP entry or file layout.'
                }
                $limit = if ($path -ceq 'manifest.json') { 64KB } else { $script:FileLimit }
                $total += $entry.Length
                if ($entry.Length -lt 1 -or $entry.Length -gt $limit -or $total -gt $script:TotalLimit) {
                    throw 'ZIP exceeds the allowed file sizes.'
                }
                $content = New-Object byte[] ([int] $entry.Length)
                $stream = $entry.Open()
                try {
                    $offset = 0
                    while ($offset -lt $content.Length) {
                        $count = $stream.Read($content, $offset, $content.Length - $offset)
                        if ($count -eq 0) { throw 'ZIP entry ended before its declared length.' }
                        $offset += $count
                    }
                    if ($stream.ReadByte() -ne -1) { throw 'ZIP entry exceeds its declared length.' }
                } finally { $stream.Dispose() }
                $files[$path] = $content
            }
            if (-not $files.ContainsKey('manifest.json')) { throw 'Missing manifest.json in release ZIP.' }
            $manifest = Get-ManifestInfo $files['manifest.json']
            if ($manifest.Version -ne $Asset.Version -or $manifest.Name -cne $ExpectedName -or $files.Count -ne $manifest.Files.Count) {
                throw 'Release manifest version, extension name or file list does not match.'
            }
            foreach ($file in $manifest.Files) {
                if (-not $files.ContainsKey($file)) { throw "Missing manifest file in ZIP: $file" }
            }
            $files['manifest.json'] = $manifest.Bytes
            return $files
        } finally { $zip.Dispose() }
    } finally { $archiveStream.Dispose() }
}

function Test-ChromeRunning {
    $processes = [Diagnostics.Process]::GetProcessesByName('chrome')
    try { return $processes.Length -gt 0 }
    finally { foreach ($process in $processes) { $process.Dispose() } }
}

function Move-ExtensionDirectory([string] $From, [string] $To) {
    Assert-SafeDirectoryPath $From
    Assert-SafeDirectoryPath $To
    [IO.Directory]::Move($From, $To)
}

function Clear-ManagedDirectory([string] $Path) {
    Assert-SafeDirectoryPath $Path
    if (-not [IO.Directory]::Exists($Path)) { return }
    $files = @([IO.Directory]::EnumerateFileSystemEntries($Path))
    foreach ($file in $files) {
        if ([IO.Path]::GetFileName($file) -cnotmatch '\A(manifest\.json|[a-z][a-z0-9_-]{0,63}\.js)\z' -or
            -not (Test-SafeFile $file)) { throw "Unexpected file in update workspace: $file" }
    }
    foreach ($file in $files) { [IO.File]::Delete($file) }
    [IO.Directory]::Delete($Path)
}

function Write-StagedExtension([string] $Stage, [hashtable] $Files) {
    Clear-ManagedDirectory $Stage
    [void] [IO.Directory]::CreateDirectory($Stage)
    foreach ($file in $Files.Keys) {
        $stream = [IO.File]::Open((Join-Path $Stage $file), 'CreateNew', 'Write', 'None')
        try {
            $stream.Write($Files[$file], 0, $Files[$file].Length)
            $stream.Flush($true)
        } finally { $stream.Dispose() }
    }
    [void] (Read-ExtensionDirectory $Stage)
}

function Repair-InterruptedUpdate($Paths) {
    Assert-SafeDirectoryPath $Paths.Extension
    Assert-SafeDirectoryPath $Paths.Backup
    if (-not [IO.Directory]::Exists($Paths.Backup)) { return $true }
    if (Test-ChromeRunning) { return $false }
    if ([IO.Directory]::Exists($Paths.Extension)) {
        [void] (Read-ExtensionDirectory $Paths.Extension)
        Clear-ManagedDirectory $Paths.Backup
    } else {
        [void] (Read-ExtensionDirectory $Paths.Backup)
        Move-ExtensionDirectory $Paths.Backup $Paths.Extension
    }
    return $true
}

function Install-ReleasePackage($Paths, [hashtable] $Files) {
    if (Test-ChromeRunning) { return $false }
    Write-StagedExtension $Paths.Stage $Files
    if (Test-ChromeRunning) { return $false }
    Move-ExtensionDirectory $Paths.Extension $Paths.Backup
    try { Move-ExtensionDirectory $Paths.Stage $Paths.Extension }
    catch {
        Move-ExtensionDirectory $Paths.Backup $Paths.Extension
        throw
    }
    Clear-ManagedDirectory $Paths.Backup
    return $true
}

function Get-UpdatePaths([string] $Root) {
    return @{
        Root = $Root; Extension = (Join-Path $Root 'extension'); Stage = (Join-Path $Root 'extension.stage')
        Backup = (Join-Path $Root 'extension.backup'); Pending = (Join-Path $Root 'pending.json')
        State = (Join-Path $Root 'status.json'); Lock = (Join-Path $Root 'updater.lock')
        Disabled = (Join-Path $Root 'disabled')
        Script = (Join-Path $Root 'Update-Tuohuang.ps1')
    }
}

function Get-Record([string] $Path) {
    if (Test-SafeFile $Path) { return Read-JsonFile $Path (3MB) }
    return $null
}

function Get-PendingUpdate([string] $Path) {
    if (-not (Test-SafeFile $Path)) { return $null }
    try {
        $record = Read-JsonFile $Path (3MB)
        [void] (ConvertTo-ReleaseVersion (Get-Field $record 'version'))
        $size = Get-Field $record 'size'
        $digest = Get-Field $record 'digest'
        if (($size -isnot [int] -and $size -isnot [long]) -or $size -lt 1 -or $size -gt $script:ZipLimit -or
            $digest -isnot [string] -or $digest -cnotmatch '\A[0-9a-f]{64}\z' -or
            (Get-Field $record 'archive') -isnot [string]) {
            throw 'Invalid cached release record.'
        }
        return $record
    } catch {
        [IO.File]::Delete($Path)
        return $null
    }
}

function Update-Extension($Paths, [bool] $Force) {
    if (-not (Repair-InterruptedUpdate $Paths)) { return 'Close Chrome to finish the interrupted update.' }
    $current = Read-ExtensionDirectory $Paths.Extension
    $state = Get-Record $Paths.State
    $pending = Get-PendingUpdate $Paths.Pending
    $nextCheck = [long] (Get-Field $state 'nextCheck')
    $errorText = Get-Field $state 'error'
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    if ($Force -or $now -ge $nextCheck) {
        try {
            $metadata = Get-GitHubBytes $script:LatestUrl 512KB $false
            $asset = Get-ReleaseDetails (ConvertFrom-Json -InputObject $script:Utf8.GetString($metadata))
            if ($asset.Version -le $current.Version) {
                if ($null -ne $pending) { [IO.File]::Delete($Paths.Pending); $pending = $null }
            } elseif ((Get-Field $pending 'version') -cne $asset.Version.ToString() -or
                (Get-Field $pending 'digest') -cne $asset.Digest -or
                (Get-Field $pending 'size') -ne $asset.Size) {
                if ($null -ne $pending) { [IO.File]::Delete($Paths.Pending); $pending = $null }
                $bytes = Get-GitHubBytes $asset.Url $asset.Size $true
                [void] (Read-ReleasePackage $bytes $asset $current.Name)
                $record = @{ version = $asset.Version.ToString(); size = $asset.Size
                    digest = $asset.Digest; archive = [Convert]::ToBase64String($bytes) }
                Write-JsonFile $Paths.Pending $record
                $pending = Get-Record $Paths.Pending
            }
            $nextCheck = $now + 10800
            $errorText = $null
        } catch {
            $nextCheck = $now + 900
            $errorText = $_.Exception.Message
        }
    }
    $result = "Installed v$($current.Version)."
    if ($null -ne $pending) {
        $version = ConvertTo-ReleaseVersion (Get-Field $pending 'version')
        if ($version -le $current.Version) { [IO.File]::Delete($Paths.Pending) }
        elseif (Test-ChromeRunning) { $result = "v$version downloaded. Close all Chrome processes to apply it." }
        else {
            try {
                $asset = @{ Version = $version; Size = (Get-Field $pending 'size'); Digest = (Get-Field $pending 'digest') }
                $bytes = [Convert]::FromBase64String((Get-Field $pending 'archive'))
                $files = Read-ReleasePackage $bytes $asset $current.Name
            } catch {
                [IO.File]::Delete($Paths.Pending)
                throw
            }
            if (Install-ReleasePackage $Paths $files) {
                [IO.File]::Delete($Paths.Pending)
                $result = "Updated to v$version. Open Chrome to use it."
            } else { $result = "v$version downloaded. Chrome opened before installation." }
        }
    }
    if ($errorText) { $result = "$result GitHub check failed: $errorText" }
    if ((Get-Field $state 'result') -cne $result -or (Get-Field $state 'nextCheck') -ne $nextCheck) {
        Write-JsonFile $Paths.State @{ result = $result; nextCheck = $nextCheck; error = $errorText }
    }
    return $result
}

function Get-TaskConfiguration($Paths) {
    $powerShell = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $arguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "{0}" -Action Scheduled' -f $Paths.Script
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    return @{ Command = $powerShell; Arguments = $arguments; Sid = $sid }
}

function New-TaskXml($Task, [DateTime] $Start) {
    $command = [Security.SecurityElement]::Escape($Task.Command)
    $arguments = [Security.SecurityElement]::Escape($Task.Arguments)
    $boundary = $Start.ToString("yyyy-MM-dd'T'HH:mm:ss", [Globalization.CultureInfo]::InvariantCulture)
    return @"
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Checks official releases for Tuohuang Farm Helper and updates the managed extension after Chrome exits.</Description></RegistrationInfo>
  <Triggers>
    <TimeTrigger><Repetition><Interval>PT1M</Interval></Repetition><StartBoundary>$boundary</StartBoundary></TimeTrigger>
    <LogonTrigger><UserId>$($Task.Sid)</UserId></LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="User"><UserId>$($Task.Sid)</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>
    <Hidden>false</Hidden>
  </Settings>
  <Actions Context="User"><Exec><Command>$command</Command><Arguments>$arguments</Arguments></Exec></Actions>
</Task>
"@
}

function Get-OwnedTask($Task) {
    $tasks = @(Get-ScheduledTask -TaskPath '\' | Where-Object { $_.TaskName -eq $script:TaskName })
    if ($tasks.Count -eq 0) { return $null }
    $existing = $tasks[0]
    $userId = $existing.Principal.UserId
    if ($userId -notmatch '\AS-1-') {
        $identity = New-Object Security.Principal.NTAccount($userId)
        $userId = $identity.Translate([Security.Principal.SecurityIdentifier]).Value
    }
    if (@($existing.Actions).Count -ne 1 -or $existing.Actions[0].Execute -ine $Task.Command -or
        $existing.Actions[0].Arguments -cne $Task.Arguments -or $userId -ne $Task.Sid -or
        $existing.Principal.RunLevel -ne 'Limited' -or $existing.Principal.LogonType -ne 'Interactive') {
        throw 'An unrelated task already uses the updater task name.'
    }
    return $existing
}

function Enable-Updater($Paths, [string] $Bundle) {
    if (-not (Repair-InterruptedUpdate $Paths)) { throw 'Close Chrome to recover the managed extension first.' }
    $task = Get-TaskConfiguration $Paths
    $existing = Get-OwnedTask $task
    if (-not [IO.Directory]::Exists($Paths.Extension)) {
        $manifest = Read-ExtensionDirectory $Bundle
        $files = @{}
        foreach ($file in $manifest.Files) { $files[$file] = Read-SafeBytes (Join-Path $Bundle $file) $script:FileLimit }
        Write-StagedExtension $Paths.Stage $files
        Move-ExtensionDirectory $Paths.Stage $Paths.Extension
    } else { [void] (Read-ExtensionDirectory $Paths.Extension) }
    if ($script:UpdaterSource -ine $Paths.Script) {
        Write-AtomicBytes $Paths.Script (Read-SafeBytes $script:UpdaterSource 1MB)
    }
    if ($null -eq $existing) {
        $xml = New-TaskXml $task ([DateTime]::Now.AddMinutes(1))
        Register-ScheduledTask -TaskName $script:TaskName -TaskPath '\' -Xml $xml | Out-Null
    } elseif ($existing.State -eq 'Disabled') {
        Enable-ScheduledTask -InputObject $existing | Out-Null
    }
    if (Test-SafeFile $Paths.Disabled) { [IO.File]::Delete($Paths.Disabled) }
    return "Automatic updates enabled. Load this folder in chrome://extensions: $($Paths.Extension)"
}

function Invoke-Updater([string] $Mode, [string] $Root, [string] $Bundle) {
    $paths = Get-UpdatePaths $Root
    Assert-SafeDirectoryPath $Root
    if (-not [IO.Directory]::Exists($Root)) {
        if ($Mode -in @('Status', 'Disable')) { return 'Automatic updates have not been installed.' }
        if ($Mode -ne 'Enable') { throw 'Enable automatic updates first.' }
        [void] [IO.Directory]::CreateDirectory($Root)
    }
    [void] (Test-SafeFile $paths.Lock)
    try { $lock = [IO.File]::Open($paths.Lock, 'OpenOrCreate', 'ReadWrite', 'None') }
    catch [IO.IOException] { throw 'Another updater command is running, or its lock is inaccessible.' }
    try {
        switch ($Mode) {
            'Enable' { return Enable-Updater $paths $Bundle }
            'Check' { return Update-Extension $paths $true }
            'Scheduled' {
                if (Test-SafeFile $paths.Disabled) { return 'Automatic updates disabled.' }
                try { return Update-Extension $paths $false }
                catch {
                    Write-JsonFile $paths.State @{ result = ("Update error: " + $_.Exception.Message); nextCheck = 0; error = $null }
                    throw
                }
            }
            'Disable' {
                $task = Get-OwnedTask (Get-TaskConfiguration $paths)
                if ($null -ne $task -and $task.State -ne 'Disabled') {
                    Write-AtomicBytes $paths.Disabled $script:Utf8.GetBytes('disabled')
                    Disable-ScheduledTask -InputObject $task | Out-Null
                }
                return 'Automatic updates disabled. The installed extension remains in place.'
            }
            'Status' {
                $task = Get-OwnedTask (Get-TaskConfiguration $paths)
                $taskState = if ($null -eq $task) { 'Not installed' } else { $task.State }
                $record = Get-Record $paths.State
                $version = if ([IO.Directory]::Exists($paths.Extension)) { (Read-ExtensionDirectory $paths.Extension).Version }
                return "Task: $taskState. Installed version: $version. $((Get-Field $record 'result'))"
            }
        }
    } finally { $lock.Dispose() }
}

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $local = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
        if ([string]::IsNullOrEmpty($local)) { throw 'LocalAppData is unavailable.' }
        $root = Join-Path $local 'TuohuangFarmHelper'
        $bundle = Join-Path (Split-Path -Parent $PSScriptRoot) 'chrome-extension'
        $result = Invoke-Updater $Action $root $bundle
        if ($Action -ne 'Scheduled') { Write-Output $result }
    } catch {
        Write-Error -ErrorAction Continue $_.Exception.Message
        exit 1
    }
}
