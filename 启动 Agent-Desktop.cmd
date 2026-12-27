@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-desktop.ps1"
if errorlevel 1 (
  echo.
  echo Agent-Desktop failed to start. See the message above.
  pause
)
