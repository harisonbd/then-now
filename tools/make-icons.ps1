# Simple placeholder icon (the real icon is not in v1): dark square, a sepia half and a grey half, white line.
# Run: powershell -NoProfile -ExecutionPolicy Bypass -File tools\make-icons.ps1
Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $dir | Out-Null
foreach ($n in 192, 512) {
  $b = New-Object System.Drawing.Bitmap $n, $n
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::FromArgb(17, 17, 17))
  $m = [int]($n * 0.22); $w = $n - 2 * $m
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(176, 140, 96))), $m, $m, [int]($w / 2), $w)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(120, 140, 160))), $m + [int]($w / 2), $m, $w - [int]($w / 2), $w)
  $g.FillRectangle([System.Drawing.Brushes]::White, [int]($n / 2 - $n * 0.012), $m - [int]($n * 0.04), [int]($n * 0.024), $w + [int]($n * 0.08))
  $g.Dispose()
  $b.Save((Join-Path $dir "icon-$n.png"), [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
}
"icons done"
