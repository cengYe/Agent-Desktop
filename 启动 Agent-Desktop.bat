@echo off
setlocal
title Agent-Desktop

rem 1) Inside the Agent-Desktop folder (source or npm package): use the bundled launcher.
rem    The server also starts Anyplane (7480) automatically when it is not running.
if exist "%~dp0server.ts" if exist "%~dp0start-desktop.ps1" (
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-desktop.ps1"
  if errorlevel 1 (
    echo.
    echo Agent-Desktop failed to start. See the message above.
    pause
    exit /b 1
  )
  exit /b 0
)

rem 2) Anywhere else: use the globally installed agent-desktop command.
where agent-desktop >nul 2>nul
if not errorlevel 1 (
  echo Starting Agent-Desktop and Anyplane if needed... Keep this window open; press Ctrl+C or close it to stop.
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
