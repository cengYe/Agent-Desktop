@echo off
setlocal
title Stop Agent-Desktop

"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $port=7481; if($env:AGENT_DESKTOP_PORT){$port=[int]$env:AGENT_DESKTOP_PORT}; $stopped=$false; $conns=Get-NetTCPConnection -LocalPort $port -State Listen; if($conns){ foreach($procId in ($conns | Select-Object -ExpandProperty OwningProcess -Unique)){ $p=Get-Process -Id $procId; if($p){ Write-Host ('Stopping ' + $p.ProcessName + ' (PID ' + $p.Id + ')'); taskkill.exe /PID $p.Id /T /F | Out-Null; $stopped=$true } }; Start-Sleep -Seconds 1 }; $pidFile=Join-Path '%~dp0' '.desk-server.pid'; if(Test-Path -LiteralPath $pidFile){ $raw=Get-Content -LiteralPath $pidFile -TotalCount 1; if($raw){ $d=$raw.Trim(); if($d -match '^\d+$'){ $p=Get-Process -Id ([int]$d); if($p -and $p.ProcessName -match '^bun'){ Stop-Process -Id $p.Id -Force; $stopped=$true } } }; Remove-Item -LiteralPath $pidFile -Force }; if(Get-NetTCPConnection -LocalPort $port -State Listen){ Write-Host ('Port ' + $port + ' is still listening. Stop it manually.') } elseif($stopped){ Write-Host 'Agent-Desktop stopped. Anyplane on port 7480 was not changed.' } else { Write-Host ('No Agent-Desktop server is listening on port ' + $port + '.') }"
echo.
pause
exit /b 0
