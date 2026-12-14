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
    if ($key -ne $lastKey) {
        $o.art = Get-Art $p
        $o.appPath = Get-AppPath $o.app
        $o.trackChanged = $true
        $lastKey = $key
    }
    [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
}
