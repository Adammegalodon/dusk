# Publishes the current Dusk as THE update (no version numbers).
# Usage (in PowerShell, in this folder):  .\make-update.ps1
# Each run replaces the files on the single GitHub release "latest"; everyone's
# Dusk sees the new build id on its next start and offers to update.
param([switch]$SkipEngineCheck, [string]$FriendDir = (Split-Path $PSScriptRoot))
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
# Never publish an older engine than the last one update-engine.ps1 released
$latest = "$root\tools\engine-version.txt"
if (-not $SkipEngineCheck -and (Test-Path $latest) -and
    (Get-Content $latest -Raw).Trim() -ne (Get-Content "$root\engine\dusk-engine.txt" -Raw).Trim()) {
  throw "A newer engine was published. Start Dusk and press Yes on the update first."
}
# Keep the engine-upgrade copy of Dusk's cfg code in step with the live one
if (Test-Path "$root\tools") {
  $cfg = [IO.File]::ReadAllText("$root\engine\dusk.cfg")
  $i = $cfg.IndexOf('// Dusk: profile button')
  if ($i -lt 0) { throw "Dusk code missing from dusk.cfg" }
  [IO.File]::WriteAllText("$root\tools\dusk.cfg.js", $cfg.Substring($i))
}
$url = (Get-Content "$root\update-url.txt" -Raw).Trim()
if ($url -notmatch '^https://github\.com/([^/]+)/([^/]+)/releases/download/latest/manifest\.json$') { throw "Put your repo in update-url.txt first." }
$repo = "$($Matches[1])/$($Matches[2])"

$build = (Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss')
Set-Content "$root\build.txt" $build -Encoding ascii
$out = "$root\release"; New-Item $out -ItemType Directory -Force | Out-Null
# Each build gets its own file name: a cached old zip can never be paired with a new manifest
Get-ChildItem $out -Filter "*.zip" | Remove-Item
$zipName = "Dusk-$build.zip"; $zip = "$out\$zipName"

# Only program files and Dusk settings; never your logins, cookies, tabs or extensions.
$files = @('Dusk.exe','Dusk.ico','build.txt','update-url.txt','profile\user.js')
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::Open($zip, 'Create')
function Add-File($full) { $rel = $full.Substring($root.Length + 1).Replace('\','/'); [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $full, $rel, 'Optimal') }
foreach ($f in $files) { Add-File "$root\$f" }
foreach ($dir in 'engine','profile\chrome') {
  Get-ChildItem "$root\$dir" -Recurse -File | Where-Object { $_.FullName -notlike "$root\tor\state\*" -and $_.Name -notlike 'librewolf.*' } | ForEach-Object { Add-File $_.FullName }
}
$z.Dispose()

$sha = (Get-FileHash $zip -Algorithm SHA256).Hash
@{ build = $build; url = "https://github.com/$repo/releases/download/latest/$zipName"; sha256 = $sha } |
  ConvertTo-Json | Set-Content "$out\manifest.json" -Encoding ascii

# The website's installer: Dusk.exe under another name (it downloads the newest build itself)
Copy-Item "$root\Dusk.exe" "$out\DuskSetup.exe" -Force

$ErrorActionPreference = 'Continue'
gh release view latest --repo $repo 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
  gh release upload latest $zip "$out\manifest.json" "$out\DuskSetup.exe" --repo $repo --clobber
} else {
  gh release create latest $zip "$out\manifest.json" "$out\DuskSetup.exe" --repo $repo --title "Dusk" --notes "Latest Dusk"
}
if ($LASTEXITCODE -ne 0) { throw "Upload failed." }
# Remove older zips from the release (keep only the one the manifest points to)
gh release view latest --repo $repo --json assets --jq '.assets[].name' | Where-Object { $_ -like '*.zip' -and $_ -ne $zipName } |
  ForEach-Object { gh release delete-asset latest $_ --repo $repo --yes 2>&1 | Out-Null }
# Keep the friend download next to this folder in step: same zip, inside a Dusk\ folder
$friend = Join-Path $FriendDir 'Dusk Download.zip'
Remove-Item $friend -ErrorAction SilentlyContinue
$src = [IO.Compression.ZipFile]::OpenRead($zip); $dst = [IO.Compression.ZipFile]::Open($friend, 'Create')
foreach ($e in $src.Entries) { $n = $dst.CreateEntry("Dusk/" + $e.FullName, 'Optimal'); $i = $e.Open(); $o = $n.Open(); $i.CopyTo($o); $o.Dispose(); $i.Dispose() }
$dst.Dispose(); $src.Dispose()
"Published build $build. Everyone gets it next time Dusk starts. Updated $friend"
