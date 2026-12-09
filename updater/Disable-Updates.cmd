@echo off
setlocal DisableDelayedExpansion
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Update-Tuohuang.ps1" -Action Disable
set "updater_exit=%ERRORLEVEL%"
pause
exit /b %updater_exit%
