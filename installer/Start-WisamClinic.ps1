$ErrorActionPreference = 'Stop'
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Node = Join-Path $AppDir 'node.exe'
$Url = 'http://127.0.0.1:3210'
$DataDir = Join-Path $env:LOCALAPPDATA 'WISAM CLINIC\data'
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$StdOut = Join-Path $DataDir 'server-startup.log'
$StdErr = Join-Path $DataDir 'server-error.log'
function Test-ClinicServer {
  try {
    $response = Invoke-WebRequest -Uri "$Url/api/status" -UseBasicParsing -TimeoutSec 2
    return ($response.StatusCode -eq 200)
  } catch { return $false }
}
if (-not (Test-ClinicServer)) {
  if (-not (Test-Path $Node)) {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show("لم يتم العثور على محرك تشغيل البرنامج: $Node",'WISAM CLINIC')
    exit 1
  }
  Start-Process -FilePath $Node -ArgumentList 'server.js' -WorkingDirectory $AppDir -WindowStyle Hidden -RedirectStandardOutput $StdOut -RedirectStandardError $StdErr
  $Ready = $false
  for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Seconds 1
    if (Test-ClinicServer) { $Ready = $true; break }
  }
  if (-not $Ready) {
    $details = ''
    if (Test-Path $StdErr) { $details = Get-Content $StdErr -Tail 8 -ErrorAction SilentlyContinue | Out-String }
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show("تعذر تشغيل خادم WISAM CLINIC. سجل الخطأ: $StdErr $details",'WISAM CLINIC')
    exit 1
  }
}
Start-Process $Url
