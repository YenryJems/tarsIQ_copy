$ErrorActionPreference = 'Stop'

# Loads backend/.env (and falls back to root .env) and starts Spring Boot
# using the 'supabase' profile connected to Supabase PostgreSQL.
$envFiles = @(
    (Join-Path $PSScriptRoot '..\.env'),
    (Join-Path $PSScriptRoot '.env')
)

foreach ($envPath in $envFiles) {
    if (Test-Path -LiteralPath $envPath) {
        foreach ($line in Get-Content -LiteralPath $envPath) {
            $trimmedLine = $line.Trim()
            if (-not $trimmedLine -or $trimmedLine.StartsWith('#')) {
                continue
            }

            $separator = $trimmedLine.IndexOf('=')
            if ($separator -lt 1) {
                continue
            }

            $name = $trimmedLine.Substring(0, $separator).Trim()
            $value = $trimmedLine.Substring($separator + 1).Trim()
            if ($value.Length -ge 2 -and $value.StartsWith('"') -and $value.EndsWith('"')) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            [Environment]::SetEnvironmentVariable($name, $value, 'Process')
        }
    }
}

$env:SPRING_PROFILES_ACTIVE = 'supabase'

if (-not $env:DB_URL -or -not $env:DB_USER -or -not $env:DB_PASSWORD) {
    Write-Error "Missing Supabase Postgres settings. Set DB_URL, DB_USER, and DB_PASSWORD in backend\.env (see backend\.env.example)."
    exit 1
}

$installedJavaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'Machine')
if (-not $env:JAVA_HOME -and $installedJavaHome) {
    $env:JAVA_HOME = $installedJavaHome
}
if ($env:JAVA_HOME) {
    $javaBin = Join-Path $env:JAVA_HOME 'bin'
    if (Test-Path -LiteralPath (Join-Path $javaBin 'javac.exe')) {
        $env:Path = "$javaBin;$env:Path"
    }
}

$mavenWrapper = Join-Path $PSScriptRoot 'mvnw.cmd'
Push-Location $PSScriptRoot
try {
    & $mavenWrapper spring-boot:run
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
