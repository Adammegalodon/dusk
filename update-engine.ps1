# Upgrades Dusk to the newest LibreWolf engine and publishes it as an update.
# Runs every 4 weeks from Task Scheduler ("Dusk engine update"); can also be run by hand.
# Your own Dusk gets it like everyone else: next start asks "Update now?".
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$tools = "$root\tools"
$log = "$tools\update-engine.log"
function Log($m) { "$(Get-Date -Format s)  $m" | Add-Content $log; $m }
$env:Path = "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe\bin;$env:Path"

try {
  # 1. Newest LibreWolf release
  $rel = Invoke-RestMethod 'https://codeberg.org/api/v1/repos/librewolf/bsys6/releases?limit=1'
  $tag = $rel[0].tag_name
  if ($tag -notmatch '^\d+(\.\d+)*-\d+$') { throw "Odd release tag '$tag'" }
  $have = (Get-Content "$tools\engine-version.txt" -Raw).Trim()
  if ($tag -eq $have) { Log "Engine $have is already the newest."; return }
  Log "Upgrading engine $have -> $tag"

  # 2. Download and check the official checksum
  $stage = "$env:LOCALAPPDATA\Temp\dusk-engine-$tag"   # TEMP can be a short 8.3 path that Remove-Item rejects
  Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
  New-Item "$stage\dl" -ItemType Directory -Force | Out-Null
  $name = "librewolf-$tag-windows-x86_64-package.zip"
  $url = "https://dl.librewolf.net/librewolf/$tag/$name"
  Invoke-WebRequest $url -OutFile "$stage\dl\$name" -UseBasicParsing
  Invoke-WebRequest "$url.sha256sum" -OutFile "$stage\dl\sum.txt" -UseBasicParsing
  $want = ((Get-Content "$stage\dl\sum.txt" -Raw).Trim() -split '\s+')[0]
  $got = (Get-FileHash "$stage\dl\$name" -Algorithm SHA256).Hash
  if ($got -ne $want.ToUpper()) { throw "Checksum mismatch for $name" }

  # 3. Unpack; the package has one top folder holding librewolf.exe
  Expand-Archive "$stage\dl\$name" "$stage\x" -Force
  $exe = Get-ChildItem "$stage\x" -Recurse -Filter librewolf.exe | Select-Object -First 1
  if (-not $exe) { throw "No librewolf.exe in $name" }

  # 4. Stage a full Dusk with the new engine (your running copy is not touched)
  $new = "$stage\Dusk"
  New-Item "$new\profile" -ItemType Directory -Force | Out-Null
  foreach ($f in 'Dusk.exe','Dusk.ico','update-url.txt','make-update.ps1') { Copy-Item "$root\$f" "$new\$f" }
  Copy-Item "$root\profile\user.js" "$new\profile\"
  Copy-Item "$root\profile\chrome" "$new\profile\chrome" -Recurse
  Move-Item $exe.DirectoryName "$new\engine"
  & python -I "$tools\patch_engine.py" "$new\engine"
  if ($LASTEXITCODE -ne 0) { throw "Patching the engine failed" }
  Set-Content "$new\engine\dusk-engine.txt" $tag -Encoding ascii

  # 5. Publish from the staged copy, but only if the owner allowed it (file tools\publish-ok.txt)
  if (-not (Test-Path "$tools\publish-ok.txt")) { Log "Engine $tag patched fine, NOT published: tools\publish-ok.txt is missing."; return }
  & "$new\make-update.ps1" -SkipEngineCheck -FriendDir (Split-Path $root)
  if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne $null) { throw "Publishing failed" }
  Set-Content "$tools\engine-version.txt" $tag -Encoding ascii
  Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
  Log "Published engine $tag."
} catch {
  Log "FAILED: $_"
  exit 1
}
