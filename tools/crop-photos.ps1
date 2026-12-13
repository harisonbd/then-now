# Crop each museum scan (pack/originals/<id>.jpg) to the photo only, shrink it, save photos/<id>.jpg.
# The scans show the whole mounting card: grey card, colour chart, pencil notes, printed caption.
# Auto crop: find the largest block of warm (sepia) pixels. A hand-set crop in pack/crops-manual.json wins:
#   { "66375": [left, top, right, bottom] }  as fractions 0..1 of the full scan.
# Run: powershell -ExecutionPolicy Bypass -File tools/crop-photos.ps1
param([int]$Max = 1600, [long]$Quality = 82)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class PhotoFind {
  // Returns [x0, y0, x1, y1] in the small bitmap's pixels.
  public static int[] Find(Bitmap b) {
    int w = b.Width, h = b.Height;
    var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
    int st = d.Stride; var px = new byte[st * h]; Marshal.Copy(d.Scan0, px, 0, px.Length); b.UnlockBits(d);
    var p = new bool[w, h];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      int i = y * st + x * 3; int B = px[i], G = px[i + 1], R = px[i + 2]; int L = (R + G + B) / 3;
      p[x, y] = L > 30 && L < 252 && R >= G - 2 && G >= B - 2 && (R - B) >= 6;  // warm, not black, not pure white
    }
    int x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
    for (int pass = 0; pass < 2; pass++) {
      var cf = new double[w];
      for (int x = 0; x < w; x++) { int n = 0; for (int y = y0; y <= y1; y++) if (p[x, y]) n++; cf[x] = (double)n / (y1 - y0 + 1); }
      Run(cf, out x0, out x1);
      var rf = new double[h];
      for (int y = 0; y < h; y++) { int n = 0; for (int x = x0; x <= x1; x++) if (p[x, y]) n++; rf[y] = (double)n / (x1 - x0 + 1); }
      Run(rf, out y0, out y1);
    }
    return new[] { x0, y0, x1, y1 };
  }
  // Longest run of values above half of the maximum.
  static void Run(double[] f, out int a, out int b) {
    double mx = 0; foreach (var v in f) mx = Math.Max(mx, v);
    double t = mx * 0.5; int bestA = 0, bestB = f.Length - 1, bestL = -1, s = -1;
    for (int i = 0; i <= f.Length; i++) {
      bool on = i < f.Length && f[i] > t;
      if (on && s < 0) s = i;
      if (!on && s >= 0) { if (i - s > bestL) { bestL = i - s; bestA = s; bestB = i - 1; } s = -1; }
    }
    a = bestA; b = bestB;
  }
}
'@

$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'pack\originals'
$dst = Join-Path $root 'photos'
New-Item -ItemType Directory -Force $dst | Out-Null
$manual = @{}
$mf = Join-Path $root 'pack\crops-manual.json'
if (Test-Path $mf) { (Get-Content $mf -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $manual[$_.Name] = $_.Value } }
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), $Quality
$log = [ordered]@{}

foreach ($f in Get-ChildItem $src -Filter *.jpg) {
  $id = $f.BaseName
  if ($manual.ContainsKey($id) -and $null -eq $manual[$id]) { continue }  # null in crops-manual.json = not in the pack
  $img = [System.Drawing.Image]::FromFile($f.FullName)
  $W = $img.Width; $H = $img.Height
  if ($manual.ContainsKey($id)) {
    $m = $manual[$id]; $fx0 = $m[0]; $fy0 = $m[1]; $fx1 = $m[2]; $fy1 = $m[3]; $how = 'hand'
  } else {
    $sw = 320; $sh = [int]($H * $sw / $W)
    $small = New-Object System.Drawing.Bitmap $sw, $sh, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($small); $g.DrawImage($img, 0, 0, $sw, $sh); $g.Dispose()
    $r = [PhotoFind]::Find($small); $small.Dispose()
    $in = 0.004  # step a little inside the edge
    $fx0 = $r[0] / $sw + $in; $fy0 = $r[1] / $sh + $in; $fx1 = ($r[2] + 1) / $sw - $in; $fy1 = ($r[3] + 1) / $sh - $in; $how = 'auto'
  }
  $cx = [int]($fx0 * $W); $cy = [int]($fy0 * $H); $cw = [int](($fx1 - $fx0) * $W); $ch = [int](($fy1 - $fy0) * $H)
  $s = [Math]::Min(1.0, $Max / [Math]::Max($cw, $ch))
  $tw = [int]($cw * $s); $th = [int]($ch * $s)
  $out = New-Object System.Drawing.Bitmap $tw, $th
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
  $ia = New-Object System.Drawing.Imaging.ImageAttributes; $ia.SetWrapMode('TileFlipXY')
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $tw, $th), $cx, $cy, $cw, $ch, 'Pixel', $ia)
  $g.Dispose(); $img.Dispose()
  $outFile = Join-Path $dst "$id.jpg"
  $out.Save($outFile, $jpeg, $ep)
  # Square thumbnail for the list (centre part), 200 px.
  $tdir = Join-Path $dst 'thumbs'; New-Item -ItemType Directory -Force $tdir | Out-Null
  $side = [Math]::Min($tw, $th); $th2 = New-Object System.Drawing.Bitmap 200, 200
  $g = [System.Drawing.Graphics]::FromImage($th2); $g.InterpolationMode = 'HighQualityBicubic'
  $g.DrawImage($out, (New-Object System.Drawing.Rectangle 0, 0, 200, 200), [int](($tw - $side) / 2), [int](($th - $side) / 2), $side, $side, 'Pixel')
  $g.Dispose(); $th2.Save((Join-Path $tdir "$id.jpg"), $jpeg, $ep); $th2.Dispose(); $out.Dispose()
  $kb = [int]((Get-Item $outFile).Length / 1024)
  $log[$id] = @([Math]::Round($fx0, 3), [Math]::Round($fy0, 3), [Math]::Round($fx1, 3), [Math]::Round($fy1, 3))
  "{0,-8} {1}  crop {2:N3},{3:N3} - {4:N3},{5:N3}  -> {6}x{7}  {8} KB" -f $id, $how, $fx0, $fy0, $fx1, $fy1, $tw, $th, $kb
}
$log | ConvertTo-Json -Compress | Set-Content (Join-Path $root 'pack\crops-auto.json') -Encoding ASCII
