# Volume de cada programa, como no Mixer de Volume do Windows (Core Audio).
# Fica aberto e recebe comandos pela entrada padrao, um por linha, com campos separados por TAB:
#   state | vol <id> <0-100> | mute <id> <0|1>      (id "master" = volume geral)
# Responde uma linha JSON por comando.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class JarvisMixer {
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEnumerator { [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out ICollection c); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice d); }
    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICollection { [PreserveSig] int GetCount(out int n); [PreserveSig] int Item(int i, out IDevice d); }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IManager { [PreserveSig] int a(IntPtr g, int f, out IntPtr o); [PreserveSig] int b(IntPtr g, int f, out IntPtr o); [PreserveSig] int GetSessionEnumerator(out ISessions s); }
    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISessions { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
    [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IControl {
        [PreserveSig] int GetState(out int s);
        [PreserveSig] int c1(out IntPtr p); [PreserveSig] int c2(IntPtr p, IntPtr g); [PreserveSig] int c3(out IntPtr p); [PreserveSig] int c4(IntPtr p, IntPtr g);
        [PreserveSig] int c5(out Guid g); [PreserveSig] int c6(IntPtr g, IntPtr c); [PreserveSig] int c7(IntPtr p); [PreserveSig] int c8(IntPtr p);
        [PreserveSig] int c9(out IntPtr p); [PreserveSig] int c10(out IntPtr p);
        [PreserveSig] int GetProcessId(out uint pid); [PreserveSig] int IsSystemSounds();
    }
    [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IVolume { [PreserveSig] int Set(float v, ref Guid g); [PreserveSig] int Get(out float v); [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g); [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); }
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEndpoint {
        [PreserveSig] int e1(IntPtr p); [PreserveSig] int e2(IntPtr p); [PreserveSig] int e3(out uint n); [PreserveSig] int e4(float v, ref Guid g);
        [PreserveSig] int Set(float v, ref Guid g); [PreserveSig] int e5(out float v); [PreserveSig] int Get(out float v);
        [PreserveSig] int e6(uint c, float v, ref Guid g); [PreserveSig] int e7(uint c, float v, ref Guid g); [PreserveSig] int e8(uint c, out float v); [PreserveSig] int e9(uint c, out float v);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g); [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
    }
    public class Session { public uint Pid; public bool System; public bool Active; public int Vol; public bool Mute; internal object V; }
    static Guid ctx = Guid.Empty;
    static object Open(IDevice d, string iid) { Guid g = new Guid(iid); object o; return d.Activate(ref g, 23, IntPtr.Zero, out o) == 0 ? o : null; }
    static IEndpoint Master() {
        IDevice d; if (((IEnumerator)new Enumerator()).GetDefaultAudioEndpoint(0, 1, out d) != 0) return null;
        return (IEndpoint)Open(d, "5CDF2C82-841E-4546-9722-0CF74078229A");
    }
    public static int[] GetMaster() { IEndpoint e = Master(); if (e == null) return null; float v; bool m; e.Get(out v); e.GetMute(out m); return new[] { (int)Math.Round(v * 100), m ? 1 : 0 }; }
    public static void SetMaster(int vol) { IEndpoint e = Master(); if (e != null) e.Set(vol / 100f, ref ctx); }
    public static void MuteMaster(bool m) { IEndpoint e = Master(); if (e != null) e.SetMute(m, ref ctx); }
    public static List<Session> All() {
        List<Session> list = new List<Session>(); ICollection col; int n;
        if (((IEnumerator)new Enumerator()).EnumAudioEndpoints(0, 1, out col) != 0) return list;
        col.GetCount(out n);
        for (int i = 0; i < n; i++) {
            IDevice d; ISessions ss; int k; if (col.Item(i, out d) != 0) continue;
            IManager mg = (IManager)Open(d, "77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
            if (mg == null || mg.GetSessionEnumerator(out ss) != 0) continue;
            ss.GetCount(out k);
            for (int j = 0; j < k; j++) {
                object o; if (ss.GetSession(j, out o) != 0) continue;
                IControl c = o as IControl; IVolume v = o as IVolume; if (c == null || v == null) continue;
                int st; c.GetState(out st); if (st == 2) continue;
                Session s = new Session(); s.V = v; s.Active = st == 1; s.System = c.IsSystemSounds() == 0; c.GetProcessId(out s.Pid);
                float f; bool m; v.Get(out f); v.GetMute(out m); s.Vol = (int)Math.Round(f * 100); s.Mute = m; list.Add(s);
            }
        }
        return list;
    }
    public static void SetVol(Session s, int vol) { ((IVolume)s.V).Set(vol / 100f, ref ctx); }
    public static void SetMute(Session s, bool m) { ((IVolume)s.V).SetMute(m, ref ctx); }
}
'@
$info = @{}
function Get-Info([uint32]$id) {
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if (-not $p) { return $null }
    $k = "$id|$($p.ProcessName)"
    if (-not $info.ContainsKey($k)) {
        $d = ''; try { $d = [string]$p.MainModule.FileVersionInfo.FileDescription } catch { }
        $info[$k] = @{ id = $p.ProcessName.ToLower(); path = [string]$p.Path; name = $(if ($d.Trim()) { $d.Trim() } else { $p.ProcessName }) }
    }
    return $info[$k]
}
function Get-Key($s) { if ($s.System) { return 'system' }; $i = Get-Info $s.Pid; if ($i) { return $i.id }; return '' }

while ($null -ne ($line = [Console]::In.ReadLine())) {
    $c = $line.Trim().Split("`t")
    if ($c[0] -eq 'vol') {
        $v = [Math]::Max(0, [Math]::Min(100, [int]$c[2]))
        if ($c[1] -eq 'master') { [JarvisMixer]::SetMaster($v) } else { foreach ($s in [JarvisMixer]::All()) { if ((Get-Key $s) -eq $c[1]) { [JarvisMixer]::SetVol($s, $v) } } }
    } elseif ($c[0] -eq 'mute') {
        $m = $c[2] -eq '1'
        if ($c[1] -eq 'master') { [JarvisMixer]::MuteMaster($m) } else { foreach ($s in [JarvisMixer]::All()) { if ((Get-Key $s) -eq $c[1]) { [JarvisMixer]::SetMute($s, $m) } } }
    }
    $apps = [ordered]@{}
    foreach ($s in [JarvisMixer]::All()) {
        $k = Get-Key $s; if (-not $k) { continue }
        if (-not $apps.Contains($k)) {
            $i = if ($s.System) { @{ path = ''; name = 'Sons do sistema' } } else { Get-Info $s.Pid }
            $apps[$k] = [ordered]@{ id = $k; name = $i.name; path = $i.path; active = $false; vol = $s.Vol; mute = $s.Mute }
        }
        # o mesmo programa pode ter varias saidas: vale a que esta tocando
        if ($s.Active -and -not $apps[$k].active) { $apps[$k].active = $true; $apps[$k].vol = $s.Vol; $apps[$k].mute = $s.Mute }
    }
    $g = [JarvisMixer]::GetMaster()
    $o = [ordered]@{ master = $(if ($g) { @{ vol = $g[0]; mute = ($g[1] -eq 1) } } else { $null }); apps = @($apps.Values) }
    [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4))
}
