#define MyAppName "WISAM CLINIC"
#define MyAppVersion "1.1.0"
#define MyAppPublisher "WISAM"
#define PayloadDir "payload"

[Setup]
AppId={{B98F1F35-4D21-4F9B-8D91-3C3D6A10C742}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\Programs\WISAM CLINIC
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=output
OutputBaseFilename=WISAM-CLINIC-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
SetupIconFile=wisam-clinic.ico
UninstallDisplayIcon={app}\wisam-clinic.ico
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "arabic"; MessagesFile: "compiler:Languages\Arabic.isl"

[Tasks]
Name: "desktopicon"; Description: "إنشاء اختصار على سطح المكتب"; GroupDescription: "اختصارات إضافية:"; Flags: checkedonce

[Files]
Source: "{#PayloadDir}\node.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#PayloadDir}\server.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#PayloadDir}\package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#PayloadDir}\node_modules\*"; DestDir: "{app}\node_modules"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#PayloadDir}\public\*"; DestDir: "{app}\public"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "Start-WisamClinic.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "Launch-WisamClinic.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "wisam-clinic.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\WISAM CLINIC"; Filename: "{sys}\\wscript.exe"; Parameters: """{app}\Launch-WisamClinic.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\wisam-clinic.ico"
Name: "{autodesktop}\WISAM CLINIC"; Filename: "{sys}\\wscript.exe"; Parameters: """{app}\Launch-WisamClinic.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\wisam-clinic.ico"; Tasks: desktopicon

[Run]
Filename: "{sys}\\wscript.exe"; Parameters: """{app}\Launch-WisamClinic.vbs"""; Description: "تشغيل WISAM CLINIC الآن"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
; لا تحذف بيانات العيادة الموجودة في مجلد المستخدم.
