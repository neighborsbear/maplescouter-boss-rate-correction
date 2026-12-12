# 확장 폴더를 GitHub 최신으로 갱신 (fast-forward만, 로컬 수정이 있으면 건드리지 않음)
# 작업 스케줄러가 주기적으로 실행. 결과는 tools\update.log 에 기록
$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
$log = Join-Path $PSScriptRoot 'update.log'

function Write-Log($msg) {
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg" | Out-File -FilePath $log -Append -Encoding utf8
}

# 로그가 너무 커지지 않게 최근 500줄만 유지
if ((Test-Path $log) -and (Get-Item $log).Length -gt 200KB) {
    Get-Content $log -Tail 500 -Encoding utf8 | Set-Content $log -Encoding utf8
}

$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) { Write-Log 'git 을 찾을 수 없음'; exit 1 }

$before = (& $git -C $repo rev-parse HEAD) 2>$null
$out = (& $git -C $repo pull --ff-only --quiet 2>&1 | Out-String).Trim()
$code = $LASTEXITCODE
$after = (& $git -C $repo rev-parse HEAD) 2>$null

if ($code -ne 0) {
    Write-Log "pull 실패 (exit $code): $out"
    exit $code
}
if ($before -ne $after) {
    Write-Log "업데이트됨 $($before.Substring(0,7)) -> $($after.Substring(0,7))"
}
