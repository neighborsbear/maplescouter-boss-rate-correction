# 자동 업데이트 작업 등록: 로그온 시 + 1시간마다 tools\update.ps1 실행 (현재 사용자, 관리자 권한 불필요)
# 해제: .\install-autoupdate.ps1 -Uninstall
param([switch]$Uninstall)

$taskName = '환산 보스배율 보정 자동 업데이트'

if ($Uninstall) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "작업 삭제됨: $taskName"
    exit 0
}

$script = Join-Path $PSScriptRoot 'update.ps1'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action = New-ScheduledTaskAction -Execute $ps `
    -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$hourly = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 5)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($atLogon, $hourly) -Settings $settings `
    -Description 'git pull 로 확장 파일 갱신 (확장이 버전 변경을 감지해 자동 재로드)' -Force | Out-Null

Write-Host "작업 등록됨: $taskName (로그온 시 + 1시간마다)"
Write-Host "로그: $(Join-Path $PSScriptRoot 'update.log')"
