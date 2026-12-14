# Escuta as notificações do Windows (inclusive as do celular espelhadas pelo
# "Vincular ao Celular", WhatsApp Desktop, navegadores...) e devolve uma linha
# JSON por notificação nova, com o logo oficial do app na primeira vez.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
    $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
    if ($task.Wait(4000)) { return $task.Result }
    return $null
}
$null = [Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$ListT = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
$StreamT = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]

$listener = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
if ([string]$listener.GetAccessStatus() -ne 'Allowed') {
    $st = Await ($listener.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])
    if ([string]$st -ne 'Allowed') { [Console]::Out.WriteLine('{"error":"denied"}'); exit 1 }
}

function Get-Logo($info) {
    try {
        $ref = $info.DisplayInfo.GetLogo((New-Object Windows.Foundation.Size 64, 64))
        $st = Await ($ref.OpenReadAsync()) $StreamT
        $ns = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st)
        $ms = New-Object System.IO.MemoryStream
        $ns.CopyTo($ms); $ns.Dispose()
        return 'data:image/png;base64,' + [Convert]::ToBase64String($ms.ToArray())
    } catch { return $null }
}

$seen = @{}
$logos = @{}
$first = $true
while ($true) {
    $list = Await ($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) $ListT
    foreach ($n in $list) {
        if ($seen.ContainsKey($n.Id)) { continue }
        $seen[$n.Id] = $true
        if ($first) { continue }          # ignora o que já estava na central ao abrir
        try {
            $info = $n.AppInfo
            $app = [string]$info.DisplayInfo.DisplayName
            $aumid = [string]$info.AppUserModelId
            $b = $n.Notification.Visual.GetBinding([Windows.UI.Notifications.KnownNotificationBindings]::ToastGeneric)
            $texts = @($b.GetTextElements() | ForEach-Object { $_.Text })
            $o = [ordered]@{
                app = $app; aumid = $aumid
                title = if ($texts.Count) { $texts[0] } else { $app }
                body = if ($texts.Count -gt 1) { ($texts[1..($texts.Count - 1)] -join "`n") } else { '' }
            }
            if (-not $logos.ContainsKey($aumid)) { $logos[$aumid] = $true; $o.logo = Get-Logo $info }
            [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
        } catch { }
    }
    $first = $false
    Start-Sleep -Milliseconds 1500
}
