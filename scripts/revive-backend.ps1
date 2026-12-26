# Revive the 1proxy backend on this PC + Cloudflare Tunnel.
# Usage (from repo root):  .\scripts\revive-backend.ps1
# Then make sure your tunnel routes 1proxy-api.aitradepulse.com -> localhost:8000
# (cloudflared / ~/.cloudflare-router), and check:
#   https://1proxy-api.aitradepulse.com/health
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "== Pull latest main ==" -ForegroundColor Cyan
git pull --ff-only

$backend = Join-Path $root "1proxy-backend"
$venv = Join-Path $root ".venv-backend"
$py = Join-Path $venv "Scripts\python.exe"

if (-not (Test-Path $py)) {
    Write-Host "== Creating venv ==" -ForegroundColor Cyan
    python -m venv $venv
}
Write-Host "== Installing backend deps ==" -ForegroundColor Cyan
& $py -m pip install --upgrade pip -q
& $py -m pip install -q -r (Join-Path $backend "requirements.txt")

# .env: create once with a generated SECRET_KEY; never overwrite existing
# (OAuth credentials may already be in there).
$envFile = Join-Path $backend ".env"
if (-not (Test-Path $envFile)) {
    $secret = -join ((1..64) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
    @"
DATABASE_URL=sqlite+aiosqlite:///./data/1proxy.db
SECRET_KEY=$secret
API_URL=https://1proxy-api.aitradepulse.com
FRONTEND_URL=https://oyi77.is-a.dev/1proxy
FRONTEND_BASE_PATH=/1proxy
GITHUB_REPO_OWNER=oyi77
GITHUB_REPO_NAME=1proxy
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
"@ | Set-Content -Encoding utf8 $envFile
    Write-Host "Created $envFile (fill OAuth values if you want login to work)" -ForegroundColor Yellow
}

New-Item -ItemType Directory -Force (Join-Path $backend "data") | Out-Null
Set-Location $backend
$env:PYTHONPATH = $backend
Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#=]+)=(.*)$') { Set-Item "env:$($matches[1].Trim())" $matches[2].Trim() }
}

Write-Host "== Migrations ==" -ForegroundColor Cyan
& $py -m alembic upgrade head

# Tunnel reminder / detection
if (Test-Path "$HOME\.cloudflare-router") {
    Write-Host "Found ~/.cloudflare-router - make sure 1proxy-api.aitradepulse.com -> localhost:8000 is routed and the router is running." -ForegroundColor Yellow
} elseif (Get-Command cloudflared -ErrorAction SilentlyContinue) {
    Write-Host "cloudflared found. If the tunnel is not running: cloudflared tunnel run <your-tunnel>" -ForegroundColor Yellow
} else {
    Write-Host "No cloudflared / ~/.cloudflare-router found. Install cloudflared and route 1proxy-api.aitradepulse.com -> http://localhost:8000" -ForegroundColor Red
}

Write-Host "== Starting backend on :8000 (Ctrl+C to stop) ==" -ForegroundColor Green
Write-Host "Local health:  http://127.0.0.1:8000/health"
Write-Host "Public health: https://1proxy-api.aitradepulse.com/health"
& $py -m uvicorn app.main:app --host 127.0.0.1 --port 8000
