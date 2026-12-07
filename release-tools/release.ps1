$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$bumpScript = Join-Path $PSScriptRoot 'bump-version.ps1'

$answer = Read-Host 'Enter version (e.g. 1.2.3 or v1.2.3)'
if (-not $answer) {
    Write-Host 'No version entered, aborted' -ForegroundColor Red
    exit 1
}
$tag = 'v' + $answer.Trim().TrimStart('v', 'V')

$branch = (& git -C $root rev-parse --abbrev-ref HEAD | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $branch -eq 'HEAD') {
    Write-Host 'Cannot determine current branch, aborted' -ForegroundColor Red
    exit 1
}

$existingTag = (& git -C $root tag -l $tag | Out-String).Trim()
if ($existingTag) {
    Write-Host "Tag $tag already exists locally, aborted" -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host "Branch : $branch"
Write-Host "Commit : chore: 版本更新至 $tag"
Write-Host "Tag    : $tag"
Write-Host "Push   : origin $branch, origin $tag"
Write-Host ''
$confirm = Read-Host 'Proceed? (y/N)'
if ($confirm -notmatch '^[yY]$') {
    Write-Host 'Aborted by user, nothing was changed' -ForegroundColor Yellow
    exit 1
}

& $bumpScript -Version $answer
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Version bump failed, aborted' -ForegroundColor Red
    exit 1
}

$changes = (& git -C $root status --porcelain | Out-String).Trim()
if (-not $changes) {
    Write-Host 'Nothing to commit, aborted' -ForegroundColor Yellow
    exit 1
}

& git -C $root add -A
if ($LASTEXITCODE -ne 0) { Write-Host 'git add failed, aborted' -ForegroundColor Red; exit 1 }

& git -C $root commit -m "chore: 版本更新至 $tag"
if ($LASTEXITCODE -ne 0) { Write-Host 'git commit failed, aborted' -ForegroundColor Red; exit 1 }

& git -C $root tag -a $tag -m "chore: 发布 $tag"
if ($LASTEXITCODE -ne 0) { Write-Host 'git tag failed, aborted' -ForegroundColor Red; exit 1 }

& git -C $root push origin $branch
if ($LASTEXITCODE -ne 0) { Write-Host 'git push branch failed, aborted' -ForegroundColor Red; exit 1 }

& git -C $root push origin $tag
if ($LASTEXITCODE -ne 0) { Write-Host 'git push tag failed, aborted' -ForegroundColor Red; exit 1 }

Write-Host ''
Write-Host "Released $tag on origin/$branch" -ForegroundColor Green