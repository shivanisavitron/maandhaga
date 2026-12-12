# Starts the MAANDHAGA backend with variables from the root .env file.
# Usage (from repo root):  .\scripts\backend.ps1            -> run the API
#                          .\scripts\backend.ps1 test       -> run backend tests
param([ValidateSet('run', 'test', 'build')][string]$Task = 'run')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

# Use a portable JDK 21 from %USERPROFILE%\tools if the system Java is not 21.
$portable = Get-ChildItem "$env:USERPROFILE\tools" -Directory -ErrorAction SilentlyContinue |
    Where-Object Name -like 'jdk-21*' | Select-Object -First 1
if ($portable) {
    $env:JAVA_HOME = $portable.FullName
    $env:Path = "$($portable.FullName)\bin;$env:Path"
}

# Load .env (KEY=VALUE lines) into this process only.
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) { throw ".env not found. Copy .env.example to .env and fill it in." }
Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$' -and $_ -notmatch '^\s*#') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}

Set-Location (Join-Path $root 'backend')
switch ($Task) {
    'run'   { & .\mvnw.cmd spring-boot:run }
    'test'  { & .\mvnw.cmd test }
    'build' { & .\mvnw.cmd clean package }
}
