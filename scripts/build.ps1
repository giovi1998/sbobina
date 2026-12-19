param([switch]$NoModels)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
Write-Host "Build Sbobina con PyInstaller..."
& .\.venv\Scripts\python.exe -m PyInstaller --noconfirm --clean --distpath dist --workpath build sbobina.spec
if ($LASTEXITCODE -ne 0) { throw "PyInstaller e' fallito (exit $LASTEXITCODE)" }

$dest = Join-Path $root 'dist\Sbobina'
if (-not (Test-Path -LiteralPath $dest)) { throw "Cartella di build non trovata: $dest" }

if (-not $NoModels) {
  foreach ($m in @('tiny', 'base', 'small', 'diarization')) {
    $src = Join-Path $root "models\$m"
    $dst = Join-Path $dest "models\$m"
    if (-not (Test-Path -LiteralPath $src)) { throw "Modello mancante: $src" }
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Copia del modello $m fallita (robocopy $LASTEXITCODE)" }
  }
}

Copy-Item (Join-Path $root 'README.md') (Join-Path $dest 'LEGGIMI.md') -Force
Copy-Item (Join-Path $root 'scripts\LEGGIMI.txt') (Join-Path $dest 'LEGGIMI.txt') -Force
if (Test-Path (Join-Path $root 'docs')) {
  Copy-Item (Join-Path $root 'docs') (Join-Path $dest 'docs') -Recurse -Force
}
Write-Host "Fatto: $dest\Sbobina.exe"
