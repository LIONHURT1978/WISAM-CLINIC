Option Explicit
Dim shell, fso, appDir, nodeExe, serverFile, dataDir, logFile, url, command, i
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = fso.BuildPath(appDir, "node.exe")
serverFile = fso.BuildPath(appDir, "server.js")
url = "http://127.0.0.1:3210"
dataDir = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\WISAM CLINIC\data"
If Not fso.FolderExists(dataDir) Then
  On Error Resume Next
  fso.CreateFolder(shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\WISAM CLINIC")
  fso.CreateFolder(dataDir)
  On Error GoTo 0
End If
logFile = fso.BuildPath(dataDir, "server-startup.log")

If Not fso.FileExists(nodeExe) Or Not fso.FileExists(serverFile) Then
  MsgBox "ملفات تشغيل WISAM CLINIC غير مكتملة. أعد تثبيت البرنامج.", vbCritical, "WISAM CLINIC"
  WScript.Quit 1
End If

If Not IsServerReady() Then
  command = "cmd.exe /c """ & """" & nodeExe & """ """ & serverFile & """ >> """ & logFile & """ 2>&1"""
  shell.Run command, 0, False
  For i = 1 To 45
    WScript.Sleep 1000
    If IsServerReady() Then Exit For
  Next
End If

If IsServerReady() Then
  shell.Run url, 1, False
Else
  MsgBox "تعذر تشغيل خادم WISAM CLINIC بعد 45 ثانية." & vbCrLf & "راجع سجل التشغيل:" & vbCrLf & logFile, vbCritical, "WISAM CLINIC"
End If

Function IsServerReady()
  On Error Resume Next
  Dim http
  Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  http.setTimeouts 800, 800, 1200, 1200
  http.Open "GET", url & "/api/status", False
  http.Send
  IsServerReady = (Err.Number = 0 And http.Status = 200)
  Err.Clear
  Set http = Nothing
  On Error GoTo 0
End Function
