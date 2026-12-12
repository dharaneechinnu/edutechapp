# Start the local API the safe way: install new packages, apply new migrations, then run the server.
# Run it after every pull, so a new table or package can never be missing (that shows up as a 500).
#   cd backend; .\run-local.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$py = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $py)) {
    Write-Host 'Creating the virtual environment (.venv)...'
    python -m venv .venv
}

Write-Host 'Installing packages from requirements.txt...'
& $py -m pip install -q -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'pip install failed' }

Write-Host 'Applying database migrations...'
& $py manage.py migrate --noinput
if ($LASTEXITCODE -ne 0) { throw 'migrate failed' }

$pending = & $py manage.py showmigrations | Select-String '\[ \]'
if ($pending) { throw "Migrations still pending:`n$($pending -join "`n")" }

Write-Host 'Starting the API on http://localhost:8000 (Ctrl+C to stop)'
& $py manage.py runserver 0.0.0.0:8000
