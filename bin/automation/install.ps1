# Set up the two scheduled site updates on this machine. Safe to run again: it refreshes
# the installed runner, the clone, the Python environment and the task definitions.
#
#   powershell -ExecutionPolicy Bypass -File bin\automation\install.ps1
#
# It creates C:\Users\<you>\site-automation\ holding: run_update.py (a copy of the file
# beside this one), a clone of the site used only by the tasks, a Python environment for
# the Google Scholar script, and logs\. Then it registers two tasks for the current user:
#   bnglasner-site-labor-data   daily at 8:40 a.m., 9:10 a.m. and 1:00 p.m.
#   bnglasner-site-scholar      Mondays at 7:00 a.m.
#   bnglasner-site-wages        daily at 10:30 a.m.; does real work only when IPUMS posts a new month
# Both run only while you are logged in, and catch up after a missed start.
# To remove:  Unregister-ScheduledTask -TaskName bnglasner-site-labor-data, bnglasner-site-scholar -Confirm:$false
$ErrorActionPreference = "Stop"
$Home2 = Join-Path $env:USERPROFILE "site-automation"
$Repo = "https://github.com/bnglasner/bnglasner.github.io.git"
$Py = (Get-Command python.exe | Where-Object { $_.Source -notmatch "WindowsApps" } | Select-Object -First 1).Source
$Pyw = Join-Path (Split-Path $Py) "pythonw.exe"
if (-not (Test-Path $Pyw)) { $Pyw = $Py }

New-Item -ItemType Directory -Force (Join-Path $Home2 "logs") | Out-Null
Copy-Item (Join-Path $PSScriptRoot "run_update.py") (Join-Path $Home2 "run_update.py") -Force
$Clone = Join-Path $Home2 "bnglasner.github.io"
if (-not (Test-Path (Join-Path $Clone ".git"))) { git clone --quiet $Repo $Clone }
$Venv = Join-Path $Home2 "venv"
if (-not (Test-Path (Join-Path $Venv "Scripts\python.exe"))) { & $Py -m venv $Venv }
& (Join-Path $Venv "Scripts\python.exe") -m pip install --quiet --disable-pip-version-check -r (Join-Path $Clone "requirements.txt")

$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew
$Runner = Join-Path $Home2 "run_update.py"
function Register-SiteTask($Name, $Job, $Triggers, $Description, $Limit = $Settings) {
  $Action = New-ScheduledTaskAction -Execute $Pyw -Argument "`"$Runner`" $Job" -WorkingDirectory $Home2
  Register-ScheduledTask -TaskName $Name -Action $Action -Trigger $Triggers -Settings $Limit -Description $Description -Force | Out-Null
}
Register-SiteTask "bnglasner-site-labor-data" "labor" @(
  (New-ScheduledTaskTrigger -Daily -At "08:40"), (New-ScheduledTaskTrigger -Daily -At "09:10"), (New-ScheduledTaskTrigger -Daily -At "13:00")
) "Pulls BLS series for bnglasner.github.io/data and pushes them when a number changed. Log: $Home2\logs\labor.log"
Register-SiteTask "bnglasner-site-scholar" "scholar" @(
  (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "07:00")
) "Refreshes _data/citations.yml for bnglasner.github.io from Google Scholar. Log: $Home2\logs\scholar.log"
# The wage rebuild reruns the replication package when IPUMS posts a new CPS month, which takes hours.
$LongSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 8) -MultipleInstances IgnoreNew
Register-SiteTask "bnglasner-site-wages" "wages" @(
  (New-ScheduledTaskTrigger -Daily -At "10:30")
) "Checks IPUMS for a new CPS month; when there is one, reruns the wage replication package and pushes the tables behind bnglasner.github.io/data/wages. Log: $Home2\logs\wages.log" $LongSettings
Get-ScheduledTask -TaskName "bnglasner-site-*" | Select-Object TaskName, State | Format-Table -AutoSize
