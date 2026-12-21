// GlitterClean fastwalk: enumerador de archivos de alto rendimiento (FindFirstFileEx + LARGE_FETCH).
// Uso: fastwalk.exe <raiz> [archivo-de-exclusiones]
// Salida (UTF-8, una linea por evento):
//   D<TAB>nombre          entrar en carpeta
//   U                     salir de carpeta
//   F<TAB>size<TAB>mtimeMs<TAB>nombre
using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

static class FastWalk {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode, Pack = 4)]
  struct WIN32_FIND_DATA {
    public uint dwFileAttributes;
    public long ftCreationTime, ftLastAccessTime, ftLastWriteTime;
    public uint nFileSizeHigh, nFileSizeLow, dwReserved0, dwReserved1;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string cFileName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 14)] public string cAlternateFileName;
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr FindFirstFileExW(string lpFileName, int fInfoLevelId, out WIN32_FIND_DATA lpFindFileData, int fSearchOp, IntPtr lpSearchFilter, int dwAdditionalFlags);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
  static extern bool FindNextFileW(IntPtr hFindFile, out WIN32_FIND_DATA lpFindFileData);
  [DllImport("kernel32.dll")]
  static extern bool FindClose(IntPtr hFindFile);

  const uint ATTR_DIR = 0x10, ATTR_REPARSE = 0x400;
  static readonly IntPtr INVALID = new IntPtr(-1);
  static StreamWriter o;
  static HashSet<string> excl = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
  const long EPOCH = 116444736000000000L;

  static void Walk(string dir) {
    WIN32_FIND_DATA fd;
    string pattern = (dir.Length > 240 ? @"\\?\" : "") + (dir.EndsWith("\\") ? dir : dir + "\\") + "*";
    IntPtr h = FindFirstFileExW(pattern, 1 /*Basic*/, out fd, 0, IntPtr.Zero, 2 /*LARGE_FETCH*/);
    if (h == INVALID) return;
    var subdirs = new List<string>();
    try {
      do {
        string n = fd.cFileName;
        if (n == "." || n == "..") continue;
        if ((fd.dwFileAttributes & ATTR_REPARSE) != 0) continue;
        if ((fd.dwFileAttributes & ATTR_DIR) != 0) { subdirs.Add(n); continue; }
        long size = ((long)fd.nFileSizeHigh << 32) | fd.nFileSizeLow;
        long mt = (fd.ftLastWriteTime - EPOCH) / 10000;
        o.Write('F'); o.Write('\t'); o.Write(size); o.Write('\t'); o.Write(mt); o.Write('\t'); o.Write(n); o.Write('\n');
      } while (FindNextFileW(h, out fd));
    } finally { FindClose(h); }
    foreach (var s in subdirs) {
      string full = (dir.EndsWith("\\") ? dir : dir + "\\") + s;
      if (excl.Contains(full)) continue;
      o.Write("D\t"); o.Write(s); o.Write('\n');
      Walk(full);
      o.Write("U\n");
    }
  }

  static int Main(string[] args) {
    if (args.Length < 1) return 2;
    if (args.Length > 1 && File.Exists(args[1])) foreach (var l in File.ReadAllLines(args[1], Encoding.UTF8)) if (l.Trim().Length > 0) excl.Add(l.Trim().TrimEnd('\\'));
    o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false), 1 << 20);
    o.NewLine = "\n";
    try { Walk(args[0]); } catch (IOException) { }
    o.Flush();
    return 0;
  }
}

