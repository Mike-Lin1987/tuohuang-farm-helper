param([switch] $RequireSchedulerCom)

. (Join-Path $PSScriptRoot '../updater/Update-Tuohuang.ps1')

function Assert-Equal($Expected, $Actual) {
    if ($Expected -cne $Actual) { throw "Expected [$Expected], got [$Actual]." }
}

function Assert-Fails([scriptblock] $Operation, [string] $Pattern) {
    try { & $Operation }
    catch {
        if ($_.Exception.Message -notmatch $Pattern) { throw }
        return
    }
    throw "Expected an error matching [$Pattern]."
}

function New-FixtureRelease([string] $Version, [string] $Defect = '') {
    $source = Read-ExtensionDirectory $script:Bundle
    $manifest = ConvertFrom-Json $script:Utf8.GetString($source.Bytes)
    $manifest.version = $Version
    if ($Defect -eq 'version') { $manifest.version = '0.2.18' }
    if ($Defect -eq 'permissions') { $manifest.permissions += 'downloads' }
    if ($Defect -eq 'host') { $manifest | Add-Member NoteProperty host_permissions @('https://*/*') }
    if ($Defect -eq 'origin') { $manifest.content_scripts[0].matches[0] = 'http://tuohuang.app/game/*' }
    if ($Defect -eq 'old') {
        # Pin the actual v0.2.17 layout so new scripts cannot change this historical fixture.
        $manifest.content_scripts[0].js = @('rules.js', 'merchant.js', 'magnet.js', 'settings.js', 'game.js')
    }
    if ($Defect -eq 'new-script') { $manifest.content_scripts[0].js += 'extra.js' }
    $json = ConvertTo-Json $manifest -Depth 10 -Compress
    $memory = New-Object IO.MemoryStream
    $archive = New-Object IO.Compression.ZipArchive($memory, [IO.Compression.ZipArchiveMode]::Create, $true)
    $assetName = "tuohuang-farm-helper-v$Version.zip"
    $prefix = if ($Defect -eq 'flat') { '' } else { "tuohuang-farm-helper-v$Version/" }
    if ($prefix) { [void] $archive.CreateEntry($prefix) }
    $names = @('manifest.json', 'background.js') + $manifest.content_scripts[0].js
    if ($Defect -eq 'traversal') { $names += '../escape.js' }
    if ($Defect -eq 'extra') { $names += 'undeclared.js' }
    if ($Defect -eq 'duplicate') { $names += 'game.js' }
    if ($Defect -eq 'missing') { $names = @($names | Where-Object { $_ -ne 'game.js' }) }
    foreach ($name in $names) {
        $entry = $archive.CreateEntry("$prefix$name")
        if ($Defect -eq 'link' -and $name -ceq 'game.js') { $entry.ExternalAttributes = -1610612736 }
        $bytes = if ($name -ceq 'manifest.json') { $script:Utf8.GetBytes($json) } else { $script:Utf8.GetBytes("// fixture $name") }
        $stream = $entry.Open()
        try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    }
    $archive.Dispose()
    $data = $memory.ToArray()
    $memory.Dispose()
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $digest = [BitConverter]::ToString($sha.ComputeHash($data)).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
    $url = "https://github.com/$script:Repo/releases/download/v$Version/$assetName"
    $metadata = @{ tag_name = "v$Version"; draft = $false; prerelease = $false
        assets = @(@{ name = $assetName; state = 'uploaded'; size = $data.Length; digest = "sha256:$digest"; browser_download_url = $url }) }
    return @{ Metadata = $metadata; Bytes = $data }
}

function Get-FixtureAsset($Fixture) {
    return Get-ReleaseDetails (ConvertFrom-Json (ConvertTo-Json $Fixture.Metadata -Depth 10))
}

function Get-GitHubBytes([uri] $Url, [int] $Limit, [bool] $IsAsset) {
    if ($script:Offline) { throw 'fixture offline' }
    if ($IsAsset) {
        Assert-Equal $script:Release.Metadata.assets[0].browser_download_url $Url.AbsoluteUri
        $script:Downloads++
        return ,$script:Release.Bytes
    }
    Assert-Equal $script:LatestUrl $Url.AbsoluteUri
    $script:Checks++
    return ,$script:Utf8.GetBytes((ConvertTo-Json $script:Release.Metadata -Depth 10))
}

function Test-ChromeRunning { return $script:ChromeOpen }

$script:ActualMove = (Get-Command Move-ExtensionDirectory).ScriptBlock
function Move-ExtensionDirectory([string] $From, [string] $To) {
    if ($script:FailSwap -and $From.EndsWith('extension.stage')) { throw 'fixture swap failed' }
    & $script:ActualMove $From $To
}

