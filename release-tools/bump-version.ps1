param(
    [string]$Version
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot

$answer = if ($Version) { $Version } else { Read-Host 'Enter version (e.g. 1.2.3 or v1.2.3)' }
$plain = $answer.Trim().TrimStart('v', 'V')

$segments = $plain.Split('.')
$valid = ($segments.Count -eq 3)
foreach ($segment in $segments) {
    $number = 0
    if (-not [int]::TryParse($segment, [ref]$number)) { $valid = $false }
}
if (-not $valid) {
    Write-Host "Invalid version: $answer (expected 1.2.3)" -ForegroundColor Red
    exit 1
}

$oldVersion = ([System.IO.File]::ReadAllText((Join-Path $root 'package.json')) | ConvertFrom-Json).version
if ($oldVersion -eq $plain) {
    Write-Host "Version is already $plain, nothing to do" -ForegroundColor Yellow
    exit 0
}

$edits = @(
    @{ File = 'package.json';         Old = '"version": "' + $oldVersion + '"';     New = '"version": "' + $plain + '"';     Count = 1 }
    @{ File = 'package-lock.json';    Old = '"version": "' + $oldVersion + '"';     New = '"version": "' + $plain + '"';     Count = 2 }
    @{ File = 'manifest.json';        Old = '"version": "' + $oldVersion + '"';     New = '"version": "' + $plain + '"';     Count = 1 }
    @{ File = 'README.md';            Old = 'version-' + $oldVersion + '-blue.svg'; New = 'version-' + $plain + '-blue.svg'; Count = 1 }
    @{ File = 'README.md';            Old = 'git tag v' + $oldVersion;              New = 'git tag v' + $plain;              Count = 1 }
    @{ File = 'src/popup/popup.html'; Old = '>v' + $oldVersion + '</span>';         New = '>v' + $plain + '</span>';         Count = 1 }
)

$texts = @{}
foreach ($edit in $edits) {
    $path = Join-Path $root $edit.File
    if (-not $texts.ContainsKey($path)) {
        if (-not (Test-Path -LiteralPath $path)) {
            Write-Host "File not found: $($edit.File)" -ForegroundColor Red
            exit 1
        }
        $texts[$path] = [System.IO.File]::ReadAllText($path)
    }

    $text = $texts[$path]
    $found = 0
    $index = 0
    while ($found -lt $edit.Count) {
        $position = $text.IndexOf($edit.Old, $index, [System.StringComparison]::Ordinal)
        if ($position -lt 0) { break }
        $text = $text.Substring(0, $position) + $edit.New + $text.Substring($position + $edit.Old.Length)
        $index = $position + $edit.New.Length
        $found++
    }

    if ($found -ne $edit.Count) {
        Write-Host "Cannot find '$($edit.Old)' in $($edit.File), aborted, no file was written" -ForegroundColor Red
        exit 1
    }
    $texts[$path] = $text
}

foreach ($path in $texts.Keys) {
    [System.IO.File]::WriteAllText($path, $texts[$path], (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Updated $($path.Substring($root.Length + 1))"
}

Write-Host "Version bumped to $plain"