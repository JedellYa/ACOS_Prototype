# Put an earlier version back. The current state is saved first, so a restore can itself be undone.
#   .\scripts\snapshot.ps1 -List                 (see version names)
#   .\scripts\restore.ps1 2026-12-22_150000_baseline
# A unique part of the name is enough, e.g.  .\scripts\restore.ps1 baseline
param([Parameter(Mandatory = $true)][string]$Version)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$vdir = Join-Path $root 'versions'
$hits = @(Get-ChildItem $vdir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*$Version*" })
if ($hits.Count -eq 0) { throw "No version matches '$Version'. Run .\scripts\snapshot.ps1 -List" }
if ($hits.Count -gt 1) { throw "'$Version' matches several versions: $($hits.Name -join ', '). Use more of the name." }
$src = $hits[0].FullName
& (Join-Path $PSScriptRoot 'snapshot.ps1') "before-restore-$($hits[0].Name.Substring(0, [Math]::Min(30, $hits[0].Name.Length)))"
robocopy (Join-Path $src 'src') (Join-Path $root 'src') /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
foreach ($f in 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'sotPlugin.ts', 'README.md', '.gitignore') {
  $p = Join-Path $src $f
  if (Test-Path $p) { Copy-Item $p $root -Force }
}
Write-Output "Restored $($hits[0].Name). If package.json changed, run npm install."
