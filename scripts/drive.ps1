# Driver: one fresh headless Claude session per milestone. ASCII only (PowerShell 5.1).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\drive.ps1 [-MaxSessions 12] [-BudgetUsd 0] [-TimeoutHours 4] [-MaxLimitWaits 4]
param(
    [int]$MaxSessions = 12,
    [double]$BudgetUsd = 0,
    [double]$TimeoutHours = 4,
    # A session stopped by a Claude usage limit sleeps until the reset instead of counting as a
    # failure. MaxLimitWaits bounds how many times one run will wait.
    [int]$MaxLimitWaits = 4,
    [int]$LimitBufferSec = 180
)

# Continue, not Stop: PS 5.1 can turn git's stderr warnings into terminating errors when
# output is redirected. Every native call below is judged by its exit code or by STATUS.md.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$env:CI = '1'
$statusFile = Join-Path $root 'STATUS.md'
New-Item -ItemType Directory -Force -Path (Join-Path $root 'runs') | Out-Null

function Get-Next {
    $line = Get-Content $statusFile -Encoding UTF8 | Where-Object { $_ -match '^Next:\s*(.+)$' } | Select-Object -First 1
    if (-not $line) { throw 'STATUS.md has no Next: line' }
    return ($line -replace '^Next:\s*', '').Trim()
}

function Set-Blocked([string]$milestone, [string]$why) {
    $lines = Get-Content $statusFile -Encoding UTF8
    $lines = $lines | ForEach-Object { if ($_ -match '^Next:') { "Next: BLOCKED: $why; then set Next: $milestone" } else { $_ } }
    $lines += "- $(Get-Date -Format 'yyyy-MM-dd') $milestone BLOCKED (driver) $why"
    [System.IO.File]::WriteAllLines($statusFile, [string[]]$lines)
    git add STATUS.md
    git commit -q -m "driver: $milestone blocked"
}

# Seconds to sleep after a usage-limit stop. Reads "resets 4:10pm" / "resets 6pm" from the
# session output (local time); falls back to 30 min, never more than 6 h.
function Get-LimitWaitSeconds([string]$text) {
    $m = [regex]::Match($text, 'resets\s+(\d{1,2})(?::(\d{2}))?\s*([ap]m)', 'IgnoreCase')
    if (-not $m.Success) { return 1800 }
    $h = [int]$m.Groups[1].Value % 12
    if ($m.Groups[3].Value -ieq 'pm') { $h += 12 }
    $min = 0
    if ($m.Groups[2].Success) { $min = [int]$m.Groups[2].Value }
    $now = Get-Date
    $target = $now.Date.AddHours($h).AddMinutes($min)
    if ($target -le $now) { $target = $target.AddDays(1) }
    $secs = [int](($target - $now).TotalSeconds) + $LimitBufferSec
    if ($secs -gt 21600) { $secs = 21600 }
    return $secs
}

