// Replaces the first icon group in an exe with the icons from an .ico file.
using System; using System.IO; using System.Runtime.InteropServices; using System.Collections.Generic;
static class SetIcon {
  [DllImport("kernel32", SetLastError=true, CharSet=CharSet.Unicode)] static extern IntPtr BeginUpdateResource(string f, bool del);
  [DllImport("kernel32", SetLastError=true)] static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, uint size);
  [DllImport("kernel32", SetLastError=true)] static extern bool EndUpdateResource(IntPtr h, bool discard);
  [DllImport("kernel32", SetLastError=true, CharSet=CharSet.Unicode)] static extern IntPtr LoadLibraryEx(string f, IntPtr r, uint fl);
  [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr h);
  delegate bool EnumNames(IntPtr m, IntPtr t, IntPtr n, IntPtr p);
  [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern bool EnumResourceNames(IntPtr m, IntPtr t, EnumNames cb, IntPtr p);
  static int Main(string[] a) {
    string exe = a[0]; byte[] ico = File.ReadAllBytes(a[1]);
    IntPtr mod = LoadLibraryEx(exe, IntPtr.Zero, 2); IntPtr group = IntPtr.Zero; string gname = null;
    EnumResourceNames(mod, (IntPtr)14, (m,t,n,p) => { if (((long)n >> 16) == 0) group = n; else gname = Marshal.PtrToStringUni(n); return false; }, IntPtr.Zero);
    FreeLibrary(mod);
    int count = BitConverter.ToUInt16(ico, 4);
    IntPtr h = BeginUpdateResource(exe, false); if (h == IntPtr.Zero) { Console.WriteLine("open failed " + Marshal.GetLastWin32Error()); return 1; }
    var grp = new MemoryStream(); var w = new BinaryWriter(grp); w.Write((ushort)0); w.Write((ushort)1); w.Write((ushort)count);
    for (int i = 0; i < count; i++) {
      int e = 6 + 16 * i; int size = BitConverter.ToInt32(ico, e + 8); int off = BitConverter.ToInt32(ico, e + 12);
      byte[] img = new byte[size]; Array.Copy(ico, off, img, 0, size);
      ushort id = (ushort)(9000 + i);
      UpdateResource(h, (IntPtr)3, (IntPtr)id, 0, img, (uint)size);
      w.Write(ico, e, 12); w.Write(id);
    }
    byte[] g = grp.ToArray();
    IntPtr nameP = gname != null ? Marshal.StringToHGlobalUni(gname) : group;
    bool ok = UpdateResource(h, (IntPtr)14, nameP, 0, g, (uint)g.Length) | UpdateResource(h, (IntPtr)14, nameP, 1033, g, (uint)g.Length);
    Console.WriteLine((EndUpdateResource(h, false) && ok) ? "icon replaced (" + (gname ?? group.ToString()) + ")" : "failed " + Marshal.GetLastWin32Error());
    return 0;
  }
}
