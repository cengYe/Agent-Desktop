$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$port = if ($env:AGENT_DESKTOP_PORT) { [int]$env:AGENT_DESKTOP_PORT } else { 7481 }
$baseUrl = "http://127.0.0.1:$port"
$pidFile = Join-Path $root '.desk-server.pid'

function Test-AgentDesktop {
  try {
    $health = Invoke-RestMethod -Uri "$baseUrl/__desk/health" -TimeoutSec 2
    return $health.ok -eq $true
  } catch {
    return $false
  }
}

if (-not (Test-AgentDesktop)) {
  $bunCommand = Get-Command bun -ErrorAction SilentlyContinue
  $bun = if ($bunCommand) { $bunCommand.Source } else { Join-Path $env:USERPROFILE '.bun\bin\bun.exe' }
  if (-not $bun -or -not (Test-Path -LiteralPath $bun)) {
    throw 'Bun was not found. Install Bun 1.4+ first, then run this launcher again.'
  }

  $server = Start-Process -FilePath $bun -ArgumentList @('run', 'server.ts') -WorkingDirectory $root -WindowStyle Hidden -PassThru
  Set-Content -LiteralPath $pidFile -Value $server.Id -Encoding ascii

  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 300
    if (Test-AgentDesktop) {
      $ready = $true
      break
    }
  }
  if (-not $ready) {
    throw 'Agent-Desktop server did not become ready on port 7481. Run bun run server.ts in this folder to inspect the error.'
  }
}

try {
  $health = Invoke-RestMethod -Uri "$baseUrl/__desk/health" -TimeoutSec 2
  if ($health -and -not $health.backendReady) {
    Write-Host '[warn] Anyplane (7480) is not ready yet. Agent-Desktop keeps trying to start it; check the Anyplane installation if the page shows disconnected.' -ForegroundColor Yellow
  }
} catch {}

$appUrl = "$baseUrl/"
$edgeCandidates = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
)
$edge = $edgeCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1

if ($edge) {
  $profileDir = Join-Path $env:LOCALAPPDATA 'AgentDesktop\EdgeProfile'
  New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
  Start-Process -FilePath $edge -ArgumentList @(
    "--app=$appUrl",
    '--window-size=1440,930',
    "--user-data-dir=$profileDir",
    '--no-first-run',
    '--disable-features=msEdgeFirstRunExperience'
  )
} else {
  Start-Process $appUrl
}
