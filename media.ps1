# Lê o que está tocando no Windows (Spotify, YouTube no navegador etc.) via
# System Media Transport Controls e aceita comandos pela entrada padrão.
# Saída: uma linha JSON por segundo.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
    $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
    if ($task.Wait(3000)) { return $task.Result }
    return $null
}

$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$MgrT   = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$PropsT = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$StreamT = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]

$mgr = Await ($MgrT::RequestAsync()) $MgrT
if (-not $mgr) { [Console]::Out.WriteLine('{"error":"smtc-unavailable"}'); exit 1 }

function Get-Art($props) {
    try {
        if (-not $props.Thumbnail) { return $null }
        $st = Await ($props.Thumbnail.OpenReadAsync()) $StreamT
        $ns = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st)
        $ms = New-Object System.IO.MemoryStream
        $ns.CopyTo($ms); $ns.Dispose()
        return [Convert]::ToBase64String($ms.ToArray())
    } catch { return $null }
}

# Descobre o executável de quem está tocando (para mostrar o ícone do app)
$paths = @{}
function Get-AppPath([string]$id) {
    if ($paths.ContainsKey($id)) { return $paths[$id] }
    $guess = ($id -split '!')[-1] -replace '\.exe$', ''
    $map = @{ 'Chrome' = 'chrome'; 'MSEdge' = 'msedge'; 'App' = '' }
    if ($map.ContainsKey($guess)) { $guess = $map[$guess] }
    $p = $null
    if ($guess) { $p = (Get-Process -Name $guess -ErrorAction SilentlyContinue | Where-Object { $_.Path } | Select-Object -First 1).Path }
    if (-not $p -and $id -match '!') {
        $pkg = Get-AppxPackage | Where-Object { $_.PackageFamilyName -eq ($id -split '!')[0] } | Select-Object -First 1
        if ($pkg) { $p = 'shell:AppsFolder\' + $id }
    }
    $paths[$id] = $p
    return $p
}
$wsh = New-Object -ComObject WScript.Shell

# O Windows so informa o navegador. O nome da aba que toca diz o site (YouTube, Spotify...).
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$UIA = [Windows.Automation.AutomationElement]
$tabCond = New-Object Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [Windows.Automation.ControlType]::TabItem)
$stripCond = New-Object Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [Windows.Automation.ControlType]::Tab)
$rootCond = New-Object Windows.Automation.PropertyCondition($UIA::ClassNameProperty, 'BrowserRootView')
$browsers = 'msedge', 'chrome', 'brave', 'opera', 'vivaldi', 'firefox'
function Get-PlayingTab([string]$title) {
    if (-not $title) { return $null }
    $pids = @(Get-Process -Name $browsers -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.Id })
    $t = $title.Trim().ToLower(); $audio = $null
    foreach ($w in $UIA::RootElement.FindAll([Windows.Automation.TreeScope]::Children, [Windows.Automation.Condition]::TrueCondition)) {
        if ($pids -notcontains $w.Current.ProcessId) { continue }
        # nome da janela e da aba ativa; depois a lista de abas (quando o navegador mostra)
        $names = @([string]$w.Current.Name)
        $root = $w.FindFirst([Windows.Automation.TreeScope]::Descendants, $rootCond); if ($root) { $names += [string]$root.Current.Name }
        $strip = $w.FindFirst([Windows.Automation.TreeScope]::Descendants, $stripCond)
        if ($strip) { foreach ($i in $strip.FindAll([Windows.Automation.TreeScope]::Descendants, $tabCond)) { $names += [string]$i.Current.Name } }
        foreach ($n in $names) {
            if ($n.ToLower().Contains($t)) { return $n }
            if (-not $audio -and $n -match '.udio em reprodu|reproduzindo .udio|tocando .udio|audio playing|playing audio') { $audio = $n }
        }
    }
    return $audio
}
$tabTries = 0

$reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $reader.ReadLineAsync()
$lastKey = ''

while ($true) {
    if ($pending.Wait(900)) {
        $cmd = $pending.Result
        if ($null -eq $cmd) { exit 0 }
        $s = $mgr.GetCurrentSession()
        if ($s) {
            switch ($cmd.Trim()) {
                'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
                'play'   { $null = Await ($s.TryPlayAsync()) ([bool]) }
                'pause'  { $null = Await ($s.TryPauseAsync()) ([bool]) }
                'next'   { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
                'prev'   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
            }
        }
        switch ($cmd.Trim()) {
            'volup'   { $wsh.SendKeys([string][char]175); $wsh.SendKeys([string][char]175) }
            'voldown' { $wsh.SendKeys([string][char]174); $wsh.SendKeys([string][char]174) }
            'mute'    { $wsh.SendKeys([string][char]173) }
        }
        $pending = $reader.ReadLineAsync()
        Start-Sleep -Milliseconds 250
    }

    $s = $mgr.GetCurrentSession()
    if (-not $s) {
        [Console]::Out.WriteLine('{"none":true}'); $lastKey = ''; continue
    }
    $p = Await ($s.TryGetMediaPropertiesAsync()) $PropsT
    $info = $s.GetPlaybackInfo()
    $tl = $s.GetTimelineProperties()
    $status = [string]$info.PlaybackStatus
    $pos = $tl.Position.TotalSeconds
    if ($status -eq 'Playing' -and $tl.LastUpdatedTime.Year -gt 2000) {
        $pos += ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds
    }
    $o = [ordered]@{
        title  = [string]$p.Title
        artist = [string]$p.Artist
        album  = [string]$p.AlbumTitle
        app    = [string]$s.SourceAppUserModelId
        status = $status
        pos    = [math]::Round($pos, 1)
        dur    = [math]::Round($tl.EndTime.TotalSeconds, 1)
    }
    $key = "$($o.title)|$($o.artist)|$($o.app)"
    $isWeb = $o.app -match 'edge|chrome|brave|opera|vivaldi|firefox|^[0-9A-F]{16}$'
    if ($key -ne $lastKey) {
        $tabTries = 0; $tab = $null
        $o.art = Get-Art $p
        $o.appPath = Get-AppPath $o.app
        $o.trackChanged = $true
        $lastKey = $key
    }
    # o titulo da aba pode mudar um pouco depois da musica: tenta algumas vezes
    if ($isWeb -and -not $tab -and $tabTries -lt 8) { $tabTries++; if ($tabTries -le 3 -or $tabTries % 2 -eq 0) { $tab = Get-PlayingTab $o.title } }
    if ($isWeb) { $o.web = $true; if ($tab) { $o.tab = $tab } }
    [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
}
