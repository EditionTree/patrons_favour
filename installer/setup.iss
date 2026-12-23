; The Windows installer. Run installer\build.ps1, which makes the build\app folder this packs.
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
[Setup]
AppId={{6E0B6B1C-52C7-4B0C-9D0B-3B6E5C1C7D41}
AppName=DM Companion
AppVersion={#AppVersion}
AppPublisher=DM Companion
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\DM Companion
DisableProgramGroupPage=yes
DisableDirPage=auto
; For this user only, so Windows doesn't ask for an administrator.
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
AppMutex=DMCompanionRunning
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\DM Companion.exe
UninstallDisplayName=DM Companion
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
OutputDir=..\build
OutputBaseFilename=DM-Companion-Setup

[Tasks]
Name: desktopicon; Description: "Put an icon on the desktop"

[InstallDelete]
; An update must not leave files from the last version behind.
Type: filesandordirs; Name: "{app}\app"

[Files]
Source: "..\build\app\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\DM Companion"; Filename: "{app}\DM Companion.exe"
Name: "{autodesktop}\DM Companion"; Filename: "{app}\DM Companion.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\DM Companion.exe"; Description: "Open DM Companion"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Its own settings and the downloaded voice. Trailers, in Videos\DM Companion, are never removed.
Type: filesandordirs; Name: "{localappdata}\DM Companion\window"
Type: filesandordirs; Name: "{localappdata}\DM Companion\narrator"
Type: files; Name: "{localappdata}\DM Companion\open.json"
Type: dirifempty; Name: "{localappdata}\DM Companion"
