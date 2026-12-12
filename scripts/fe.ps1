# Serialized npm runner per frontend app. Use this for build/lint/test so two agents never
# run tsc/vite in the same app folder at the same time (they corrupt tsbuildinfo/dist).
#
#   .\scripts\fe.ps1 storefront run build
#   .\scripts\fe.ps1 storefront test                 # npm test (vitest run)
#   .\scripts\fe.ps1 admin run lint
#   .\scripts\fe.ps1 storefront install some-package
param(
    [Parameter(Mandatory = $true, Position = 0)][ValidateSet('storefront', 'admin')][string]$App,
    [Parameter(ValueFromRemainingArguments = $true)][string[]]$NpmArgs
)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$mutex = New-Object System.Threading.Mutex($false, "Global\maandhaga-fe-$App")
$got = $false
try {
    try { $got = $mutex.WaitOne([TimeSpan]::FromMinutes(20)) } catch [System.Threading.AbandonedMutexException] { $got = $true }
    if (-not $got) { Write-Error "Timed out waiting for the $App lock."; exit 2 }
    Set-Location (Join-Path $root $App)
    & npm @NpmArgs
    exit $LASTEXITCODE
}
finally {
    if ($got) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
