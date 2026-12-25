# Stoqo - buka preview ke jaringan internet (bisa diakses dari Wi-Fi berbeda)
# lewat Cloudflare Quick Tunnel (gratis, tanpa akun, HTTPS otomatis).
#
# Pemakaian:
#   npm run preview:online                -> meneruskan http://localhost:3100
#   npm run preview:online -- -Port 3000  -> mis. jika memakai "npm run dev"
param(
  [int]$Port = 3100
)

$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Stoqo'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$exe = Join-Path $dir 'cloudflared.exe'
$outLog = Join-Path $dir 'tunnel.out.log'
$errLog = Join-Path $dir 'tunnel.err.log'

# 1. Pastikan server lokal berjalan
try {
  $null = Invoke-WebRequest -Uri "http://localhost:$Port/login" -UseBasicParsing -TimeoutSec 8
} catch {
  Write-Host "[!] Server lokal di http://localhost:$Port belum berjalan." -ForegroundColor Red
  Write-Host "    Jalankan dulu di terminal lain:  npm run start -- -p $Port"
  exit 1
}

# 2. Unduh cloudflared bila belum ada
if (-not (Test-Path $exe)) {
  Write-Host '[*] Mengunduh cloudflared...'
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $exe -UseBasicParsing -TimeoutSec 300
}

# 3. Hentikan tunnel lama yang diluncurkan skrip ini
Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.ExecutablePath -eq $exe } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 600
Remove-Item $outLog, $errLog -ErrorAction SilentlyContinue

# 4. Jalankan tunnel
Start-Process -FilePath $exe -ArgumentList 'tunnel', '--url', "http://localhost:$Port", '--no-autoupdate' -RedirectStandardOutput $outLog -RedirectStandardError $errLog -WindowStyle Hidden | Out-Null

# 5. Ambil URL publik
$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Milliseconds 500
  foreach ($f in @($errLog, $outLog)) {
    if (Test-Path $f) {
      $m = Select-String -Path $f -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches -ErrorAction SilentlyContinue |
        ForEach-Object { $_.Matches.Value } | Select-Object -Unique -First 1
      if ($m) { $url = $m; break }
    }
  }
}
if (-not $url) {
  Write-Host "[!] Gagal membuat tunnel. Lihat log: $errLog" -ForegroundColor Red
  exit 1
}

$hostName = ([Uri]$url).Host
Write-Host ''
Write-Host "  URL publik Stoqo : $url" -ForegroundColor Cyan
Write-Host '  Menunggu DNS tunnel aktif (biasanya 1-3 menit)...' -ForegroundColor DarkGray

# 6. Tunggu sampai DNS publik aktif
$ready = $false
for ($i = 0; $i -lt 48; $i++) {
  try {
    $dns = Invoke-RestMethod -Uri "https://cloudflare-dns.com/dns-query?name=$hostName&type=A" -Headers @{ accept = 'application/dns-json' } -TimeoutSec 10
    if ($dns.Status -eq 0) { $ready = $true; break }
  } catch { }
  Start-Sleep -Seconds 5
}

Write-Host ''
if ($ready) {
  Write-Host '  Tunnel SIAP dipakai dari Wi-Fi / perangkat mana pun.' -ForegroundColor Green
} else {
  Write-Host '  DNS belum aktif. Tunggu 1-2 menit lagi lalu buka URL di atas.' -ForegroundColor Yellow
}
Write-Host '  - URL berlaku selama laptop menyala dan tunnel tidak dihentikan.'
Write-Host '  - URL bisa berubah jika tunnel dijalankan ulang.'
Write-Host '  - Hentikan tunnel: Get-Process cloudflared | Stop-Process'
Write-Host ''
