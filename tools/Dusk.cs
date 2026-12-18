// Dusk launcher: installs a downloaded update, then opens the browser. (Tor is started by the browser on the first .onion visit.)
// Update check: update-url.txt holds a manifest URL; manifest = {"build":"20261212230000","url":"...zip","sha256":"..."}.
// A different build than build.txt means an update (no version numbers).
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Windows.Forms;

static class Dusk {
    static string root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
    static string self = Application.ExecutablePath;
    static string duskExe = Path.Combine(root, "Dusk.exe"), oldExe = Path.Combine(root, "LiteFox.exe");

    [STAThread]
    static void Main(string[] args) {
        // the website installer is this same program under the name DuskSetup.exe
        if (Path.GetFileName(self).StartsWith("DuskSetup", StringComparison.OrdinalIgnoreCase)) { Setup(args.Length > 0 ? args[0] : null); return; }
        // Old name: shortcuts, the Edge redirect and older updaters still start LiteFox.exe; hand over to Dusk.exe
        if (!self.Equals(duskExe, StringComparison.OrdinalIgnoreCase) && File.Exists(duskExe)) {
            Process.Start(new ProcessStartInfo(duskExe, string.Join(" ", args.Select(a => "\"" + a.Replace("\"", "") + "\""))) { UseShellExecute = false });
            return;
        }
        foreach (var f in new[] { "Dusk.exe.old", "LiteFox.exe.old" }) try { File.Delete(Path.Combine(root, f)); } catch { }
        // engine files had older names (librewolf.*, litewolf.*) before the Dusk rename; drop the old copies
        string[] oldFiles = { "librewolf.exe", "librewolf.cfg", "librewolf.exe.bak", "litewolf.exe", "litewolf.cfg" };
        if (File.Exists(Path.Combine(root, "engine", "dusk.exe")) && oldFiles.Any(f => File.Exists(Path.Combine(root, "engine", f)))) {
            foreach (var f in oldFiles)
                try { File.Delete(Path.Combine(root, "engine", f)); } catch { }
            // cached UI strings would keep the old name
            try { Directory.Delete(Path.Combine(root, "profile", "startupCache"), true); } catch { }
        }
        // Started in place of msedge.exe (Windows "Image File Execution Options" redirect): open its link here, or nothing
        if (args.Length >= 1 && args[0].EndsWith("msedge.exe", StringComparison.OrdinalIgnoreCase)) {
            string url = args.Skip(1).Select(EdgeLink).FirstOrDefault(x => Regex.IsMatch(x, "^https?://", RegexOptions.IgnoreCase));
            if (url == null) return;  // e.g. Edge's background start at logon
            args = new[] { url };
        }
        args = args.Select(EdgeLink).ToArray();
        // updates work like Brave: downloaded quietly while you browse, installed on the next start or on "Relaunch"
        if (args.Length == 1 && args[0] == "--update-download") { Download(); return; }
        if (args.Length == 1 && args[0] == "--update") { // "Relaunch to update" in the browser
            Download();
            if (!File.Exists(PendingZip)) return;
            CloseBrowser();
            ApplyPending();
            Process.Start(duskExe);
            return;
        }
        ApplyPending();
        string profile = Path.Combine(root, "profile");
        if (args.Length >= 1 && args[0] == "--guest") {
            // Guest: a fresh private window every time; nothing is kept.
            profile = Path.Combine(root, "guest-profile");
            if (Running().Length == 0 || !Directory.Exists(profile)) {
                try { if (Directory.Exists(profile)) Directory.Delete(profile, true); } catch { }
            }
            SyncSettings(Path.Combine(root, "profile"), profile,
                "user_pref(\"browser.privatebrowsing.autostart\", true);\nuser_pref(\"browser.startup.page\", 0);\n");
            args = args.Skip(1).ToArray();
        } else if (args.Length >= 2 && args[0] == "--profile") {
            // Account profile: profiles\<name>. Everything is wiped when it closes,
            // so Google asks for that account's password every time it is opened.
            if (!Regex.IsMatch(args[1], "^[A-Za-z0-9 _@+.-]{1,60}$") || args[1].Contains("..") || Regex.IsMatch(args[1], "^[ .]|[ .]$")) return;
            profile = Path.Combine(root, "profiles", args[1]);
            SyncSettings(Path.Combine(root, "profile"), profile,
                "user_pref(\"privacy.clearOnShutdown_v2.cookiesAndStorage\", true);\nuser_pref(\"privacy.clearOnShutdown.cookies\", true);\nuser_pref(\"privacy.clearOnShutdown.sessions\", true);\nuser_pref(\"browser.startup.page\", 0);\n");
            args = args.Skip(2).ToArray();
        }
        if (RegisterBrowser())  // first time: let the user pick Dusk as default browser
            try { Process.Start("ms-settings:defaultapps?registeredAppUser=LiteFox"); } catch { }
        StartBrowser(profile, args);
    }

