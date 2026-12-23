# Makes build\Patrons-Favour-Setup.exe. Needs Windows, Node.js, and Inno Setup 6. Run "npm ci" first.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot; $build = "$root\build"; $app = "$build\app"; $cache = "$build\download"
$version = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
if (Test-Path $app) { Remove-Item $app -Recurse -Force }
New-Item -ItemType Directory -Force $cache, "$app\runtime", "$app\app\skills\trailer", "$app\app\examples", "$app\app\node_modules" | Out-Null

# FFmpeg: an exact version, checked against its known fingerprint.
$name = 'ffmpeg-7.1.1-essentials_build'; $zip = "$cache\$name.zip"
if (-not (Test-Path $zip)) { curl.exe -sSfL --retry 3 -o $zip "https://github.com/GyanD/codexffmpeg/releases/download/7.1.1/$name.zip"; if ($LASTEXITCODE) { throw 'FFmpeg did not download.' } }
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '04861D3339C5EBE38B56C19A15CF2C0CC97F5DE4FA8910E4D47E5E6404E4A2D4') { throw 'The FFmpeg download is not the file we expected.' }
if (-not (Test-Path "$cache\$name")) { Expand-Archive $zip $cache }
Copy-Item "$cache\$name\bin\ffmpeg.exe" "$app\runtime"
New-Item -ItemType Directory -Force "$app\licences" | Out-Null
Copy-Item "$cache\$name\LICENSE" "$app\licences\FFmpeg - GPL 3.txt"; Copy-Item "$cache\$name\README.txt" "$app\licences\FFmpeg - build details and source.txt"

# Node.js: the copy running this build.
$node = (Get-Command node).Source; Copy-Item $node "$app\runtime\node.exe"; $licence = Join-Path (Split-Path $node) 'LICENSE'
if (-not (Test-Path $licence)) { throw "Node's licence is missing from $licence" }; Copy-Item $licence "$app\licences\Node.js.txt"
Copy-Item "$root\LICENSE" "$app\licences\Patrons Favour.txt"; Copy-Item "$root\installer\licences.txt" "$app\licences\READ ME FIRST.txt"

# The program itself.
Copy-Item "$root\engine" "$app\app" -Recurse; Copy-Item "$root\package.json" "$app\app"
Copy-Item "$root\skills\trailer\scripts", "$root\skills\trailer\assets" "$app\app\skills\trailer" -Recurse
Copy-Item "$root\examples\vault" "$app\app\examples" -Recurse
Copy-Item "$root\node_modules\playwright-core" "$app\app\node_modules" -Recurse

$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /platform:x64 /optimize "/win32icon:$root\engine\studio\icon.ico" /reference:System.Windows.Forms.dll "/out:$app\Patrons Favour.exe" "$root\installer\launcher.cs"; if ($LASTEXITCODE) { throw 'The launcher did not build.' }
$iscc = @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw 'Install Inno Setup 6 from jrsoftware.org first.' }
& $iscc /Q "/DAppVersion=$version" "$root\installer\setup.iss"; if ($LASTEXITCODE) { throw 'The installer did not build.' }
$setup = Get-Item "$build\Patrons-Favour-Setup.exe"; "Made $($setup.FullName), version $version, $([math]::Round($setup.Length / 1MB)) MB"; (Get-FileHash $setup -Algorithm SHA256).Hash
