# Creates the local PostgreSQL database "qbookdb", loads the QBook schema, and runs the access-rule tests.
# Usage (from the qbook-app folder):
#   powershell -ExecutionPolicy Bypass -File supabase\local\setup.ps1
# The postgres password is read from %APPDATA%\postgresql\pgpass.conf (see SETUP.md), or you are prompted.
# WARNING: re-running reloads schema.sql, which deletes existing QBook data in qbookdb.

param(
  [string]$Database = 'qbookdb',
  [string]$PgHost = 'localhost',
  [int]$Port = 5432,
  [string]$User = 'postgres',
  [string]$Psql = 'C:\Program Files\PostgreSQL\16\bin\psql.exe'
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$conn = @('-h', $PgHost, '-p', $Port, '-U', $User, '-v', 'ON_ERROR_STOP=1', '-q')

function Invoke-Psql([string]$Db, [string[]]$More) {
  & $Psql @conn -d $Db @More
  if ($LASTEXITCODE -ne 0) { throw "psql failed (exit $LASTEXITCODE)" }
}

$exists = & $Psql @conn -d postgres -tAc "select 1 from pg_database where datname = '$Database'"
if ($LASTEXITCODE -ne 0) { throw 'Could not connect to PostgreSQL. Check the password / pgpass.conf.' }
if ($exists -ne '1') {
  Write-Host "Creating database $Database ..."
  Invoke-Psql 'postgres' @('-c', "create database $Database")
} else {
  Write-Host "Database $Database already exists."
}

Write-Host 'Loading Supabase stand-in (auth-stub.sql) ...'
Invoke-Psql $Database @('-f', (Join-Path $here 'auth-stub.sql'))
Write-Host 'Loading QBook schema (schema.sql) ...'
Invoke-Psql $Database @('-f', (Join-Path $here '..\schema.sql'))
Write-Host 'Running access-rule tests (test.sql, rolled back afterwards) ...'
Invoke-Psql $Database @('-f', (Join-Path $here 'test.sql'))
Write-Host "Done. Connect with: psql -h $PgHost -U $User -d $Database"
