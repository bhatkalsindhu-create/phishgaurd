# PhishGuard Local Stack Startup Script (Windows PowerShell)
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$env:PYTHONPATH = $RootDir
$env:HARDHAT_DISABLE_TELEMETRY_PROMPT = "true"

if (-not (Test-Path "$RootDir\.env")) { Copy-Item "$RootDir\.env.example" "$RootDir\.env" }
if (-not (Test-Path "$RootDir\backend\.env")) { Copy-Item "$RootDir\backend\.env.example" "$RootDir\backend\.env" }
if (-not (Test-Path "$RootDir\frontend\.env")) { Copy-Item "$RootDir\frontend\.env.example" "$RootDir\frontend\.env" }

$VenvPython = Join-Path $RootDir ".venv\Scripts\python.exe"
$VenvUvicorn = Join-Path $RootDir ".venv\Scripts\uvicorn.exe"

Write-Host "1. Initializing SQLite database..."
& $VenvPython -m backend.app.cli init-db

Write-Host "2. Starting Hardhat local Ethereum node on http://127.0.0.1:8545..."
$HardhatProc = Start-Process -FilePath "npx.cmd" -ArgumentList "hardhat node --hostname 127.0.0.1 --port 8545" -WorkingDirectory (Join-Path $RootDir "blockchain") -PassThru -WindowStyle Minimized

try {
    $Ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        try {
            Invoke-RestMethod -Uri "http://127.0.0.1:8545" -Method Post -ContentType "application/json" -Body '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' | Out-Null
            $Ready = $true
            break
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    if (-not $Ready) { throw "Hardhat node did not respond on port 8545." }

    Write-Host "3. Deploying PhishGuardRegistry.sol..."
    Push-Location (Join-Path $RootDir "blockchain")
    npx.cmd hardhat run scripts/deploy.ts --network localhost
    Pop-Location

    Write-Host "4. Starting FastAPI backend on http://127.0.0.1:8000..."
    $BackendProc = Start-Process -FilePath $VenvUvicorn -ArgumentList "backend.app.main:app --host 127.0.0.1 --port 8000" -WorkingDirectory $RootDir -PassThru -WindowStyle Minimized

    Write-Host "5. Starting Vite frontend on http://localhost:5173..."
    Push-Location (Join-Path $RootDir "frontend")
    npm.cmd run dev -- --port 5173
    Pop-Location
}
finally {
    if ($BackendProc -and -not $BackendProc.HasExited) { Stop-Process -Id $BackendProc.Id -Force }
    if ($HardhatProc -and -not $HardhatProc.HasExited) { Stop-Process -Id $HardhatProc.Id -Force }
}
