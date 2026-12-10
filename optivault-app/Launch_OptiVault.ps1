$ErrorActionPreference = "Continue"
$AppDir = $PSScriptRoot
Set-Location $AppDir

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "   OptiVault - Optical Shop OLTP One-Click Launcher  " -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Locate PostgreSQL psql.exe
$psql = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName

# 2. Read existing .env if present
$envFile = Join-Path $AppDir ".env"
$dbHost = "localhost"
$dbPort = "5432"
$dbName = "optivault_db"
$dbUser = "postgres"
$dbPass = "postgres"
$appPort = "3000"

if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match "^\s*([^#=]+)=(.*)$") {
            switch ($matches[1].Trim()) {
                "DB_HOST"     { $dbHost  = $matches[2].Trim() }
                "DB_PORT"     { $dbPort  = $matches[2].Trim() }
                "DB_NAME"     { $dbName  = $matches[2].Trim() }
                "DB_USER"     { $dbUser  = $matches[2].Trim() }
                "DB_PASSWORD" { $dbPass  = $matches[2].Trim() }
                "PORT"        { $appPort = $matches[2].Trim() }
            }
        }
    }
}

# 3. Verify PostgreSQL connection & initialize database if needed
if ($psql) {
    $env:PGPASSWORD = $dbPass
    $prevEAP = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    & $psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -w -c "SELECT 1 FROM products LIMIT 1;" 2>$null | Out-Null
    $probeCode = $LASTEXITCODE
    $ErrorActionPreference = $prevEAP

    if ($probeCode -ne 0) {
        Write-Host "`nDatabase '$dbName' is not initialized yet or needs your PostgreSQL password." -ForegroundColor Yellow
        $connected = $false
        while (-not $connected) {
            $pwdSecure = Read-Host "Enter PostgreSQL password for user '$dbUser'" -AsSecureString
            $BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($pwdSecure)
            $dbPass = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
            $env:PGPASSWORD = $dbPass

            $ErrorActionPreference = "SilentlyContinue"
            & $psql -h $dbHost -p $dbPort -U $dbUser -d postgres -w -c "SELECT 1;" 2>$null | Out-Null
            $authCode = $LASTEXITCODE
            $ErrorActionPreference = $prevEAP

            if ($authCode -eq 0) {
                $connected = $true
            } else {
                Write-Host "Incorrect password or PostgreSQL not reachable. Please try again." -ForegroundColor Red
            }
        }

        Write-Host "Checking/creating database '$dbName'..." -ForegroundColor Cyan
        $exists = & $psql -h $dbHost -p $dbPort -U $dbUser -d postgres -w -tAc "SELECT 1 FROM pg_database WHERE datname = '$dbName';"
        if ($exists -and $exists.Trim() -ne "1" -or -not $exists) {
            & $psql -h $dbHost -p $dbPort -U $dbUser -d postgres -w -c "CREATE DATABASE $dbName;"
        }

        Write-Host "Loading schema, triggers, stored procedures, views & seed data..." -ForegroundColor Cyan
        & $psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -w -v ON_ERROR_STOP=1 -f (Join-Path $AppDir "database\optical_shop_database.sql") | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Failed to load optical_shop_database.sql! Check the error above." -ForegroundColor Red
            exit 1
        }

        @(
            "DB_HOST=$dbHost",
            "DB_PORT=$dbPort",
            "DB_NAME=$dbName",
            "DB_USER=$dbUser",
            "DB_PASSWORD=$dbPass",
            "PORT=$appPort"
        ) | Set-Content $envFile
        Write-Host "Database initialized and saved to .env!" -ForegroundColor Green
    } else {
        Write-Host "[OK] Connected to PostgreSQL database '$dbName'." -ForegroundColor Green
    }
} else {
    Write-Host "[WARN] psql.exe not found automatically; using existing .env configuration." -ForegroundColor Yellow
}

# 4. Ensure dependencies and React build exist
if (-not (Test-Path (Join-Path $AppDir "node_modules"))) {
    Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
    & "C:\Program Files\nodejs\npm.cmd" install --silent
}
if (-not (Test-Path (Join-Path $AppDir "client\dist\index.html"))) {
    Write-Host "Building React frontend..." -ForegroundColor Cyan
    Push-Location (Join-Path $AppDir "client")
    if (-not (Test-Path "node_modules")) { & "C:\Program Files\nodejs\npm.cmd" install --silent }
    & "C:\Program Files\nodejs\npm.cmd" run build
    Pop-Location
}

# 5. Open browser automatically after 2 seconds and start Express + React server
$url = "http://localhost:$appPort"
Write-Host "`nStarting OptiVault server at $url ..." -ForegroundColor Green
Write-Host "Keep this window open while using OptiVault. Press Ctrl+C to stop.`n" -ForegroundColor Gray

Start-Job -ScriptBlock {
    param($u)
    Start-Sleep -Seconds 2
    Start-Process $u
} -ArgumentList $url | Out-Null

& "C:\Program Files\nodejs\node.exe" (Join-Path $AppDir "server.js")
