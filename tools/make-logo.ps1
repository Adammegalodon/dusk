# Draws the Dusk logo (original artwork) and writes every icon file LiteFox uses.
# Usage: .\tools\make-logo.ps1 [-PreviewOnly]
param([switch]$PreviewOnly)
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent

function New-Logo([int]$n) {
  $b = New-Object System.Drawing.Bitmap $n, $n
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([System.Drawing.Color]::Transparent)
  $s = $n / 100.0
  function Pts($list) { ,([System.Drawing.PointF[]]($list | ForEach-Object { New-Object System.Drawing.PointF ($_[0] * $s), ($_[1] * $s) })) }
  function Col($a, $r, $gr, $bl) { [System.Drawing.Color]::FromArgb($a, $r, $gr, $bl) }

  # Rounded-square tile with a soft top-to-bottom gradient
  $tile = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r = 22 * $s; $w = $n - 1
  $tile.AddArc(0, 0, 2 * $r, 2 * $r, 180, 90); $tile.AddArc($w - 2 * $r, 0, 2 * $r, 2 * $r, 270, 90)
  $tile.AddArc($w - 2 * $r, $w - 2 * $r, 2 * $r, 2 * $r, 0, 90); $tile.AddArc(0, $w - 2 * $r, 2 * $r, 2 * $r, 90, 90)
  $tile.CloseFigure()
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.PointF 0, 0), (New-Object System.Drawing.PointF 0, $n), (Col 255 30 36 52), (Col 255 12 13 18)
  $g.FillPath($bg, $tile)
  $g.DrawPath((New-Object System.Drawing.Pen (Col 255 52 58 74), ([Math]::Max(1, 1.5 * $s))), $tile)

  # Dusk: a sun setting on the horizon, its reflection as rounded bars, and a crescent moon
  function Round-Bar($brush, $x, $y, $w, $h) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath; $rr = $h * $s
    $p.AddArc($x * $s, $y * $s, $rr, $rr, 90, 180); $p.AddArc(($x + $w) * $s - $rr, $y * $s, $rr, $rr, 270, 180); $p.CloseFigure()
    $g.FillPath($brush, $p)
  }
  $sunBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.PointF 0, (32 * $s)), (New-Object System.Drawing.PointF 0, (62 * $s)), (Col 255 255 214 120), (Col 255 255 104 72)
  $g.SetClip((New-Object System.Drawing.RectangleF 0, 0, $n, (60 * $s)))
  $g.FillEllipse($sunBrush, 25 * $s, 35 * $s, 50 * $s, 50 * $s)                                                  # sun
  $g.ResetClip()
  Round-Bar (New-Object System.Drawing.SolidBrush (Col 255 255 128 80)) 22 64 56 6    # reflection bars
  Round-Bar (New-Object System.Drawing.SolidBrush (Col 210 255 110 76)) 30 73 40 5
  Round-Bar (New-Object System.Drawing.SolidBrush (Col 160 255 96 72)) 39 81 22 4
  $moon = New-Object System.Drawing.Drawing2D.GraphicsPath; $moon.AddEllipse(66 * $s, 16 * $s, 16 * $s, 16 * $s)
  $cut = New-Object System.Drawing.Drawing2D.GraphicsPath; $cut.AddEllipse(71 * $s, 13 * $s, 15 * $s, 15 * $s)
  $reg = New-Object System.Drawing.Region $moon; $reg.Exclude($cut)
  $g.FillRegion((New-Object System.Drawing.SolidBrush (Col 255 238 238 244)), $reg)                                # crescent
  $g.FillEllipse((New-Object System.Drawing.SolidBrush (Col 200 238 238 244)), 24 * $s, 20 * $s, 3 * $s, 3 * $s)    # stars
  $g.FillEllipse((New-Object System.Drawing.SolidBrush (Col 140 238 238 244)), 37 * $s, 13 * $s, 2.2 * $s, 2.2 * $s)
  $g.Dispose(); return $b
}
function Save-Png($n, $path) { $b = New-Logo $n; $b.Save($path, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose() }

Save-Png 512 "$root\logo-preview.png"
if ($PreviewOnly) { return }

# .ico (256/48/32/16) for LiteFox.exe, librewolf.exe and the window
$sizes = 256, 48, 32, 16; $pngs = @()
foreach ($n in $sizes) { $b = New-Logo $n; $m = New-Object IO.MemoryStream; $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png); $pngs += , $m.ToArray(); $b.Dispose() }
$ms = New-Object IO.MemoryStream; $w = New-Object IO.BinaryWriter $ms
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count); $off = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) { $d = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
  $w.Write([byte]$d); $w.Write([byte]$d); $w.Write([byte]0); $w.Write([byte]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$pngs[$i].Length); $w.Write([uint32]$off); $off += $pngs[$i].Length }
foreach ($p in $pngs) { $w.Write($p) }
[IO.File]::WriteAllBytes("$root\FirefoxLite.ico", $ms.ToArray())

$ov = "$PSScriptRoot\overlay\browser"
Copy-Item "$root\FirefoxLite.ico" "$ov\chrome\icons\default\main-window.ico" -Force
Save-Png 256 "$root\profile\chrome\firefoxlite.png"  # shown at 104 px on the start page
Save-Png 150 "$ov\VisualElements\VisualElements_150.png"; Save-Png 70 "$ov\VisualElements\VisualElements_70.png"
Copy-Item "$ov\VisualElements\VisualElements_150.png" "$ov\VisualElements\PrivateBrowsing_150.png" -Force
Copy-Item "$ov\VisualElements\VisualElements_70.png" "$ov\VisualElements\PrivateBrowsing_70.png" -Force
$br = "$PSScriptRoot\omni-branding\chrome\browser\content\branding"
foreach ($n in 16, 32, 48, 64, 128) { Save-Png $n "$br\icon$n.png" }
Save-Png 192 "$br\about-logo.png"; Copy-Item "$br\about-logo.png" "$br\about-logo-private.png" -Force
Save-Png 384 "$br\about-logo@2x.png"; Copy-Item "$br\about-logo@2x.png" "$br\about-logo-private@2x.png" -Force
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$br\about-logo@2x.png"))
Set-Content "$br\about-logo.svg" "<svg xmlns=`"http://www.w3.org/2000/svg`" viewBox=`"0 0 384 384`"><image width=`"384`" height=`"384`" href=`"data:image/png;base64,$b64`"/></svg>" -Encoding ascii
'logo files written'
