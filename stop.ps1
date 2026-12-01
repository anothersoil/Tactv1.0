try {
    Invoke-RestMethod 'http://127.0.0.1:8766/api/stop' -Method Post -ContentType 'application/json' -Body '{}' -TimeoutSec 3 | Out-Null
} catch {}
