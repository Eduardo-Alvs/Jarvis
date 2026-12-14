# Coleta a ficha completa da máquina e devolve um JSON.
#   sysinfo.ps1 fast  -> quase tudo (~1 s)
#   sysinfo.ps1 slow  -> discos físicos e saúde da bateria (~3 s)
param([string]$Part = 'fast')
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function GB($b) { if ($b) { [math]::Round($b / 1GB, 1) } else { $null } }
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

$cs   = Get-CimInstance Win32_ComputerSystem
$os   = Get-CimInstance Win32_OperatingSystem
$cpu  = Get-CimInstance Win32_Processor | Select-Object -First 1
$bios = Get-CimInstance Win32_BIOS
$bb   = Get-CimInstance Win32_BaseBoard
$prod = Get-CimInstance Win32_ComputerSystemProduct
$cv   = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'

if ($Part -eq 'slow') {
    $physical = @(Get-PhysicalDisk | ForEach-Object {
        [ordered]@{ name = $_.FriendlyName; type = [string]$_.MediaType; bus = [string]$_.BusType; sizeGB = GB $_.Size; health = [string]$_.HealthStatus }
    })
    # powercfg traz a capacidade original da bateria sem precisar de admin
    $bh = $null
    $xmlPath = Join-Path $env:TEMP 'jarvis-battery.xml'
    if (Get-CimInstance Win32_Battery) {
        powercfg /batteryreport /xml /output $xmlPath | Out-Null
        $bat = ([xml](Get-Content $xmlPath -Raw)).BatteryReport.Batteries.Battery | Select-Object -First 1
        if ($bat) {
            $bh = [ordered]@{
                designmWh = [int64]$bat.DesignCapacity; fullmWh = [int64]$bat.FullChargeCapacity; cycles = [int]$bat.CycleCount
                chemistry = [string]$bat.Chemistry; maker = [string]$bat.Manufacturer; id = [string]$bat.Id
                health = if ([int64]$bat.DesignCapacity) { [math]::Round(100 * [int64]$bat.FullChargeCapacity / [int64]$bat.DesignCapacity) } else { $null }
            }
        }
        Remove-Item $xmlPath -ErrorAction SilentlyContinue
    }
    $hotfix = Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1
    $bitlocker = if ($isAdmin) { @(Get-CimInstance -Namespace 'root\cimv2\Security\MicrosoftVolumeEncryption' -ClassName Win32_EncryptableVolume |
        ForEach-Object { [ordered]@{ letter = $_.DriveLetter; on = ($_.ProtectionStatus -eq 1) } }) } else { $null }
    [Console]::Out.WriteLine(([ordered]@{
        disks = $physical; batteryHealth = $bh; bitlocker = $bitlocker
        lastUpdate = if ($hotfix.InstalledOn) { $hotfix.InstalledOn.ToString('dd/MM/yyyy') + " ($($hotfix.HotFixID))" } else { $null }
    } | ConvertTo-Json -Compress -Depth 4))
    exit 0
}

$gpuReg = @(Get-ChildItem 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue | ForEach-Object { Get-ItemProperty $_.PSPath })
$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object {
    # AdapterRAM é 32 bits (trava em 4 GB); o registro tem o valor real
    $vram = $null
    $name = $_.Name
    $r = $gpuReg | Where-Object { $_.DriverDesc -eq $name -and $_.'HardwareInformation.qwMemorySize' } | Select-Object -First 1
    if ($r) { $vram = [int64]$r.'HardwareInformation.qwMemorySize' }
    if (-not $vram) { $vram = [int64]$_.AdapterRAM }
    [ordered]@{
        name = $_.Name; driver = $_.DriverVersion; driverDate = if ($_.DriverDate) { $_.DriverDate.ToString('dd/MM/yyyy') } else { $null }
        vramGB = GB $vram; resolution = if ($_.CurrentHorizontalResolution) { "$($_.CurrentHorizontalResolution)x$($_.CurrentVerticalResolution)" } else { $null }
        refresh = $_.CurrentRefreshRate
    }
})

$mem = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object {
    [ordered]@{ slot = $_.DeviceLocator; sizeGB = GB $_.Capacity; speed = $_.ConfiguredClockSpeed; maker = ($_.Manufacturer -as [string]).Trim(); part = ($_.PartNumber -as [string]).Trim() }
})
$memType = switch ((Get-CimInstance Win32_PhysicalMemory | Select-Object -First 1).SMBIOSMemoryType) { 20 {'DDR'} 21 {'DDR2'} 24 {'DDR3'} 26 {'DDR4'} 34 {'DDR5'} 30 {'LPDDR4'} 35 {'LPDDR5'} default { $null } }

$volumes = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
    [ordered]@{ letter = $_.DeviceID; label = $_.VolumeName; fs = $_.FileSystem; sizeGB = GB $_.Size; freeGB = GB $_.FreeSpace }
})

