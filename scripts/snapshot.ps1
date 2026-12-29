# Save a copy of the current code as a named version under versions/.
#   .\scripts\snapshot.ps1 "before library change"
# List versions with:  .\scripts\snapshot.ps1 -List
param([string]$Note = 'snapshot', [switch]$List)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$vdir = Join-Path $root 'versions'
if ($List) {
  if (Test-Path $vdir) { Get-ChildItem $vdir -Directory | Sort-Object Name | ForEach-Object { $_.Name } } else { 'No versions yet.' }
  return
}
$slug = ($Note -replace '[^A-Za-z0-9]+', '-').Trim('-').ToLower()
if (-not $slug) { $slug = 'snapshot' }
$dest = Join-Path $vdir ("{0}_{1}" -f (Get-Date -Format 'yyyy-MM-dd_HHmmss'), $slug)
New-Item -ItemType Directory -Force $dest | Out-Null
# code and config only (not node_modules, dist or earlier versions)
robocopy (Join-Path $root 'src') (Join-Path $dest 'src') /E /NFL /NDL /NJH /NJS /NP | Out-Null
robocopy (Join-Path $root 'scripts') (Join-Path $dest 'scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
foreach ($f in 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'sotPlugin.ts', 'README.md', '.gitignore') {
  $p = Join-Path $root $f
  if (Test-Path $p) { Copy-Item $p $dest }
}
Write-Output "Saved version: $(Split-Path $dest -Leaf)"
