; CSH娘桌宠 · Inno Setup 安装包脚本
; 依赖：Inno Setup 6.5+（Windows 上安装，提供 ISCC.exe）
; 打包顺序：先 `npm run pack:win:portable`（生成 dist\CSH娘桌宠-win32-x64\）
;          再 `npm run pack:win:inno`（本脚本由 scripts/build-inno.js 调 ISCC 编译）
; 产出：dist-inno\CSH-desktop-pet-setup-<版本>.exe
;
; 手动编译：ISCC.exe /DMyAppVersion=1.5.0 build\installer.iss

#ifndef MyAppName
  #define MyAppName "CSH娘桌宠"
#endif
#ifndef MyAppVersion
  #define MyAppVersion "1.5.0"
#endif
#ifndef MyAppPublisher
  #define MyAppPublisher "Umisamu林竹海寒"
#endif
#define MyAppURL "https://github.com/umisamu/CSH-desktop-pet"
#define MyAppExeName "CSH娘桌宠.exe"
#define MyPortableDir "..\dist\CSH娘桌宠-win32-x64"

[Setup]
; AppId 固定不变：升级/重装时 Inno 靠它识别同一个程序（GUID 用双花括号转义）
AppId={{7C1A1E52-3B4D-4F76-9A08-1D2E3F4A5B6C}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
UninstallDisplayName={#MyAppName}
UninstallDisplayIcon={app}\{#MyAppExeName}
OutputDir=..\dist-inno
OutputBaseFilename=CSH-desktop-pet-setup-{#MyAppVersion}
SetupIconFile=icon.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; 默认按当前用户安装（对应旧 NSIS 的 perMachine: false），装到 %LOCALAPPDATA%\Programs
PrivilegesRequired=lowest
; 只支持 64 位 Windows（对应 win x64 包）
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

[Languages]
; 简体中文语言文件随项目放在 build/ 下（Inno 官方仓库 6.5.0+ 版本）
Name: "chinesesimplified"; MessagesFile: "{#SourcePath}\ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
; 桌面快捷方式（默认勾选）
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
; 把免安装目录整体装入安装目录
Source: "{#MyPortableDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent
