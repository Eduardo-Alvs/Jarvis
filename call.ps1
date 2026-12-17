# Controla uma chamada do Teams aberta FORA do Jarvis (navegador ou app novo do Teams).
# Fica aberto e recebe comandos pela entrada padrão, um por linha:
#   state | mute | video | share | leave | hand | focus | accept | decline
# Usa a acessibilidade do Windows (UI Automation) para ler e apertar os botões reais
# da reunião, sem roubar o foco. Se não achar o botão, cai no atalho de teclado do Teams.
# Responde uma linha JSON por comando.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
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
$UIA = [Windows.Automation.AutomationElement]
$Scope = [Windows.Automation.TreeScope]
$buttonCond = New-Object Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [Windows.Automation.ControlType]::Button)
$script:win = $null

# botões da reunião pelo id do Teams (navegador e app novo usam os mesmos) ou pelo nome
$map = [ordered]@{
    mute   = @{ ids = @('microphone-button', 'toggle-mute'); name = 'microfone|microphone|mudo|mute' }
    video  = @{ ids = @('video-button', 'toggle-video'); name = 'c[aâ]mera|camera' }
    share  = @{ ids = @('share-button', 'screenshare-button'); name = 'compartilh|share' }
    hangup = @{ ids = @('hangup-button', 'call-hangup'); name = '^(sair|leave|desligar|hang up)' }
    hand   = @{ ids = @('raisehands-button', 'raise-hand-button'); name = 'levantar|raise' }
}
function Get-Buttons($w) {
    $out = @()
    try { $btns = $w.FindAll($Scope::Descendants, $buttonCond) } catch { return $out }
    foreach ($b in $btns) {
        $id = $b.Current.AutomationId; $nm = $b.Current.Name
        foreach ($k in $map.Keys) {
            if ($map[$k].ids -contains $id) { $out += [pscustomobject]@{ Id = $k; Name = $nm; El = $b; Exact = 0 } }
            elseif (-not $id -and $nm -match $map[$k].name -and $nm -notmatch 'p.gina|page|acessando|accessing|usando|using') {
                $out += [pscustomobject]@{ Id = $k; Name = $nm; El = $b; Exact = 1 }
            }
        }
    }
    return @($out | Sort-Object Exact)
}
function Find-Window {
    # reaproveita a janela achada antes enquanto ela ainda existir e for do Teams
    if ($script:win) {
        try { if ($script:win.Current.Name -match 'Teams') { return $script:win } } catch { }
        $script:win = $null
    }
    $all = @($UIA::RootElement.FindAll($Scope::Children, [Windows.Automation.Condition]::TrueCondition) |
        Where-Object { $_.Current.Name -match 'Microsoft Teams|\| Teams' })
    # a que tem botão de sair é a reunião; senão qualquer janela do Teams
    foreach ($w in $all) { if (Get-Buttons $w | Where-Object { $_.Id -eq 'hangup' }) { $script:win = $w; return $w } }
    $script:win = $all | Select-Object -First 1
    return $script:win
}
function Get-State {
    $w = Find-Window
    if (-not $w) { return @{ ok = $true; found = $false; inCall = $false } }
    $b = Get-Buttons $w
    $mic = ($b | Where-Object Id -eq 'mute' | Select-Object -First 1).Name
    $cam = ($b | Where-Object Id -eq 'video' | Select-Object -First 1).Name
    # o nome do botão diz o que ele FAZ: "Desativar mudo" = está mudo; "Desativar câmera" = câmera ligada
    $muted = $null; if ($mic) { $muted = [bool]($mic -match '\bdesativar (o )?mudo|\bunmute|\b(re)?ativar (o )?(microfone|som)|\bligar (o )?microfone|turn on mic') }
    $video = $null; if ($cam) { $video = [bool]($cam -match 'desativar (a )?c[aâ]mera|desligar (a )?c[aâ]mera|turn camera off|turn off camera|stop video') }
    return @{ ok = $true; found = $true; inCall = [bool]($b | Where-Object Id -eq 'hangup'); muted = $muted; video = $video; title = $w.Current.Name }
}
# Chamada recebida: o Teams mostra uma janelinha com "Aceitar" e "Recusar"
$script:incomingWin = $null
function Get-Incoming {
    $cands = @($UIA::RootElement.FindAll($Scope::Children, [Windows.Automation.Condition]::TrueCondition) |
        Where-Object { $_.Current.Name -match 'Teams|chamada|call' })
    foreach ($w in $cands) {
        try { $btns = $w.FindAll($Scope::Descendants, $buttonCond) } catch { continue }
        $acc = $null; $dec = $null
        foreach ($b in $btns) {
            $n = $b.Current.Name
            if (-not $acc -and $n -match '^(aceitar|accept|atender|answer)') { $acc = $b }
            elseif (-not $dec -and $n -match '^(recusar|decline|rejeitar|ignorar|ignore)') { $dec = $b }
        }
        if ($acc) {
            $script:incomingWin = $w
            # quem liga: o maior texto da janela que não é botão
            $texts = @($w.FindAll($Scope::Descendants, (New-Object Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [Windows.Automation.ControlType]::Text))) |
                ForEach-Object { $_.Current.Name } | Where-Object { $_ -and $_.Length -lt 80 -and $_ -notmatch 'Teams|chamada|call|aceitar|recusar' })
            return @{ found = $true; accept = $acc; decline = $dec; caller = ($texts | Select-Object -First 1); video = [bool]($acc.Current.Name -match 'v[ií]deo|video') }
        }
    }
    return @{ found = $false }
}
function Press-Key($action) {
    $keys = @{ mute = '^+m'; video = '^+o'; share = '^+e'; leave = '^+h'; hand = '^+k' }
    $w = Find-Window
    if (-not $w) { return $false }
    $h = [IntPtr]$w.Current.NativeWindowHandle
    if ([JarvisWin]::IsIconic($h)) { [JarvisWin]::ShowWindow($h, 9) | Out-Null }
    [JarvisWin]::keybd_event(0x12, 0, 0, [IntPtr]::Zero); [JarvisWin]::keybd_event(0x12, 0, 2, [IntPtr]::Zero)
    [JarvisWin]::SetForegroundWindow($h) | Out-Null
    if ($keys.ContainsKey($action)) { Start-Sleep -Milliseconds 200; [System.Windows.Forms.SendKeys]::SendWait($keys[$action]) }
    return $true
}

$stdin = [Console]::In
while ($true) {
    $cmd = $stdin.ReadLine()
    if ($null -eq $cmd) { break }
    $cmd = $cmd.Trim()
    if (-not $cmd) { continue }
    $res = $null
    try {
        if ($cmd -eq 'state') {
            $res = Get-State
            if (-not $res.inCall) { $inc = Get-Incoming; if ($inc.found) { $res.incoming = $true; $res.caller = $inc.caller } }
        }
        elseif ($cmd -eq 'accept' -or $cmd -eq 'decline') {
            $inc = Get-Incoming
            $b = if ($cmd -eq 'accept') { $inc.accept } else { $inc.decline }
            $ok = $false
            if ($b) { try { $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); $ok = $true } catch { } }
            $res = @{ ok = $ok; via = 'button' }
            if (-not $ok) { $res.error = 'Não achei a chamada recebida do Teams' }
        }
        elseif ($cmd -eq 'focus') { $res = @{ ok = (Press-Key 'focus'); via = 'focus' } }
        else {
            $key = if ($cmd -eq 'leave') { 'hangup' } else { $cmd }
            $w = Find-Window
            $btn = $null; if ($w) { $btn = Get-Buttons $w | Where-Object Id -eq $key | Select-Object -First 1 }
            $via = 'none'
            if ($btn) {
                try { $btn.El.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); $via = 'button' } catch { }
            }
            if ($via -eq 'none' -and (Press-Key $cmd)) { $via = 'keys' }
            Start-Sleep -Milliseconds 250
            $res = Get-State
            $res.via = $via
            $res.ok = ($via -ne 'none')
            if (-not $res.ok) { $res.error = 'Não achei a reunião do Teams' }
        }
    } catch { $res = @{ ok = $false; error = $_.Exception.Message } }
    [Console]::Out.WriteLine(($res | ConvertTo-Json -Compress))
}