    // Registers Dusk with Windows (current user, no admin) so it shows up under Default apps.
    // Re-written every start so moving the folder keeps working. Returns true the first time.
    // Windows Search/widgets open links as microsoft-edge:<url> or microsoft-edge:?url=<encoded>; take the web address out
    static string EdgeLink(string a) {
        if (!a.StartsWith("microsoft-edge:", StringComparison.OrdinalIgnoreCase)) return a;
        string s = a.Substring(15);
        var m = Regex.Match(s, "[?&]url=([^&]+)");
        if (m.Success) s = Uri.UnescapeDataString(m.Groups[1].Value);
        return Regex.IsMatch(s, "^https?://", RegexOptions.IgnoreCase) ? s : "about:blank";
    }

    static bool RegisterBrowser() {
        try {
            string exe = duskExe, ico = Path.Combine(root, "Dusk.ico");
            // registry key names stay "LiteFox"/"LiteFoxHTML": Windows' saved default-browser choice points at them
            string open = "\"" + exe + "\" \"%1\"";
            var hk = Microsoft.Win32.Registry.CurrentUser;
            bool first = hk.OpenSubKey(@"Software\Clients\StartMenuInternet\LiteFox") == null;
            using (var k = hk.CreateSubKey(@"Software\Classes\LiteFoxHTML")) {
                k.SetValue("", "Dusk Document");
                k.CreateSubKey("DefaultIcon").SetValue("", ico);
                k.CreateSubKey(@"shell\open\command").SetValue("", open);
            }
            using (var k = hk.CreateSubKey(@"Software\Clients\StartMenuInternet\LiteFox")) {
                k.SetValue("", "Dusk");
                k.CreateSubKey("DefaultIcon").SetValue("", ico);
                k.CreateSubKey(@"shell\open\command").SetValue("", "\"" + exe + "\"");
                var c = k.CreateSubKey("Capabilities");
                c.SetValue("ApplicationName", "Dusk");
                c.SetValue("ApplicationDescription", "Dusk web browser");
                c.SetValue("ApplicationIcon", ico);
                var u = c.CreateSubKey("URLAssociations"); u.SetValue("http", "LiteFoxHTML"); u.SetValue("https", "LiteFoxHTML"); u.SetValue("microsoft-edge", "LiteFoxHTML");
                var f = c.CreateSubKey("FileAssociations");
                foreach (var ext in new[] { ".htm", ".html", ".xhtml", ".svg", ".pdf" }) f.SetValue(ext, "LiteFoxHTML");
                c.CreateSubKey("StartMenu").SetValue("StartMenuInternet", "LiteFox");
            }
            hk.CreateSubKey(@"Software\RegisteredApplications").SetValue("LiteFox", @"Software\Clients\StartMenuInternet\LiteFox\Capabilities");
            return first;
        } catch { return false; }
    }

    static void SyncSettings(string from, string to, string extraPrefs) {
        Directory.CreateDirectory(Path.Combine(to, "chrome"));
        foreach (var f in new[] { "user.js", "onion.pac" })
            if (File.Exists(Path.Combine(from, f))) File.Copy(Path.Combine(from, f), Path.Combine(to, f), true);
        File.AppendAllText(Path.Combine(to, "user.js"), "\n// Profile type overrides (added by Dusk.exe)\n" + extraPrefs);
        foreach (var f in Directory.GetFiles(Path.Combine(from, "chrome")))
            File.Copy(f, Path.Combine(to, "chrome", Path.GetFileName(f)), true);
    }

