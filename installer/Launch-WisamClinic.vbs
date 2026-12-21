Option Explicit
Dim shell, fso, appDir, nodeExe, serverFile, dataRoot, dataDir, logFile, url, command, i
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = fso.BuildPath(appDir, "node.exe")
serverFile = fso.BuildPath(appDir, "server.js")
url = "http://127.0.0.1:3210"
dataRoot = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\WISAM CLINIC"
dataDir = fso.BuildPath(dataRoot, "data")
If Not fso.FolderExists(dataRoot) Then fso.CreateFolder(dataRoot)
If Not fso.FolderExists(dataDir) Then fso.CreateFolder(dataDir)
logFile = fso.BuildPath(dataDir, "launcher.log")

Sub LogMessage(message)
  Dim file
  On Error Resume Next
  Set file = fso.OpenTextFile(logFile, 8, True)
  file.WriteLine Now & " " & message
  file.Close
  On Error GoTo 0
End Sub

LogMessage "Launcher started. AppDir=" & appDir
If Not fso.FileExists(nodeExe) Then
  MsgBox "ملف node.exe غير موجود:" & vbCrLf & nodeExe, vbCritical, "WISAM CLINIC"
  WScript.Quit 1
End If
If Not fso.FileExists(serverFile) Then
  MsgBox "ملف server.js غير موجود:" & vbCrLf & serverFile, vbCritical, "WISAM CLINIC"
  WScript.Quit 1
End If

If Not IsServerReady() Then
  LogMessage "Server not detected. Starting bundled Node."
  command = "cmd.exe /d /s /c " & Chr(34) & Chr(34) & nodeExe & Chr(34) & " " & Chr(34) & serverFile & Chr(34) & " >> " & Chr(34) & fso.BuildPath(dataDir, "server-startup.log") & Chr(34) & " 2>&1" & Chr(34)
  LogMessage "Command=" & command
  shell.Run command, 0, False
  For i = 1 To 60
    WScript.Sleep 1000
    If IsServerReady() Then Exit For
  Next
End If

If IsServerReady() Then
  LogMessage "Server ready. Opening browser."
  shell.Run url, 1, False
Else
  LogMessage "Server did not become ready within 60 seconds."
  MsgBox "تعذر تشغيل خادم WISAM CLINIC." & vbCrLf & "سجل المشغّل:" & vbCrLf & logFile & vbCrLf & "سجل الخادم:" & vbCrLf & fso.BuildPath(dataDir, "server-startup.log"), vbCritical, "WISAM CLINIC"
End If

Function IsServerReady()
  On Error Resume Next
  Dim http
  Err.Clear
  Set http = CreateObject("MSXML2.XMLHTTP.6.0")
  If Err.Number <> 0 Then
    LogMessage "Could not create XMLHTTP: " & Err.Description
    Err.Clear
    IsServerReady = False
    Exit Function
  End If
  http.Open "GET", url & "/api/status", False
  http.Send
  IsServerReady = (Err.Number = 0 And http.Status = 200)
  If Err.Number <> 0 Then LogMessage "Health check error: " & Err.Description
  Err.Clear
  Set http = Nothing
  On Error GoTo 0
End Function
