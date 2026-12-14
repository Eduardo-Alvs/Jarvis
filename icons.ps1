# Extrai ícones em alta resolução (com transparência) pelo próprio shell do
# Windows — o mesmo ícone que o Explorer mostra para exe, atalho, pasta ou arquivo.
#   icons.ps1 <tamanho> <arquivo-com-um-caminho-por-linha>
# Saída: JSON { caminho: "data:image/png;base64,..." }
param([int]$Size = 64, [string]$ListFile)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
public static class JarvisIcons {
    [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx, cy; }
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm); }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern int SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    public static string Get(string path, int size) {
        Guid iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
        IShellItemImageFactory f;
        if (SHCreateItemFromParsingName(path, IntPtr.Zero, ref iid, out f) != 0 || f == null) return null;
        IntPtr hbm;
        // 0x4 = só ícone (sem miniatura de conteúdo), 0x1 = aceita maior
        if (f.GetImage(new SIZE { cx = size, cy = size }, 0x4 | 0x1, out hbm) != 0) return null;
        try {
            using (Bitmap raw = Image.FromHbitmap(hbm)) {
                Rectangle r = new Rectangle(0, 0, raw.Width, raw.Height);
                BitmapData d = raw.LockBits(r, ImageLockMode.ReadOnly, raw.PixelFormat);
                // FromHbitmap descarta o alfa; os bits originais têm transparência
                using (Bitmap alpha = new Bitmap(d.Width, d.Height, d.Stride, PixelFormat.Format32bppArgb, d.Scan0))
                using (Bitmap copy = new Bitmap(alpha))
                using (MemoryStream ms = new MemoryStream()) {
                    raw.UnlockBits(d);
                    copy.Save(ms, ImageFormat.Png);
                    return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
                }
            }
        } finally { DeleteObject(hbm); }
    }
}
'@
$out = [ordered]@{}
foreach ($p in (Get-Content -LiteralPath $ListFile -Encoding UTF8)) {
    if (-not $p) { continue }
    $out[$p] = [JarvisIcons]::Get($p, $Size)
}
[Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