# All scheduled task calls are intercepted, including reads.
function Get-ScheduledTask([string] $TaskPath) { if ($null -ne $script:FakeTask) { return $script:FakeTask } }
function Register-ScheduledTask([string] $TaskName, [string] $TaskPath, [string] $Xml) {
    Assert-Equal 'TuohuangFarmHelperUpdate' $TaskName
    [xml] $definition = $Xml
    Assert-Equal 'InteractiveToken' $definition.Task.Principals.Principal.LogonType
    Assert-Equal 'LeastPrivilege' $definition.Task.Principals.Principal.RunLevel
    Assert-Equal 'false' $definition.Task.Settings.Hidden
    Assert-Equal 'IgnoreNew' $definition.Task.Settings.MultipleInstancesPolicy
    Assert-Equal 'PT1M' $definition.Task.Triggers.TimeTrigger.Repetition.Interval
    $script:FakeTask = [pscustomobject] @{
        TaskName = $TaskName
        State = 'Ready'
        Principal = [pscustomobject] @{
            UserId = $definition.Task.Principals.Principal.UserId; RunLevel = 'Limited'; LogonType = 'Interactive'
        }
        Actions = @([pscustomobject] @{ Execute = $definition.Task.Actions.Exec.Command; Arguments = $definition.Task.Actions.Exec.Arguments })
    }
}
function Disable-ScheduledTask($InputObject) { $InputObject.State = 'Disabled' }
function Enable-ScheduledTask($InputObject) { $InputObject.State = 'Ready' }

$script:Bundle = (Resolve-Path (Join-Path $PSScriptRoot '../chrome-extension')).Path
$testRoot = Join-Path ([IO.Path]::GetTempPath()) ("tuohuang-updater-test-" + [guid]::NewGuid().ToString('N'))
$root = Join-Path $testRoot 'managed'
$paths = Get-UpdatePaths $root
$script:ChromeOpen = $true
$script:FailSwap = $false
$script:Offline = $false
$script:Downloads = 0
$script:Checks = 0
$script:FakeTask = $null
$bundleManifest = Read-ExtensionDirectory $script:Bundle
$bundleVersion = $bundleManifest.Version.ToString()
$name = $bundleManifest.Name

