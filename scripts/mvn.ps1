# Serialized Maven runner for the backend. ALWAYS use this instead of calling mvnw directly:
# several agents/people share backend\target, and concurrent Maven runs corrupt each other.
#
#   .\scripts\mvn.ps1 -q -DskipTests compile
#   .\scripts\mvn.ps1 test -Dtest=ProductServiceTest
#   .\scripts\mvn.ps1 test -Dtest='Auth*Test,JwtServiceTest' -Dsurefire.failIfNoSpecifiedTests=false
#
# It waits for a machine-wide named mutex, picks JDK 21 and loads .env, then runs mvnw from backend\.
$ErrorActionPreference = 'Continue'   # Maven/JVM write warnings to stderr; those must not abort the script
$root = Split-Path -Parent $PSScriptRoot

$portable = Get-ChildItem "$env:USERPROFILE\tools" -Directory -ErrorAction SilentlyContinue |
    Where-Object Name -like 'jdk-21*' | Select-Object -First 1
if ($portable) { $env:JAVA_HOME = $portable.FullName; $env:Path = "$($portable.FullName)\bin;$env:Path" }

$envFile = Join-Path $root '.env'
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$' -and $_ -notmatch '^\s*#') {
            [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
        }
    }
}

$mutex = New-Object System.Threading.Mutex($false, 'Global\maandhaga-maven-lock')
$got = $false
try {
    Write-Host '[mvn.ps1] waiting for Maven lock...'
    $got = $mutex.WaitOne([TimeSpan]::FromMinutes(25))
    if (-not $got) { Write-Error 'Timed out waiting for the Maven lock (25 min). Another run may be stuck.'; exit 2 }
    Write-Host '[mvn.ps1] lock acquired'
    Set-Location (Join-Path $root 'backend')
    & .\mvnw.cmd -B @args
    exit $LASTEXITCODE
}
catch [System.Threading.AbandonedMutexException] {
    # Previous holder was killed; we now own the mutex, so just continue.
    $got = $true
    Set-Location (Join-Path $root 'backend')
    & .\mvnw.cmd -B @args
    exit $LASTEXITCODE
}
finally {
    if ($got) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