    static void StartBrowser(string profile, string[] args) {
        string links = string.Join(" ", args.Select(a => "\"" + a.Replace("\"", "") + "\""));
        Process.Start(new ProcessStartInfo(Path.Combine(root, "engine", "dusk.exe"),
            "-profile \"" + profile + "\" " + links) {
            WorkingDirectory = Path.Combine(root, "engine"), UseShellExecute = false });
    }

    static string Field(string json, string name) {
        var m = Regex.Match(json, "\"" + name + "\"\\s*:\\s*\"([^\"]*)\"");
        return m.Success ? m.Groups[1].Value : null;
    }

    // Installs the newest Dusk for this user (no admin). A folder argument installs there without shortcuts, for testing.
    static void Setup(string folder) {
        root = folder ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Dusk");
        duskExe = Path.Combine(root, "Dusk.exe");
        Directory.CreateDirectory(root);
        File.WriteAllText(Path.Combine(root, "update-url.txt"), "https://github.com/Adammegalodon/dusk/releases/download/latest/manifest.json");

        var form = new Form { Text = "Dusk Setup", Width = 360, Height = 130, FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false, StartPosition = FormStartPosition.CenterScreen };
        form.Controls.Add(new Label { Text = "Downloading and installing Dusk...", Left = 20, Top = 15, Width = 310 });
        form.Controls.Add(new ProgressBar { Style = ProgressBarStyle.Marquee, Left = 20, Top = 45, Width = 305 });
        var work = new System.Threading.Thread(() => { Download(); ApplyPending(); }) { IsBackground = true };
        form.Shown += (s, e) => work.Start();
        var timer = new Timer { Interval = 300 };
        timer.Tick += (s, e) => { if (work.ThreadState == System.Threading.ThreadState.Stopped) form.Close(); };
        timer.Start();
        Application.Run(form);
        if (work.IsAlive) return; // closed by the user: the download stops with the program

        if (!File.Exists(duskExe) || !File.Exists(Path.Combine(root, "engine", "dusk.exe"))) {
            MessageBox.Show("Dusk could not be downloaded. Check your internet connection and run setup again.", "Dusk Setup");
            return;
        }
        if (folder != null) return;
        var type = Type.GetTypeFromProgID("WScript.Shell");
        dynamic shell = Activator.CreateInstance(type);
        foreach (var where in new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.DesktopDirectory }) {
            var link = shell.CreateShortcut(Path.Combine(Environment.GetFolderPath(where), "Dusk.lnk"));
            link.TargetPath = duskExe;
            link.WorkingDirectory = root;
            link.Save();
        }
        Process.Start(duskExe);
    }

    static string PendingZip { get { return Path.Combine(root, "update", "pending.zip"); } }
    static string PendingInfo { get { return Path.Combine(root, "update", "pending.txt"); } } // build, then sha256

    static string Hash(string file) {
        using (var s = File.OpenRead(file)) return BitConverter.ToString(SHA256.Create().ComputeHash(s)).Replace("-", "");
    }

    static void Download() {
        try {
            string urlFile = Path.Combine(root, "update-url.txt");
            if (!File.Exists(urlFile)) return;
            string manifestUrl = File.ReadAllText(urlFile).Trim();
            if (!manifestUrl.StartsWith("https://")) return;
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            var wc = new WebClient();
            wc.Headers.Add("User-Agent", "Dusk-Updater");
            string json = wc.DownloadString(manifestUrl + "?t=" + DateTime.UtcNow.Ticks);  // skip caches
            string build = Field(json, "build"), zipUrl = Field(json, "url"), sha = Field(json, "sha256");
            string buildFile = Path.Combine(root, "build.txt");
            string current = File.Exists(buildFile) ? File.ReadAllText(buildFile).Trim() : "";
            if (build == null || zipUrl == null || sha == null || !zipUrl.StartsWith("https://") || build == current) return;
            if (File.Exists(PendingZip) && File.Exists(PendingInfo) && File.ReadAllLines(PendingInfo)[0] == build) return;
            Directory.CreateDirectory(Path.Combine(root, "update"));
            string part = PendingZip + ".part"; // a second downloader fails here, which is fine
            wc.DownloadFile(zipUrl, part);
            if (!Hash(part).Equals(sha, StringComparison.OrdinalIgnoreCase)) { File.Delete(part); return; }
            File.Delete(PendingZip);
            File.Move(part, PendingZip);
            File.WriteAllLines(PendingInfo, new[] { build, sha });
        } catch (Exception e) {
            Debug.WriteLine(e); // no internet or no update server: try again later
        }
    }

    // one installer at a time: a second double-click waits instead of starting a half-written engine
    static void ApplyPending() {
        using (var m = new System.Threading.Mutex(false, "Dusk-update-" + root.ToLowerInvariant().Replace('\\', '/'))) {
            try { m.WaitOne(); } catch (System.Threading.AbandonedMutexException) { }
            try { Apply(); } finally { m.ReleaseMutex(); }
        }
    }

    static void Apply() {
        try {
            if (!File.Exists(PendingZip) || !File.Exists(PendingInfo) || Running().Length > 0) return;
            var info = File.ReadAllLines(PendingInfo);
            if (!Hash(PendingZip).Equals(info[1], StringComparison.OrdinalIgnoreCase)) { File.Delete(PendingZip); return; }
            Install(PendingZip);
            File.WriteAllText(Path.Combine(root, "build.txt"), info[0]);
            File.Delete(PendingZip);
            File.Delete(PendingInfo);
        } catch (Exception e) {
            Debug.WriteLine(e); // the download is kept, the next start tries again
        }
    }

    // only this folder's browser: the launcher is also called Dusk, and other copies are not ours to close
    static Process[] Running() {
        string exe = Path.Combine(root, "engine", "dusk.exe");
        return Process.GetProcessesByName("dusk").Where(p => {
            try { return p.MainModule.FileName.Equals(exe, StringComparison.OrdinalIgnoreCase); } catch { return false; }
        }).ToArray();
    }

    static void CloseBrowser() {
        foreach (var p in Running()) { try { p.CloseMainWindow(); } catch { } }
        for (int i = 0; i < 30 && Running().Length > 0; i++) System.Threading.Thread.Sleep(500);
        foreach (var p in Running()) { try { p.Kill(); } catch { } }
        foreach (var p in Process.GetProcessesByName("tor")) { try { if (p.MainModule.FileName.StartsWith(root, StringComparison.OrdinalIgnoreCase)) p.Kill(); } catch { } }
        System.Threading.Thread.Sleep(1000);
    }

    // The user's own data (logins, cookies, tabs, extensions) is never touched:
    // from profile/ only the Dusk settings files are replaced.
    static bool Allowed(string rel) {
        rel = rel.Replace('\\', '/');
        if (rel.Contains("..") || rel.StartsWith("/")) return false;
        if (rel.StartsWith("profile/")) return rel == "profile/user.js" || rel == "profile/onion.pac" || rel.StartsWith("profile/chrome/");
        if (rel.StartsWith("tor/state/") || rel.StartsWith("profiles/") || rel.StartsWith("guest-profile/")) return false;
        return true;
    }

    static void Install(string zip) {
        using (var z = ZipFile.OpenRead(zip)) {
            foreach (var e in z.Entries) {
                if (string.IsNullOrEmpty(e.Name) || !Allowed(e.FullName)) continue;
                string dest = Path.GetFullPath(Path.Combine(root, e.FullName));
                if (!dest.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase)) continue;
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                if (dest.Equals(self, StringComparison.OrdinalIgnoreCase) && File.Exists(self)) { // a running exe can be renamed, not overwritten
                    try { File.Delete(self + ".old"); } catch { }
                    File.Move(self, self + ".old");
                }
                e.ExtractToFile(dest, true);
            }
        }
    }
}