$ssid = $null
$wlan = netsh wlan show interfaces 2>$null
if ($wlan) {
    $line = $wlan | Where-Object { $_ -match '^\s*SSID\s*:' } | Select-Object -First 1
    if ($line) { $ssid = ($line -split ':', 2)[1].Trim() }
    $sig = $wlan | Where-Object { $_ -match '^\s*(Sinal|Signal)\s*:' } | Select-Object -First 1
    $signal = if ($sig) { ($sig -split ':', 2)[1].Trim() } else { $null }
}
$nets = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {
    $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' -and $_.NetworkInterfaceType -ne 'Tunnel' } | ForEach-Object {
    $p = $_.GetIPProperties()
    $mac = ($_.GetPhysicalAddress().GetAddressBytes() | ForEach-Object { $_.ToString('X2') }) -join '-'
    [ordered]@{
        name = $_.Name; desc = $_.Description; mac = $mac
        speed = if ($_.Speed -ge 1e9) { "$([math]::Round($_.Speed / 1e9, 1)) Gbps" } elseif ($_.Speed -gt 0) { "$([math]::Round($_.Speed / 1e6)) Mbps" } else { $null }
        ipv4 = @($p.UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.Address.ToString() })[0]
        gateway = @($p.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.Address.ToString() })[0]
        dns = @($p.DnsAddresses | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.ToString() })
        virtual = ($_.Description -match 'Hyper-V|Virtual|VMware|VirtualBox|TAP|WSL|Loopback')
        wifi = ($_.NetworkInterfaceType -eq 'Wireless80211')
    }
})

$battery = $null
$b = Get-CimInstance Win32_Battery | Select-Object -First 1
if ($b) {
    $battery = [ordered]@{
        name = $b.Name; charge = $b.EstimatedChargeRemaining
        status = switch ($b.BatteryStatus) { 1 {'Descarregando'} 2 {'Na tomada'} 3 {'Carregada'} 6 {'Carregando'} 7 {'Carregando'} default { $null } }
        minutesLeft = if ($b.EstimatedRunTime -and $b.EstimatedRunTime -lt 10000) { $b.EstimatedRunTime } else { $null }
    }
}

$temps = @(Get-CimInstance -Namespace root\wmi -ClassName MSAcpi_ThermalZoneTemperature | ForEach-Object {
    [ordered]@{ zone = ($_.InstanceName -split '\\')[-1]; celsius = [math]::Round($_.CurrentTemperature / 10 - 273.15, 1) }
})

$tpm = Get-Tpm
$av = @(Get-CimInstance -Namespace root\SecurityCenter2 -ClassName AntiVirusProduct | ForEach-Object { $_.displayName })

$top = @(Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 8 | ForEach-Object {
    [ordered]@{ name = $_.ProcessName; memMB = [math]::Round($_.WorkingSet64 / 1MB) }
})

$out = [ordered]@{
    isAdmin = $isAdmin
    device = [ordered]@{
        name = $env:COMPUTERNAME; user = "$env:USERDOMAIN\$env:USERNAME"; maker = $cs.Manufacturer; model = $cs.Model
        family = $cs.SystemFamily; serial = $bios.SerialNumber; uuid = $prod.UUID
        type = switch ($cs.PCSystemType) { 1 {'Desktop'} 2 {'Notebook'} 3 {'Workstation'} default {'PC'} }
        domain = if ($cs.PartOfDomain) { $cs.Domain } else { $cs.Workgroup }
    }
    os = [ordered]@{
        name = $os.Caption; version = $cv.DisplayVersion; build = "$($cv.CurrentBuild).$($cv.UBR)"; arch = $os.OSArchitecture
        installed = $os.InstallDate.ToString('dd/MM/yyyy'); lastBoot = $os.LastBootUpTime.ToString('dd/MM/yyyy HH:mm')
        locale = (Get-Culture).Name; timezone = (Get-TimeZone).DisplayName
    }
    cpu = [ordered]@{
        name = ($cpu.Name -as [string]).Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors
        maxMHz = $cpu.MaxClockSpeed; socket = $cpu.SocketDesignation; virtualization = [bool]$cpu.VirtualizationFirmwareEnabled
        l2KB = $cpu.L2CacheSize; l3KB = $cpu.L3CacheSize
    }
    memory = [ordered]@{ totalGB = GB $cs.TotalPhysicalMemory; type = $memType; slotsUsed = $mem.Count; modules = $mem }
    gpus = $gpus
    volumes = $volumes
    network = [ordered]@{ ssid = $ssid; signal = $signal; adapters = $nets }
    battery = $battery
    board = [ordered]@{ maker = $bb.Manufacturer; product = $bb.Product; bios = "$($bios.Manufacturer) $($bios.SMBIOSBIOSVersion)"; biosDate = if ($bios.ReleaseDate) { $bios.ReleaseDate.ToString('dd/MM/yyyy') } else { $null } }
    security = [ordered]@{
        tpm = if ($tpm) { [bool]$tpm.TpmPresent } else { $null }; tpmReady = if ($tpm) { [bool]$tpm.TpmReady } else { $null }
        secureBoot = $(try { Confirm-SecureBootUEFI -ErrorAction Stop } catch { $null }); antivirus = $av
    }
    temps = $temps
    topProcesses = $top
}
[Console]::Out.WriteLine(($out | ConvertTo-Json -Compress -Depth 5))
