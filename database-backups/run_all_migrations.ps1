$ErrorActionPreference = 'Continue'
$bin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin'
$root = Split-Path $PSScriptRoot -Parent
$envVals = @{}
Get-Content "$root\server\.env" | Where-Object { $_ -match '^\s*DB_\w+=' } | ForEach-Object {
  $k, $v = $_ -split '=', 2; $envVals[$k.Trim()] = $v.Trim()
}
$env:MYSQL_PWD = $envVals['DB_PASSWORD']
$common = @('-h', $envVals['DB_HOST'], '-P', $envVals['DB_PORT'], '-u', $envVals['DB_USER'])
$db = $envVals['DB_NAME']
$log = "$PSScriptRoot\migration_run.log"
"" | Set-Content $log

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$backup = "$PSScriptRoot\${db}_before_migrations_$stamp.sql"
& "$bin\mysqldump.exe" @common --routines --triggers --single-transaction --result-file="$backup" $db 2>&1 | Out-File $log -Append
if ($LASTEXITCODE -ne 0) { "BACKUP FAILED - aborting" | Out-File $log -Append; exit 1 }
"BACKUP OK: $backup" | Out-File $log -Append

Get-ChildItem "$root\server\sql\migrations\*.sql" | Sort-Object Name | ForEach-Object {
  $out = & "$bin\mysql.exe" @common --default-character-set=utf8mb4 $db -e "source $($_.FullName -replace '\\','/')" 2>&1 | Out-String
  if ($LASTEXITCODE -eq 0) { "OK    $($_.Name)" | Out-File $log -Append }
  else { "FAIL  $($_.Name)`n      $($out.Trim() -replace "`n","`n      ")" | Out-File $log -Append }
}
"DONE" | Out-File $log -Append
Remove-Item Env:MYSQL_PWD