function Test-Verify {
    if (-not (Test-Path (Join-Path $root 'package.json'))) { return $true }
    $log = Join-Path $root 'runs\verify-last.log'
    # cmd /c keeps native stderr out of PowerShell error records (see windows-env rules)
    cmd /c "npm run verify > `"$log`" 2>&1"
    return ($LASTEXITCODE -eq 0)
}

$template = Get-Content (Join-Path $root 'orchestrator\MILESTONE_PROMPT.md') -Raw -Encoding UTF8
$failures = @{}
$limitWaits = 0

for ($s = 1; $s -le $MaxSessions; $s++) {
    $next = Get-Next
    if ($next -eq 'DONE') { Write-Host 'All milestones done.'; break }
    if ($next -like 'BLOCKED*') { Write-Host "Stopped: $next"; break }
    if ($next -notmatch '^M\d+$') { Write-Host "Unrecognised Next: '$next'"; break }

    $dirty = git status --porcelain
    if ($dirty) { Write-Host 'Working tree not clean; commit or stash first.'; break }

    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $out = Join-Path $root "runs\$stamp-$next.json"
    $promptFile = Join-Path $root "runs\$stamp-$next.prompt.md"
    [System.IO.File]::WriteAllText($promptFile, $template.Replace('{{MILESTONE}}', $next))
    Write-Host "[$stamp] Session $s starting $next"

    # Prompt goes in on stdin: PS 5.1 mangles embedded quotes in native-exe arguments.
    $budget = ''
    if ($BudgetUsd -gt 0) { $budget = "--max-budget-usd $BudgetUsd" }
    $headBefore = git rev-parse HEAD
    # Started as a process so a hung session can be killed after -TimeoutHours. A timeout is
    # handled like a crash below: uncommitted work is stashed and the next session resumes.
    $cmdArgs = "/c claude -p --permission-mode auto --output-format json --no-session-persistence $budget < `"$promptFile`" > `"$out`" 2>&1"
    $proc = Start-Process -FilePath 'cmd.exe' -ArgumentList $cmdArgs -NoNewWindow -PassThru
    $null = $proc.Handle   # PS 5.1: without touching Handle, ExitCode can come back empty
    if ($proc.WaitForExit([int]($TimeoutHours * 3600 * 1000))) {
        $exit = $proc.ExitCode
    } else {
        # /T kills the whole tree: claude, its subagents' shells, any verify/web server it started
        cmd /c "taskkill /T /F /PID $($proc.Id) > nul 2>&1"
        $proc.WaitForExit(60000) | Out-Null
        $exit = 'timeout'
        # A killed git can leave its lock behind; nothing else runs git now.
        $lock = Join-Path $root '.git\index.lock'
        if (Test-Path $lock) { Remove-Item -Force $lock }
    }
    Write-Host "[$(Get-Date -Format 'HHmmss')] $next session exited with code $exit. Log: $out"
    # taskkill /T misses orphans whose parent already exited; free the e2e port either way.
    Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

    # Advanced = Next: changed AND everything is committed. A session killed or crashed after
    # editing STATUS.md but before committing counts as not advanced; the stash reverts it.
    $after = Get-Next
    $dirtyAfter = git status --porcelain
    $advanced = ($after -ne $next) -and (-not $dirtyAfter)

    if (-not $advanced) {
        # Crash, timeout, usage limit or give-up. Keep committed chunks; park uncommitted work in
        # a stash (never discard it), then let a fresh session resume from orchestrator\chunks-$next.md.
        if ($dirtyAfter) { git stash push -u -q -m "drive: unfinished $next $stamp" }
        # Usage limit: not a failure. Sleep until the reset, then resume the same milestone.
        $outText = ''
        if (Test-Path $out) { $outText = Get-Content $out -Raw -Encoding UTF8 }
        if (($outText -match '"is_error"\s*:\s*true') -and ($outText -match 'hit your [^"]*limit') -and ($limitWaits -lt $MaxLimitWaits)) {
            $limitWaits++
            $wait = Get-LimitWaitSeconds $outText
            $until = (Get-Date).AddSeconds($wait).ToString('HH:mm')
            Write-Host "Usage limit hit. Sleeping until $until (wait $limitWaits of $MaxLimitWaits)."
            Start-Sleep -Seconds $wait
            $s--   # a limit stop does not use up a session
            continue
        }
        $headAfter = git rev-parse HEAD
        if ($headAfter -ne $headBefore) {
            # It committed chunks, so it is making progress: do not count it. MaxSessions bounds this.
            $failures[$next] = 0
            Write-Host "$next did not advance but committed work; resuming."
        } else {
            $failures[$next] = 1 + [int]$failures[$next]
            Write-Host "$next did not advance (attempt $($failures[$next]))."
        }
        if ($failures[$next] -ge 2) { Write-Host "$next failed twice. Stopping. See git stash list."; break }
        continue
    }
    # Verify every session that logged DONE, including ones that stop at a human gate.
    $lastLog = Get-Content $statusFile -Encoding UTF8 | Where-Object { $_ -match '^- ' } | Select-Object -Last 1
    $claimedDone = $lastLog -match (" " + [regex]::Escape($next) + " DONE")
    if (-not $claimedDone) { continue }   # session logged BLOCKED itself; next iteration stops

    if (-not (Test-Verify)) {
        if (git status --porcelain) { git stash push -u -q -m "drive: after $next $stamp" }
        Set-Blocked $next "npm run verify fails after $next claimed done (runs\verify-last.log)"
        Write-Host "$next claimed done but verify fails. Marked BLOCKED."
        break
    }
}
Write-Host "Next: $(Get-Next)"
