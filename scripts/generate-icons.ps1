$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$iconDirectory = Join-Path (Split-Path -Parent $PSScriptRoot) 'icons'
New-Item -ItemType Directory -Path $iconDirectory -Force | Out-Null

foreach ($size in @(16, 32, 48, 128)) {
  $bitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.Color]::Transparent)

  $blue = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#246EFF'))
  $margin = [single]($size * 0.04)
  $diameter = [single]($size - $margin * 2)
  $graphics.FillEllipse($blue, $margin, $margin, $diameter, $diameter)

  $white = [System.Drawing.Pen]::new([System.Drawing.Color]::White, [single]($size * 0.145))
  $white.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $white.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $white.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $graphics.DrawLine($white, [single]($size * 0.29), [single]($size * 0.30), [single]($size * 0.50), [single]($size * 0.52))
  $graphics.DrawLine($white, [single]($size * 0.71), [single]($size * 0.30), [single]($size * 0.50), [single]($size * 0.52))
  $graphics.DrawLine($white, [single]($size * 0.50), [single]($size * 0.52), [single]($size * 0.50), [single]($size * 0.75))

  $bitmap.Save((Join-Path $iconDirectory "y-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $white.Dispose()
  $blue.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
}
