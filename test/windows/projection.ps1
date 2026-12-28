# Fausse projection : fenêtre blanche plein écran, toujours devant, avec un verset.
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = [System.Windows.Forms.Form]::new()
$f.FormBorderStyle = "None"; $f.StartPosition = "Manual"; $f.Bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$f.TopMost = $true; $f.BackColor = "White"
$t = [System.Windows.Forms.Label]::new()
$t.Dock = "Fill"; $t.TextAlign = "MiddleCenter"; $t.Font = [System.Drawing.Font]::new("Arial", 36)
$t.Text = "Car Dieu a tant aimé le monde qu'il a donné son Fils unique"
$f.Controls.Add($t)
$f.Add_Shown({ $f.Activate(); $f.BringToFront() })
[System.Windows.Forms.Application]::Run($f)
