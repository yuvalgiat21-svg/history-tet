# One-time: saves the history site admin password in your user folder, so Claude can update the site for you.
# The file is readable only by your Windows user and is never uploaded.
$dir = Join-Path $env:USERPROFILE '.history-tet'
New-Item -ItemType Directory -Force $dir | Out-Null
$file = Join-Path $dir 'key'
$secure = Read-Host 'Type the admin password of the history site (the one you chose in the admin page)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
[IO.File]::WriteAllText($file, $plain, (New-Object System.Text.UTF8Encoding $false))
$plain = $null
icacls $file /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
node (Join-Path $PSScriptRoot 'site.mjs') check
