# Bluetooth rápido: listar pareados, ligar/desligar rádio, conectar/desconectar áudio.
#   bt.ps1 list
#   bt.ps1 radio On|Off
#   bt.ps1 connect|disconnect <endereço hex de 12 dígitos>
param([string]$Action = 'list', [string]$Arg = '')
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
function Out-Json($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)) }

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
    $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
    if ($task.Wait(5000)) { return $task.Result }
    return $null
}
function Get-BtRadio {
    $null = [Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime]
    $list = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
    return $list | Where-Object { [string]$_.Kind -eq 'Bluetooth' } | Select-Object -First 1
}

switch ($Action) {
    'list' {
        $radio = Get-BtRadio
        $devs = @(Get-PnpDevice -Class Bluetooth | Where-Object { $_.InstanceId -match '^BTHENUM\\DEV_[0-9A-F]{12}\\' })
        $conn = @{}
        if ($devs.Count) {
            Get-PnpDeviceProperty -InstanceId @($devs.InstanceId) -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15' |
                ForEach-Object { $conn[$_.InstanceId] = [bool]$_.Data }
        }
        $out = foreach ($d in $devs) {
            $null = $d.InstanceId -match 'DEV_([0-9A-F]{12})'
            [ordered]@{ name = $d.FriendlyName; address = $Matches[1]; connected = [bool]$conn[$d.InstanceId] }
        }
        Out-Json ([ordered]@{ radio = if ($radio) { [string]$radio.State } else { 'Unavailable' }; devices = @($out) })
    }
    'radio' {
        $radio = Get-BtRadio
        if (-not $radio) { Out-Json @{ ok = $false; error = 'Sem adaptador Bluetooth' }; break }
        $null = [Windows.Devices.Radios.RadioState, Windows.System.Devices, ContentType = WindowsRuntime]
        $res = Await ($radio.SetStateAsync([Windows.Devices.Radios.RadioState]$Arg)) ([Windows.Devices.Radios.RadioAccessStatus])
        Out-Json @{ ok = ([string]$res -eq 'Allowed'); status = [string]$res }
    }
    { $_ -in 'connect', 'disconnect', 'info' } {
        Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class JarvisBt {
    [StructLayout(LayoutKind.Sequential)] public struct SYSTEMTIME { public ushort a, b, c, d, e, f, g, h; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct DEVICE_INFO {
        public int dwSize; public ulong Address; public uint ulClassofDevice;
        public bool fConnected; public bool fRemembered; public bool fAuthenticated;
        public SYSTEMTIME stLastSeen; public SYSTEMTIME stLastUsed;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 248)] public string szName;
    }
    [StructLayout(LayoutKind.Sequential)] public struct FIND_RADIO_PARAMS { public int dwSize; }
    [DllImport("bthprops.cpl")] static extern IntPtr BluetoothFindFirstRadio(ref FIND_RADIO_PARAMS p, out IntPtr hRadio);
    [DllImport("bthprops.cpl")] static extern bool BluetoothFindRadioClose(IntPtr h);
    [DllImport("bthprops.cpl")] static extern int BluetoothGetDeviceInfo(IntPtr hRadio, ref DEVICE_INFO info);
    [DllImport("bthprops.cpl")] static extern int BluetoothSetServiceState(IntPtr hRadio, ref DEVICE_INFO info, ref Guid svc, int flags);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    // Áudio: A2DP (fone/caixa), Handsfree (microfone) e AVRCP (controles)
    static readonly Guid[] Audio = {
        new Guid("0000110B-0000-1000-8000-00805F9B34FB"),
        new Guid("0000111E-0000-1000-8000-00805F9B34FB"),
        new Guid("0000110E-0000-1000-8000-00805F9B34FB"),
    };
    public static string Info(ulong addr) {
        var p = new FIND_RADIO_PARAMS { dwSize = Marshal.SizeOf(typeof(FIND_RADIO_PARAMS)) };
        IntPtr radio;
        IntPtr find = BluetoothFindFirstRadio(ref p, out radio);
        if (find == IntPtr.Zero) return "sem-radio";
        try {
            var info = new DEVICE_INFO { dwSize = Marshal.SizeOf(typeof(DEVICE_INFO)), Address = addr };
            int r = BluetoothGetDeviceInfo(radio, ref info);
            return "size=" + info.dwSize + " r=" + r + " name=" + info.szName + " connected=" + info.fConnected;
        } finally { CloseHandle(radio); BluetoothFindRadioClose(find); }
    }
    public static string Set(ulong addr, bool connect) {
        var p = new FIND_RADIO_PARAMS { dwSize = Marshal.SizeOf(typeof(FIND_RADIO_PARAMS)) };
        IntPtr radio;
        IntPtr find = BluetoothFindFirstRadio(ref p, out radio);
        if (find == IntPtr.Zero) return "sem-radio";
        try {
            var info = new DEVICE_INFO { dwSize = Marshal.SizeOf(typeof(DEVICE_INFO)), Address = addr };
            int r = BluetoothGetDeviceInfo(radio, ref info);
            if (r != 0) return "nao-pareado:" + r;
            int okCount = 0;
            foreach (var g in Audio) {
                Guid svc = g;
                if (connect) BluetoothSetServiceState(radio, ref info, ref svc, 0);
                if (BluetoothSetServiceState(radio, ref info, ref svc, connect ? 1 : 0) == 0) okCount++;
            }
            return okCount > 0 ? "ok" : "sem-servico-de-audio";
        } finally { CloseHandle(radio); BluetoothFindRadioClose(find); }
    }
}
'@
        $addr = [Convert]::ToUInt64($Arg, 16)
        if ($Action -eq 'info') { Out-Json @{ info = [JarvisBt]::Info($addr) }; break }
        $r = [JarvisBt]::Set($addr, $Action -eq 'connect')
        Out-Json @{ ok = ($r -eq 'ok'); status = $r }
    }
}
