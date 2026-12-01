$ErrorActionPreference = 'Stop'
$tactRoot = $PSScriptRoot
$tactNode = Join-Path $tactRoot 'runtime\node.exe'
if (-not (Test-Path -LiteralPath $tactNode)) { $tactNode = (Get-Command node.exe -ErrorAction Stop).Source }
$tactReady = $false
try { $tactHealth = Invoke-RestMethod 'http://127.0.0.1:8766/api/health' -TimeoutSec 2; $tactReady = $tactHealth.app -eq 'tact-v06' } catch {}
if (-not $tactReady) {
    Start-Process -FilePath $tactNode -ArgumentList ('"' + (Join-Path $tactRoot 'server.cjs') + '"') -WorkingDirectory $tactRoot -WindowStyle Hidden
}
for ($tactAttempt = 0; $tactAttempt -lt 60; $tactAttempt++) {
    try {
        $tactHealth = Invoke-RestMethod 'http://127.0.0.1:8766/api/health' -TimeoutSec 2
        if ($tactHealth.app -eq 'tact-v06' -and $tactHealth.ready) { Start-Process 'http://127.0.0.1:8766'; exit 0 }
    } catch {}
    Start-Sleep -Milliseconds 500
}
Write-Host 'Speech service is not ready. Please retry, or open index.html for text practice.'
Read-Host 'Press Enter to close'
