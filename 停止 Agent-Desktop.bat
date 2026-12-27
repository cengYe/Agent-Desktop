@echo off
setlocal
title Stop Agent-Desktop

"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $stopped=$false; foreach($port in @(7481, 7480)){ $conns=Get-NetTCPConnection -LocalPort $port -State Listen; if($conns){ foreach($procId in ($conns | Select-Object -ExpandProperty OwningProcess -Unique)){ $p=Get-Process -Id $procId; if($p){ Write-Host ('Stopping ' + $p.ProcessName + ' on port ' + $port + ' (PID ' + $p.Id + ')'); taskkill.exe /PID $p.Id /T /F | Out-Null; $stopped=$true } } } }; Start-Sleep -Seconds 1; $pidFile=Join-Path '%~dp0' '.desk-server.pid'; if(Test-Path -LiteralPath $pidFile){ $raw=Get-Content -LiteralPath $pidFile -TotalCount 1; if($raw){ $d=$raw.Trim(); if($d -match '^\d+$'){ $p=Get-Process -Id ([int]$d); if($p -and $p.ProcessName -match '^bun'){ Stop-Process -Id $p.Id -Force; $stopped=$true } } }; Remove-Item -LiteralPath $pidFile -Force }; Unregister-ScheduledTask -TaskName 'AnyPlane-Watchdog' -Confirm:$false | Out-Null; $left=@(); foreach($port in @(7481, 7480)){ if(Get-NetTCPConnection -LocalPort $port -State Listen){ $left += $port } }; if($left.Count -gt 0){ Write-Host ('Ports still listening: ' + ($left -join ', ') + '. Try running this bat as administrator.') } elseif($stopped){ Write-Host 'Agent-Desktop and Anyplane stopped.' } else { Write-Host 'No Agent-Desktop or Anyplane server was listening on ports 7481/7480.' }"
echo.
pause
exit /b 0
