Option Explicit
Dim shell, fso, appDir, psExe, psScript, command
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
psExe = shell.ExpandEnvironmentStrings("%SystemRoot%") & "\System32\WindowsPowerShell\v1.0\powershell.exe"
psScript = fso.BuildPath(appDir, "Start-WisamClinic.ps1")

If Not fso.FileExists(psExe) Then
  MsgBox "لم يتم العثور على PowerShell:" & vbCrLf & psExe, vbCritical, "WISAM CLINIC"
  WScript.Quit 1
End If
If Not fso.FileExists(psScript) Then
  MsgBox "ملف تشغيل البرنامج غير موجود:" & vbCrLf & psScript, vbCritical, "WISAM CLINIC"
  WScript.Quit 1
End If

command = Chr(34) & psExe & Chr(34) & " -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File " & Chr(34) & psScript & Chr(34)
shell.Run command, 0, False
