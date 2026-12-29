@echo off
setlocal
title Agent-Desktop

rem 1) Inside the Agent-Desktop folder (source or npm package): use the bundled launcher.
if "%~1"=="--worker" goto worker
if exist "%~dp0server.ts" if exist "%~dp0start-desktop.ps1" (
  set "AGENT_DESKTOP_LAUNCHER=%~f0"
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "$q = [char]34; $psi = New-Object System.Diagnostics.ProcessStartInfo; $psi.FileName = $env:ComSpec; $psi.Arguments = '/d /s /c ' + $q + $q + $env:AGENT_DESKTOP_LAUNCHER + $q + ' --worker' + $q; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden; [void][System.Diagnostics.Process]::Start($psi)"
  exit /b 0
)

:worker
set "AGENT_DESKTOP_LAUNCH_LOG=%TEMP%\agent-desktop-launch.log"
if exist "%~dp0server.ts" if exist "%~dp0start-desktop.ps1" (
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0start-desktop.ps1" > "%AGENT_DESKTOP_LAUNCH_LOG%" 2>&1
  if errorlevel 1 (
    "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -Command "Add-Type -AssemblyName System.Windows.Forms; $log = $env:AGENT_DESKTOP_LAUNCH_LOG; $msg = Get-Content -Raw -LiteralPath $log -ErrorAction SilentlyContinue; if ([string]::IsNullOrWhiteSpace($msg)) { $msg = 'Agent-Desktop failed to start. Check .agent-desktop-server.err.log.' }; [void][System.Windows.Forms.MessageBox]::Show($msg, 'Agent-Desktop')"
    exit /b 1
  )
  del /q "%AGENT_DESKTOP_LAUNCH_LOG%" >nul 2>nul
  exit /b 0
)

rem 2) Anywhere else: use the globally installed agent-desktop command.
where agent-desktop >nul 2>nul
if not errorlevel 1 (
  echo Starting Agent-Desktop... Keep this window open; press Ctrl+C or close it to stop.
  call agent-desktop %*
  exit /b %errorlevel%
)

echo Agent-Desktop was not found.
echo.
echo Install it first:
echo   npm install -g bun
echo   npm install -g agent-desktop
echo Or keep this bat file inside the Agent-Desktop folder and run "npm install" there once.
echo.
pause
exit /b 1
