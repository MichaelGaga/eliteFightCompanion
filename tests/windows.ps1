# On a real Windows PC: installs EliteFight, opens it, updates an old copy, closes it and uninstalls.
# Usage: tests/windows.ps1 -Work <build folder> -Pictures <folder> [-Live]     -Live updates from the real GitHub release.
param([string]$Work, [string]$Pictures, [switch]$Live)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory $Pictures -Force | Out-Null
$ver = (Get-Content "$PSScriptRoot/../server/version.txt" -Raw).Trim()
$dir = "$env:LOCALAPPDATA\Programs\EliteFight"; $exe = "$dir\EliteFight.exe"; $data = "$env:APPDATA\EliteFight\rounds"
$icons = "$([Environment]::GetFolderPath('Desktop'))\Elite Fight.lnk", "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Elite Fight.lnk"
$key = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\EliteFight"; $api = "http://127.0.0.1:5800/api"; $head = @{ "X-EliteFight" = "1" }

function Say($text) { Write-Host "ok   $text" }
function Need($good, $text) { if (-not $good) { Picture "failed"; throw $text }; Say $text }
function Until($text, $seconds, [scriptblock]$test) { for ($i = 0; $i -lt $seconds * 4; $i++) { try { if (& $test) { return Say "$text (after $([math]::Round($i / 4, 1)) s)" } } catch { }; Start-Sleep -Milliseconds 250 }; Picture "failed"; throw "Waited $seconds s for: $text" }
function Picture($name) {
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen(0, 0, 0, 0, $bmp.Size); $bmp.Save((Join-Path $Pictures "windows-$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  } catch { Write-Host "no picture: $_" }
}
function Info { Invoke-RestMethod "$api/host/info" -TimeoutSec 3 }
function Ask($what, $body) { Invoke-RestMethod "$api/$what" -Method Post -Headers $head -ContentType "application/json" -Body ($body | ConvertTo-Json -Depth 6) -TimeoutSec 15 }
function Running { @(Get-Process EliteFight -ErrorAction SilentlyContinue) }
Add-Type @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class Desk {
  delegate bool Each(IntPtr w, IntPtr x);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr x);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr w, uint m, IntPtr a, IntPtr b);
  public static IntPtr[] Ours() { // Edge windows with Elite Fight's page in them
    var found = new List<IntPtr>();
    EnumWindows((w, x) => { var t = new StringBuilder(200); var c = new StringBuilder(200); GetWindowText(w, t, 200); GetClassName(w, c, 200);
      if (IsWindowVisible(w) && t.ToString().StartsWith("Elite Fight") && c.ToString().StartsWith("Chrome_WidgetWin")) found.Add(w); return true; }, IntPtr.Zero);
    return found.ToArray();
  }
}
"@
function Windows { @([Desk]::Ours()) }
function Setup($file, $options = "/S") { $p = Start-Process $file -ArgumentList $options -PassThru -Wait; return $p.ExitCode }
try { Set-DisplayResolution -Width 1920 -Height 1080 -Force } catch { }

# ---- install an old copy and open it the way a person does
$old = if ($Live) { "$Work\test\old-live" } else { "$Work\test\old" }
Need ((Setup "$old\EliteFight-Setup.exe") -eq 0) "old copy installs"
foreach ($f in @($exe, "$dir\Uninstall.exe") + $icons) { Need (Test-Path $f) "there: $(Split-Path $f -Leaf)" }
Start-Process $icons[0]
Until "opens from the desktop icon" 30 { (Info).version -eq "0.0.1" }
Until "its own window is open" 30 { (Windows).Count -eq 1 }
$null = Ask "rounds/1798000000000" @{ id = "1798000000000"; at = 1798000000000; calls = @(@{ n = 1; call = "jab"; ok = $true; why = "clean" }); checked = @{} }
Need ((Invoke-WebRequest "http://127.0.0.1:5800/" -UseBasicParsing).Content -match "Elite Fight") "the window's page is there"
$tracker = Invoke-WebRequest "http://127.0.0.1:5800/track/wasm/vision_wasm_internal.wasm" -UseBasicParsing
Need ("$($tracker.Headers['Content-Type'])" -match "wasm" -and $tracker.RawContentLength -gt 5000000) "the body tracker is packed in"
$other = Get-NetTCPConnection -LocalPort 5800 -State Listen
Need (@($other | Where-Object LocalAddress -ne "127.0.0.1").Count -eq 0) "only this PC can reach it"
Start-Process $exe; Start-Sleep 5
Need ((Running).Count -eq 1) "opening it twice keeps one copy"
Need ((Setup "$old\EliteFight-Setup.exe") -eq 2) "setup will not replace an open copy"

# ---- update it
$server = $null
if (-not $Live) { # a small web server stands in for GitHub and offers the version just built
  $srv = Join-Path $env:TEMP "elitefight-github"; New-Item -ItemType Directory $srv -Force | Out-Null; Copy-Item "$Work\EliteFight-Setup.exe" $srv
  $f = Get-Item "$srv\EliteFight-Setup.exe"
  @{ name = "Elite Fight $ver - built today"; assets = @(@{ name = $f.Name; size = $f.Length; browser_download_url = "http://127.0.0.1:5399/$($f.Name)"; digest = "sha256:" + (Get-FileHash $f).Hash.ToLower() }) } | ConvertTo-Json -Depth 4 | Set-Content "$srv\release.json" -Encoding utf8NoBOM
  $server = Start-Process python -ArgumentList "-m", "http.server", "5399", "--bind", "127.0.0.1", "--directory", "`"$srv`"" -PassThru -WindowStyle Hidden
  Until "the stand-in for GitHub answers" 30 { (Invoke-RestMethod "http://127.0.0.1:5399/release.json" -TimeoutSec 3).name -match $ver }
}
$said = (Ask "host/update" @{ do = "check" }).update
Write-Host "     check says: $($said.state) $($said.version)"
Until "offers $ver" 30 { $u = (Info).update; $u.state -eq "ready" -and $u.version -eq $ver }
Start-Sleep 4; Picture "offer"
$before = (Running)[0].Id; Remove-Item $icons[0]
$null = Ask "host/update" @{ do = "install" }
Until "comes back as $ver by itself" 120 { (Info).version -eq $ver }
Until "one window, the old one is gone" 30 { (Windows).Count -eq 1 }
Need (@(Running).Count -eq 1 -and (Running)[0].Id -ne $before) "one new copy is running"
if (-not $Live) { Need ((Get-FileHash $exe).Hash -eq (Get-FileHash "$Work\EliteFight.exe").Hash) "it is the file that was built" }
Need ((Get-ItemProperty $key).DisplayVersion -eq $ver) "Windows lists it as $ver"
Need (Test-Path "$data\round-1798000000000.json") "rounds kept"
Need (-not (Test-Path $icons[0])) "a deleted desktop icon stays deleted"
Start-Sleep 5; Picture "after-update"
Need ((Windows).Count -eq 1) "still one window"
if ($server) { Stop-Process $server.Id }

# ---- closing the window stops it
foreach ($w in Windows) { $null = [Desk]::PostMessage($w, 0x10, 0, 0) } # the X in its corner
Until "closing the window stops EliteFight" 30 { (Running).Count -eq 0 }

# ---- uninstall
$null = Setup "$dir\Uninstall.exe"
Until "uninstalls" 30 { -not (Test-Path $exe) -and -not (Test-Path $key) -and -not (Test-Path $icons[1]) }
Need (Test-Path $data) "rounds are kept after uninstalling"
Write-Host "ALL PASSED"
