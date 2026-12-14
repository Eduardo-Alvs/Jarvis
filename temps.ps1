# Temperaturas da maquina em JSON.
# 1) LibreHardwareMonitor / OpenHardwareMonitor abertos: sensores reais de CPU, GPU e discos.
# 2) Sempre: zonas termicas ACPI do firmware (precisam de administrador).
# 3) NVIDIA: nvidia-smi.
$ErrorActionPreference = 'SilentlyContinue'
$out = @{ source = ''; sensors = @() }

function Add-Sensor($name, $group, $c) {
  if ($c -eq $null) { return }
  $v = [double]$c
  if ($v -le 0 -or $v -ge 150) { return }
  $script:out.sensors += [pscustomobject]@{ name = $name; group = $group; c = [math]::Round($v, 1) }
}

foreach ($ns in 'root/LibreHardwareMonitor', 'root/OpenHardwareMonitor') {
  $list = Get-CimInstance -Namespace $ns -ClassName Sensor -Filter "SensorType='Temperature'" -ErrorAction SilentlyContinue
  if ($list) {
    $out.source = if ($ns -like '*Libre*') { 'lhm' } else { 'ohm' }
    foreach ($s in $list) {
      $p = [string]$s.Parent
      $g = if ($p -match 'cpu') { 'cpu' } elseif ($p -match 'gpu') { 'gpu' } elseif ($p -match 'hdd|nvme|ssd|storage') { 'disk' } else { 'board' }
      Add-Sensor $s.Name $g $s.Value
    }
    break
  }
}

$acpi = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue
$i = 0
foreach ($z in $acpi) {
  $i++
  $name = if (@($acpi).Count -gt 1) { "Sensor da placa $i" } else { 'Sensor da placa' }
  Add-Sensor $name 'board' ($z.CurrentTemperature / 10 - 273.15)
}
if (-not $out.source -and $acpi) { $out.source = 'acpi' }

$smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
if ($smi) {
  & $smi.Source --query-gpu=name,temperature.gpu --format=csv,noheader,nounits 2>$null | ForEach-Object {
    $parts = $_ -split ',\s*'
    if ($parts.Count -ge 2) { Add-Sensor $parts[0] 'gpu' $parts[1] }
  }
}

$out | ConvertTo-Json -Depth 4 -Compress
