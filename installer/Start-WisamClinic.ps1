$ErrorActionPreference = 'Stop'
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Node = Join-Path $AppDir 'node.exe'
$Url = 'http://127.0.0.1:3210'
$DataDir = Join-Path $env:LOCALAPPDATA 'WISAM CLINIC\data'
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$StdOut = Join-Path $DataDir 'server-startup.log'
$StdErr = Join-Path $DataDir 'server-error.log'
$LauncherLog = Join-Path $DataDir 'launcher.log'
function Write-LauncherLog([string]$Message) {
  Add-Content -Path $LauncherLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'),$Message)
}
function Test-ClinicServer {
  try {
    $response = Invoke-WebRequest -Uri "$Url/api/status" -UseBasicParsing -TimeoutSec 2
    return ($response.StatusCode -eq 200)
  } catch { return $false }
}
try {
  Write-LauncherLog "Launcher started. AppDir=$AppDir"
  if (-not (Test-ClinicServer)) {
    if (-not (Test-Path $Node)) { throw "Required runtime file node.exe was not found: $Node" }
    Write-LauncherLog "Starting bundled Node runtime."
    $process = Start-Process -FilePath $Node -ArgumentList @('server.js') -WorkingDirectory $AppDir -WindowStyle Hidden -RedirectStandardOutput $StdOut -RedirectStandardError $StdErr -PassThru
    $Ready = $false
    for ($i = 0; $i -lt 45; $i++) {
      Start-Sleep -Seconds 1
      if (Test-ClinicServer) { $Ready = $true; break }
      if ($process.HasExited) {
        $nativeError = ''
        if (Test-Path $StdErr) { $nativeError = Get-Content $StdErr -Tail 20 -ErrorAction SilentlyContinue | Out-String }
        throw "The clinic server stopped during startup. $nativeError"
      }
    }
    if (-not $Ready) {
      $details = ''
      if (Test-Path $StdErr) { $details = Get-Content $StdErr -Tail 20 -ErrorAction SilentlyContinue | Out-String }
      throw "The server did not respond within 45 seconds. Check port 3210. $details"
    }
  }
  Write-LauncherLog "Server is ready. Opening browser."
  Start-Process $Url
} catch {
  Write-LauncherLog ("ERROR: " + $_.Exception.Message)
  Add-Type -AssemblyName System.Windows.Forms
  $message = "WISAM CLINIC could not be started." + [Environment]::NewLine + [Environment]::NewLine + $_.Exception.Message + [Environment]::NewLine + [Environment]::NewLine + "Startup log: " + $LauncherLog
  [System.Windows.Forms.MessageBox]::Show($message,'WISAM CLINIC - Error',[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
  exit 1
}
