# Essai de la vraie application installée sous Windows (lancé par GitHub, voir .github/workflows/windows.yml).
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$sortie = Join-Path $PWD "essai-windows"; $donnees = Join-Path $sortie "donnees"
New-Item -ItemType Directory -Force $donnees | Out-Null
$code = [guid]::NewGuid().ToString("N")
$ecran = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds

function Photo($nom) {
  $image = [System.Drawing.Bitmap]::new($ecran.Width, $ecran.Height)
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($ecran.Location, [System.Drawing.Point]::Empty, $ecran.Size)
  $image.Save((Join-Path $sortie "$nom.png")); return $image
}
function Lancer { $env:TIMER_DONNEES = $donnees; Start-Process $exe }
function Arreter { Get-Process "Timer Culte" -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2 }

Write-Host "1. Installation silencieuse"
Start-Process (Get-Item "dist/Timer-Culte-Installation-*.exe").FullName -ArgumentList "/S" -Wait
$exe = (Get-ChildItem "$env:LOCALAPPDATA/Programs" -Recurse -Filter "Timer Culte.exe" | Select-Object -First 1).FullName
if (-not $exe) { throw "Application introuvable après l'installation." }
Write-Host "   $exe, écran $($ecran.Width) x $($ecran.Height)"

Write-Host "2. Pilotage local et par le relais Internet"
"{`"afficher`":true,`"code`":`"$code`",`"port`":4747}" | Set-Content -Encoding ascii (Join-Path $donnees "reglages.json")
Lancer
node test/windows/essai.mjs piloter $code
Start-Sleep 1
(Photo "1-regie").Dispose()

Write-Host "3. Le timer repasse devant une fenêtre plein écran elle aussi toujours devant"
$projection = Start-Process pwsh -ArgumentList "-NoProfile", "-WindowStyle", "Hidden", "-File", "test/windows/projection.ps1" -PassThru
Start-Sleep 8
$image = Photo "2-devant-projection"
$l = [math]::Round($ecran.Width * 0.28); $h = [math]::Round($l * 0.58)
$timer = $image.GetPixel([math]::Round(0.02 * ($ecran.Width - $l)) + 6, [math]::Round(0.03 * ($ecran.Height - $h) + $h / 2))
$fond = $image.GetPixel($ecran.Width - 20, $ecran.Height - 20)
Write-Host "   couleur à l'endroit du timer : $timer ; ailleurs : $fond"
if ($fond.R -lt 240 -or $fond.G -lt 240 -or $fond.B -lt 240) { throw "La fausse projection n'est pas en plein écran : essai non valable." }
if ([math]::Abs($timer.R - 10) -gt 12 -or [math]::Abs($timer.G - 122) -gt 12 -or [math]::Abs($timer.B - 60) -gt 12) { throw "Le timer n'est pas devant la projection." }
Stop-Process $projection -Force

Write-Host "4. Arrêt brutal puis relance : le timer reprend"
Arreter; Lancer
node test/windows/essai.mjs reprise $code
Start-Sleep 1
(Photo "3-reprise").Dispose()
Arreter
Write-Host "Tout est bon."
