$ErrorActionPreference = 'SilentlyContinue'

$root = $PSScriptRoot
$pidFile = Join-Path $root '.desk-server.pid'

if (Test-Path -LiteralPath $pidFile) {
  $deskPid = (Get-Content -LiteralPath $pidFile -TotalCount 1).Trim()
  if ($deskPid -match '^\d+$') {
    $process = Get-Process -Id ([int]$deskPid) -ErrorAction SilentlyContinue
    if ($process -and $process.ProcessName -match '^bun') {
      Stop-Process -Id $process.Id -Force
    }
  }
  Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}

Write-Output 'Agent-Desktop server stopped. Anyplane on port 7480 was not changed.'
