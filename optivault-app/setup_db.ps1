# OptiVault One-Click PostgreSQL Database Setup Script
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
if (-not (Test-Path $psql)) {
    Write-Host "PostgreSQL 18 psql.exe not found at $psql. Please update the path or run database\optical_shop_database.sql in pgAdmin 4." -ForegroundColor Yellow
    exit 1
}

$pwdSecure = Read-Host "Enter your PostgreSQL 'postgres' user password" -AsSecureString
$BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($pwdSecure)
$plainPwd = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
$env:PGPASSWORD = $plainPwd

Write-Host "Creating database 'optivault_db' (if not exists)..." -ForegroundColor Cyan
& $psql -U postgres -tc "SELECT 1 FROM pg_database WHERE datname = 'optivault_db'" | Select-String -Quiet "1"
if (-not $?) {
    & $psql -U postgres -c "CREATE DATABASE optivault_db;"
}

Write-Host "Loading schema, triggers, stored procedures, views, and sample data..." -ForegroundColor Cyan
& $psql -U postgres -d optivault_db -v ON_ERROR_STOP=1 -f "$PSScriptRoot\database\optical_shop_database.sql"

if ($LASTEXITCODE -eq 0) {
    @(
        "DB_HOST=localhost",
        "DB_PORT=5432",
        "DB_NAME=optivault_db",
        "DB_USER=postgres",
        "DB_PASSWORD=$plainPwd",
        "PORT=3000"
    ) | Set-Content "$PSScriptRoot\.env"
    Write-Host "`nSUCCESS! Database 'optivault_db' initialized and .env updated." -ForegroundColor Green
    Write-Host "Run 'node server.js' and open http://localhost:3000" -ForegroundColor Green
} else {
    Write-Host "`nDatabase setup encountered an error. Check your password and try again." -ForegroundColor Red
}
