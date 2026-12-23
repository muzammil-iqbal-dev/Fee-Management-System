# Run as the Windows user who saved the local Brevo key.
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$script = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'send-monthly.js')).Path
$directory = Join-Path $HOME '.jinnah-reports'
$settings = Join-Path $directory 'addresses.json'
$mailConfig = Get-Content -Raw -LiteralPath $settings | ConvertFrom-Json
if (!(Test-Path -LiteralPath (Join-Path $directory 'brevo.dpapi'))) {throw 'Save the Brevo key first.'}
if (!(Test-Path -LiteralPath (Join-Path $HOME '.jinnah-sandbox\preview.sqlite'))) {throw 'No local ledger found.'}
if ((Get-TimeZone).Id -ne 'Pakistan Standard Time') {throw 'This schedule requires Pakistan time.'}
if (!$mailConfig.REPORT_TO -or !$mailConfig.REPORT_FROM) {throw 'Check the sender and recipient.'}
$name = 'Jinnah Monthly Reports'
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {throw 'A report schedule already exists.'}
$now = Get-Date
$period = $now.ToString('yyyy-MM')
$first = (Get-Date -Year $now.Year -Month $now.Month -Day 1 -Hour 9 -Minute 0 -Second 0).AddMonths(1)
$daily = New-ScheduledTaskTrigger -Daily -At $first
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$action = New-ScheduledTaskAction -Execute $node -Argument ('"' + $script + '"') -WorkingDirectory $project
$options = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 30)
$mailConfig | Add-Member -NotePropertyName startMonth -NotePropertyValue $period -Force
[IO.File]::WriteAllText($settings, ($mailConfig | ConvertTo-Json -Compress), [Text.UTF8Encoding]::new($false))
Register-ScheduledTask -TaskName $name -Description 'Check for completed unsent months at 09:00 PKT. Send each monthly PDF once through Brevo from the local Jinnah ledger.' -Trigger $daily -Action $action -Settings $options -Principal $principal | Out-Null
Get-ScheduledTask -TaskName $name | Select-Object TaskName,State
Get-ScheduledTaskInfo -TaskName $name | Select-Object -ExpandProperty NextRunTime

