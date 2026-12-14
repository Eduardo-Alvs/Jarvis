# Controla uma chamada do Teams aberta FORA do Jarvis (app ou navegador) pelos
# atalhos oficiais do Teams: foca a janela do Teams e envia a tecla.
#   call.ps1 mute|video|share|leave|hand|focus
param([string]$Action = 'focus')
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class JarvisWin {
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, int flags, IntPtr extra);
}
'@
# janela de reunião primeiro; depois qualquer janela do Teams
$wins = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match 'Teams' }
$win = $wins | Where-Object { $_.MainWindowTitle -match 'Reuni|Meeting|Chamada|Call|Calling' } | Select-Object -First 1
if (-not $win) { $win = $wins | Select-Object -First 1 }
if (-not $win) { [Console]::Out.WriteLine('{"ok":false,"error":"Nenhuma janela do Teams aberta"}'); exit 0 }

$h = $win.MainWindowHandle
if ([JarvisWin]::IsIconic($h)) { [JarvisWin]::ShowWindow($h, 9) | Out-Null }
# um toque de ALT libera o SetForegroundWindow
[JarvisWin]::keybd_event(0x12, 0, 0, [IntPtr]::Zero); [JarvisWin]::keybd_event(0x12, 0, 2, [IntPtr]::Zero)
[JarvisWin]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 250

$keys = @{ mute = '^+m'; video = '^+o'; share = '^+e'; leave = '^+h'; hand = '^+k' }
if ($keys.ContainsKey($Action)) {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.SendKeys]::SendWait($keys[$Action])
}
[Console]::Out.WriteLine((@{ ok = $true; window = $win.MainWindowTitle } | ConvertTo-Json -Compress))
