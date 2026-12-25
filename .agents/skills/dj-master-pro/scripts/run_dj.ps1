param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$ArgsList
)

$ErrorActionPreference = "Stop"
$ProjectRoot = "C:\Users\Ansh Verma\.gemini\antigravity\scratch\dj-master-pro"
$VenvPython = Join-Path $ProjectRoot ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Error "DJ Master Pro venv not found at $VenvPython. Run installation steps first."
    exit 1
}

$env:PYTHONPATH = $ProjectRoot
& $VenvPython -m dj_master_pro.cli @ArgsList
exit $LASTEXITCODE
