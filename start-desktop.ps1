$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$port = if ($env:AGENT_DESKTOP_PORT) { [int]$env:AGENT_DESKTOP_PORT } else { 7481 }
$baseUrl = "http://127.0.0.1:$port"
$pidFile = Join-Path $root '.desk-server.pid'

function Get-AgentDesktopHealth {
  try {
    return Invoke-RestMethod -Uri "$baseUrl/__desk/health" -TimeoutSec 2
  } catch {
    return $null
  }
}

function Test-AgentDesktop {
  $health = Get-AgentDesktopHealth
  return ($null -ne $health -and $health.ok -eq $true)
}

function Get-ServerCodeStamp {
  $relative = New-Object System.Collections.Generic.List[string]
  $relative.Add('server.ts')
  $serverDir = Join-Path $root 'server'
  if (Test-Path -LiteralPath $serverDir -PathType Container) {
    $names = New-Object System.Collections.Generic.List[string]
    Get-ChildItem -LiteralPath $serverDir -Filter '*.ts' -File | ForEach-Object { $names.Add($_.Name) }
    $names.Sort([System.StringComparer]::Ordinal)
    foreach ($name in $names) { $relative.Add('server/' + $name) }
  }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $stream = New-Object System.IO.MemoryStream
    foreach ($rel in $relative) {
      $full = Join-Path $root $rel
      if (-not (Test-Path -LiteralPath $full -PathType Leaf)) { continue }
      $nameBytes = [System.Text.Encoding]::UTF8.GetBytes($rel + "`n")
      $stream.Write($nameBytes, 0, $nameBytes.Length)
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $stream.Write($bytes, 0, $bytes.Length)
    }
    $hash = $sha.ComputeHash($stream.ToArray())
    return -join ($hash | ForEach-Object { $_.ToString('x2') })
  } finally {
    $sha.Dispose()
  }
}

function Stop-AgentDesktopServer {
  $stopped = $false
  if (Test-Path -LiteralPath $pidFile) {
    $deskPid = (Get-Content -LiteralPath $pidFile -TotalCount 1 -ErrorAction SilentlyContinue)
    if ($deskPid) { $deskPid = $deskPid.Trim() }
    if ($deskPid -match '^\d+$') {
      $process = Get-Process -Id ([int]$deskPid) -ErrorAction SilentlyContinue
      if ($process -and $process.ProcessName -match '^bun') {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
        $stopped = $true
      }
    }
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
  }
  try {
    $connections = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction Stop)
    foreach ($connection in $connections) {
      $process = Get-Process -Id $connection.OwningProcess -ErrorAction SilentlyContinue
      if ($process -and $process.ProcessName -match '^(bun|node)$') {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
        $stopped = $true
      }
    }
  } catch {}
  if ($stopped) {
    for ($k = 0; $k -lt 30; $k++) {
      if (-not (Test-AgentDesktop)) { break }
      Start-Sleep -Milliseconds 100
    }
  }
  return $stopped
}

function Resolve-BunExecutable {
  $candidates = New-Object System.Collections.Generic.List[string]
  if ($env:AGENT_DESKTOP_BUN_PATH) {
    $candidates.Add($env:AGENT_DESKTOP_BUN_PATH)
  }
  $bunCommands = @(Get-Command bun -All -ErrorAction SilentlyContinue)
  foreach ($command in $bunCommands) {
    if ($command.Source -and $command.Source -match '\.exe$') {
      $candidates.Add($command.Source)
    }
  }
  foreach ($command in $bunCommands) {
    if (-not $command.Source) { continue }
    $dir = Split-Path -Parent $command.Source
    if (-not $dir) { continue }
    $candidates.Add((Join-Path $dir 'node_modules\bun\bin\bun.exe'))
    $parent = Split-Path -Parent $dir
    if ($parent) {
      $candidates.Add((Join-Path $parent 'node_modules\bun\bin\bun.exe'))
    }
  }
  $candidates.Add((Join-Path $env:USERPROFILE '.bun\bin\bun.exe'))
  if ($env:BUN_INSTALL) {
    $candidates.Add((Join-Path $env:BUN_INSTALL 'bin\bun.exe'))
  }
  if ($env:APPDATA) {
    $candidates.Add((Join-Path $env:APPDATA 'npm\node_modules\bun\bin\bun.exe'))
  }
  foreach ($candidate in $candidates) {
    if ($candidate -and $candidate -match '\.exe$' -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
      return (Resolve-Path -LiteralPath $candidate).Path
    }
  }
  return $null
}

$serverStamp = Get-ServerCodeStamp
$health = Get-AgentDesktopHealth
$reuseServer = $false
if ($health -and $health.ok -eq $true) {
  if ($health.codeStamp -eq $serverStamp) {
    $reuseServer = $true
  } else {
    Write-Output 'Agent-Desktop server code changed on disk; restarting the old server process.'
    [void](Stop-AgentDesktopServer)
  }
} else {
  [void](Stop-AgentDesktopServer)
}

if (-not $reuseServer) {
  $bun = Resolve-BunExecutable
  if (-not $bun) {
    $shims = @(Get-Command bun -All -ErrorAction SilentlyContinue | Where-Object { $_.Source -and $_.Source -match '\.(ps1|cmd|bat)$' })
    if ($shims.Count -gt 0) {
      throw "Bun was found only as a script shim ($($shims[0].Source)), not bun.exe. Reinstall Bun with 'npm install -g bun' or the official installer from https://bun.sh, then run this launcher again."
    }
    throw 'Bun was not found. Install Bun 1.4+ first, then run this launcher again.'
  }

  $logFile = Join-Path $root '.agent-desktop-server.log'
  $errLog = Join-Path $root '.agent-desktop-server.err.log'
  try { Remove-Item -LiteralPath $logFile -Force -ErrorAction SilentlyContinue } catch {}
  try { Remove-Item -LiteralPath $errLog -Force -ErrorAction SilentlyContinue } catch {}
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = if ($env:ComSpec) { $env:ComSpec } else { Join-Path $env:SystemRoot 'System32\cmd.exe' }
  $psi.Arguments = '/d /s /c ""' + $bun + '" run server.ts > "' + $logFile + '" 2> "' + $errLog + '""'
  $psi.WorkingDirectory = $root
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  $launcher = [System.Diagnostics.Process]::Start($psi)
  $serverPid = $launcher.Id
  for ($j = 0; $j -lt 20; $j++) {
    Start-Sleep -Milliseconds 100
    try {
      $child = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($launcher.Id)" -ErrorAction Stop | Where-Object { $_.Name -match '^bun' } | Select-Object -First 1
      if ($child) { $serverPid = [int]$child.ProcessId; break }
    } catch {}
  }
  Set-Content -LiteralPath $pidFile -Value $serverPid -Encoding ascii

  $ready = $false
  for ($i = 0; $i -lt 200; $i++) {
    Start-Sleep -Milliseconds 300
    if (Test-AgentDesktop) {
      $ready = $true
      break
    }
  }
  if (-not $ready) {
    throw "Agent-Desktop server did not become ready on port $port. Check $errLog or run '$bun' run server.ts in this folder to inspect the error."
  }
}

$appUrl = "$baseUrl/"
$nativeHost = Join-Path $root 'desktop\AgentDesktop.exe'
if ($env:AGENT_DESKTOP_EDGE -ne '1' -and (Test-Path -LiteralPath $nativeHost -PathType Leaf)) {
  Start-Process -FilePath $nativeHost -ArgumentList @($appUrl)
  exit 0
}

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
