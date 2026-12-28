@echo off
setlocal
title Stop Agent-Desktop

"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $deskPort=7481; if($env:AGENT_DESKTOP_PORT){$deskPort=[int]$env:AGENT_DESKTOP_PORT}; $stopped=$false; $conns=Get-NetTCPConnection -LocalPort $deskPort -State Listen; if($conns){ foreach($procId in ($conns | Select-Object -ExpandProperty OwningProcess -Unique)){ $p=Get-Process -Id $procId; if($p){ Write-Host ('Stopping ' + $p.ProcessName + ' on port ' + $deskPort + ' (PID ' + $p.Id + ')'); taskkill.exe /PID $p.Id /T /F | Out-Null; $stopped=$true } } }; Start-Sleep -Seconds 1; $pidFile=Join-Path '%~dp0' '.desk-server.pid'; if(Test-Path -LiteralPath $pidFile){ $raw=Get-Content -LiteralPath $pidFile -TotalCount 1; if($raw){ $d=$raw.Trim(); if($d -match '^\d+$'){ $p=Get-Process -Id ([int]$d); if($p -and $p.ProcessName -match '^bun'){ Stop-Process -Id $p.Id -Force; $stopped=$true } } }; Remove-Item -LiteralPath $pidFile -Force }; if(Get-NetTCPConnection -LocalPort $deskPort -State Listen){ Write-Host ('Port ' + $deskPort + ' is still listening. Try running this bat as administrator.') } elseif($stopped){ Write-Host ('Agent-Desktop (port ' + $deskPort + ') stopped.') } else { Write-Host ('No Agent-Desktop server was listening on port ' + $deskPort + '.') }"
echo.
pause
exit /b 0