try {
    try {
        $scheduler = New-Object -ComObject 'Schedule.Service'
        $scheduler.Connect()
        $definition = $scheduler.NewTask(0)
        $definition.XmlText = New-TaskXml (Get-TaskConfiguration $paths) ([DateTime]::Now.AddMinutes(1))
        Assert-Equal 2 $definition.Triggers.Count
        Write-Output 'PASS: unregistered Task Scheduler COM parses XML'
    } catch [UnauthorizedAccessException] {
        if ($RequireSchedulerCom) { throw }
        Write-Output 'SKIP: Task Scheduler COM connection denied in this environment'
    }
    [void] (Invoke-Updater 'Enable' $root $script:Bundle)
    Assert-Equal $bundleVersion (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    Assert-Equal 'Ready' $script:FakeTask.State
    Assert-Equal $true ([IO.File]::Exists($paths.Script))
    Assert-Equal $true ((Invoke-Updater 'Status' $root $script:Bundle) -match ('Ready.*' + [regex]::Escape($bundleVersion)))
    [void] (Invoke-Updater 'Disable' $root $script:Bundle)
    Assert-Equal 'Disabled' $script:FakeTask.State
    Assert-Equal 'Automatic updates disabled.' (Invoke-Updater 'Scheduled' $root $script:Bundle)
    [void] (Invoke-Updater 'Enable' $root $script:Bundle)
    Assert-Equal 'Ready' $script:FakeTask.State
    Write-Output 'PASS: bundled seed and scheduled task enable, status, disable and enable'

    # Start the upgrade scenarios from the same old version in this disposable installation.
    $installedManifest = Join-Path $paths.Extension 'manifest.json'
    $previous = Read-JsonFile $installedManifest 64KB
    $previous.version = '0.2.20'
    Write-JsonFile $installedManifest $previous

    $script:Release = New-FixtureRelease '0.2.17' 'old'
    $zip = Read-ReleasePackage $script:Release.Bytes (Get-FixtureAsset $script:Release) $name
    Assert-Equal 7 $zip.Count
    [void] (Invoke-Updater 'Check' $root $script:Bundle)
    Assert-Equal 0 $script:Downloads
    Assert-Equal '0.2.20' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    Write-Output 'PASS: old official package layout accepted but no downgrade'

    $script:Release = New-FixtureRelease '0.2.21' 'new-script'
    $waiting = Invoke-Updater 'Check' $root $script:Bundle
    Assert-Equal $true ($waiting -match '0\.2\.21 downloaded')
    Assert-Equal 1 $script:Downloads
    Assert-Equal '0.2.20' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    [void] (Invoke-Updater 'Scheduled' $root $script:Bundle)
    Assert-Equal 2 $script:Checks
    Assert-Equal 1 $script:Downloads
    $script:ChromeOpen = $false
    $script:Offline = $true
    [void] (Invoke-Updater 'Scheduled' $root $script:Bundle)
    Assert-Equal '0.2.21' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    Assert-Equal $true ([IO.File]::Exists((Join-Path $paths.Extension 'extra.js')))
    Assert-Equal $false ([IO.File]::Exists($paths.Pending))
    [void] (Invoke-Updater 'Check' $root $script:Bundle)
    Assert-Equal '0.2.21' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    Write-Output 'PASS: Chrome-open caching, throttling, offline apply and offline retention'

    $script:Offline = $false
    $script:Release = New-FixtureRelease '0.2.22' 'flat'
    $script:FailSwap = $true
    Assert-Fails { Invoke-Updater 'Check' $root $script:Bundle } 'fixture swap failed'
    Assert-Equal '0.2.21' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    Assert-Equal $false ([IO.Directory]::Exists($paths.Backup))
    $script:FailSwap = $false
    Move-ExtensionDirectory $paths.Extension $paths.Backup
    $script:ChromeOpen = $true
    Assert-Equal $false (Repair-InterruptedUpdate $paths)
    $script:ChromeOpen = $false
    Assert-Equal $true (Repair-InterruptedUpdate $paths)
    Assert-Equal '0.2.21' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    [void] (Invoke-Updater 'Scheduled' $root $script:Bundle)
    Assert-Equal '0.2.22' (Read-ExtensionDirectory $paths.Extension).Version.ToString()
    Write-Output 'PASS: injected rename failure, rollback, interrupted recovery and flat ZIP'

    $reject = @{
        permissions = 'permissions'; host = 'Unexpected manifest field'; origin = 'origin'
        traversal = 'ZIP entry'; extra = 'file list'; duplicate = 'ZIP entry'; missing = 'file list'
        version = 'manifest version'; link = 'ZIP entry'
    }
    foreach ($case in $reject.Keys) {
        $fixture = New-FixtureRelease '0.2.23' $case
        $asset = Get-FixtureAsset $fixture
        Assert-Fails { Read-ReleasePackage $fixture.Bytes $asset $name } $reject[$case]
    }
    $fixture = New-FixtureRelease '0.2.23'
    $asset = Get-FixtureAsset $fixture
    $fixture.Bytes[0] = 0
    Assert-Fails { Read-ReleasePackage $fixture.Bytes $asset $name } 'SHA-256'
    $fixture.Metadata.prerelease = $true
    Assert-Fails { Get-FixtureAsset $fixture } 'stable release'
    $fixture.Metadata.prerelease = $false
    $fixture.Metadata.assets[0].browser_download_url = 'https://example.com/payload.zip'
    Assert-Fails { Get-FixtureAsset $fixture } 'ZIP URL'
    Assert-Equal $false (Test-AssetRedirect 'https://release-assets.githubusercontent.com.example.org/github-production-release-asset/test')
    Assert-Equal $true (Test-AssetRedirect 'https://release-assets.githubusercontent.com/github-production-release-asset/test')
    Write-Output 'PASS: ZIP, manifest, metadata, digest and redirect rejection'

    $lock = [IO.File]::Open($paths.Lock, 'Open', 'ReadWrite', 'None')
    try { Assert-Fails { Invoke-Updater 'Check' $root $script:Bundle } 'Another updater command' }
    finally { $lock.Dispose() }
    # Read attributes only. Do not follow or modify Windows' existing compatibility junction.
    $aliasPath = Join-Path $env:SystemDrive 'Documents and Settings'
    Assert-Fails { Invoke-Updater 'Check' $aliasPath $script:Bundle } 'Reparse point'
    Write-Output 'PASS: lock contention and junction rejection'
} finally {
    $temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
    $checkedRoot = [IO.Path]::GetFullPath($testRoot)
    if ((Split-Path -Parent $checkedRoot) -ieq $temp -and
        (Split-Path -Leaf $checkedRoot) -match '\Atuohuang-updater-test-[a-f0-9]{32}\z' -and
        [IO.Directory]::Exists($checkedRoot)) {
        Assert-SafeDirectoryPath $checkedRoot
        [IO.Directory]::Delete($checkedRoot, $true)
    }
}
