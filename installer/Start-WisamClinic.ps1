$ErrorActionPreference = 'Stop'
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Node = Join-Path $AppDir 'node.exe'
$Url = 'http://127.0.0.1:3210'
$Client = New-Object System.Net.Sockets.TcpClient
try {
  $Client.Connect('127.0.0.1', 3210)
  $AlreadyRunning = $true
} catch {
  $AlreadyRunning = $false
} finally {
  $Client.Close()
}
if (-not $AlreadyRunning) {
  Start-Process -FilePath $Node -ArgumentList 'server.js' -WorkingDirectory $AppDir -WindowStyle Hidden
  $Ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
      $Check = New-Object System.Net.Sockets.TcpClient
      $Check.Connect('127.0.0.1', 3210)
      $Check.Close()
      $Ready = $true
      break
    } catch {}
  }
  if (-not $Ready) {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show('تعذر تشغيل WISAM CLINIC. يرجى إعادة تشغيل الحاسوب أو التواصل مع الدعم.','WISAM CLINIC')
    exit 1
  }
}
Start-Process $Url
