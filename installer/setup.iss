; The Windows installer. Run installer\build.ps1, which makes the build\app folder this packs.
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
[Setup]
AppId={{6E0B6B1C-52C7-4B0C-9D0B-3B6E5C1C7D41}
AppName=Patron's Favour
AppVersion={#AppVersion}
AppPublisher=Patron's Favour
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\Patrons Favour
UsePreviousAppDir=no
DisableProgramGroupPage=yes
DisableDirPage=auto
; For this user only, so Windows doesn't ask for an administrator.
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
; The second name is from before the program was called Patron's Favour.
AppMutex=PatronsFavourRunning,DMCompanionRunning
SetupIconFile=..\engine\studio\icon.ico
WizardSmallImageFile=wizard.bmp
UninstallDisplayIcon={app}\Patrons Favour.exe
UninstallDisplayName=Patron's Favour
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
OutputDir=..\build
OutputBaseFilename=Patrons-Favour-Setup

[Tasks]
Name: desktopicon; Description: "Put an icon on the desktop"

[InstallDelete]
; An update must not leave files from the last version behind.
Type: filesandordirs; Name: "{app}\app"
; Test versions were called DM Companion.
Type: filesandordirs; Name: "{localappdata}\Programs\DM Companion"
Type: files; Name: "{autoprograms}\DM Companion.lnk"
Type: files; Name: "{autodesktop}\DM Companion.lnk"

[Files]
Source: "..\build\app\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Patron's Favour"; Filename: "{app}\Patrons Favour.exe"
Name: "{autodesktop}\Patron's Favour"; Filename: "{app}\Patrons Favour.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Patrons Favour.exe"; Description: "Open Patron's Favour"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Its own settings and the downloaded voice. Trailers, in Videos\Patrons Favour, are never removed.
Type: filesandordirs; Name: "{localappdata}\Patrons Favour\window"
Type: filesandordirs; Name: "{localappdata}\Patrons Favour\narrator"
Type: files; Name: "{localappdata}\Patrons Favour\open.json"
Type: files; Name: "{localappdata}\Patrons Favour\ai.json"
Type: files; Name: "{localappdata}\Patrons Favour\Patrons Favour.mcpb"
Type: dirifempty; Name: "{localappdata}\Patrons Favour"

[Code]
// Keep the settings and voice of a test version, which was called DM Companion.
procedure CurStepChanged(Step: TSetupStep);
var Was, Dest: String;
begin
  if Step <> ssInstall then exit;
  Was := ExpandConstant('{localappdata}\DM Companion'); Dest := ExpandConstant('{localappdata}\Patrons Favour');
  if DirExists(Was) and not DirExists(Dest) then RenameFile(Was, Dest);
end;
