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

function Test-BackendReady {
  try {
    $health = Invoke-RestMethod -Uri "$baseUrl/__desk/health" -TimeoutSec 2
    return $health.backendReady -eq $true
  } catch {
    return $false
  }
}

function Find-AnyplaneCommand {
  $candidates = @(
    (Join-Path $root 'node_modules\.bin\anyplane.cmd'),
    (Join-Path $env:APPDATA 'npm\anyplane.cmd'),
    (Join-Path $env:USERPROFILE '.bun\bin\anyplane.exe')
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
  }
  foreach ($name in @('anyplane.cmd', 'anyplane.exe', 'anyplane')) {
    $cmd = Get-Command $name -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Source) { return $cmd.Source }
  }
  return $null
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
    throw "Agent-Desktop server did not become ready on port $port. Run bun run server.ts in this folder to inspect the error."
  }
}

if (-not (Test-BackendReady)) {
  $anyplane = Find-AnyplaneCommand
  if ($anyplane) {
    Write-Host '[..] Starting Anyplane (7480)...'
    Start-Process -FilePath $anyplane -ArgumentList @('--no-open') -WorkingDirectory $env:USERPROFILE -WindowStyle Hidden | Out-Null
  }
  $backendReady = $false
  for ($i = 0; $i -lt 50; $i++) {
    Start-Sleep -Milliseconds 300
    if (Test-BackendReady) { $backendReady = $true; break }
  }
  if ($backendReady) {
    Write-Host '[OK] Anyplane is running on 7480' -ForegroundColor Green
  } else {
    Write-Host '[warn] Anyplane (7480) is not ready. Check the Anyplane installation or start it manually.' -ForegroundColor Yellow
  }
}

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
