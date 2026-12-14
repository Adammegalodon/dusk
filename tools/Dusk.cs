// Dusk launcher: opens the browser, then checks for an update. (Tor is started by the browser on the first .onion visit.)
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
        // Old name: shortcuts, the Edge redirect and older updaters still start LiteFox.exe; hand over to Dusk.exe
        if (!self.Equals(duskExe, StringComparison.OrdinalIgnoreCase) && File.Exists(duskExe)) {
            Process.Start(new ProcessStartInfo(duskExe, string.Join(" ", args.Select(a => "\"" + a.Replace("\"", "") + "\""))) { UseShellExecute = false });
            return;
        }
        foreach (var f in new[] { "Dusk.exe.old", "LiteFox.exe.old" }) try { File.Delete(Path.Combine(root, f)); } catch { }
        try { if (File.Exists(oldExe)) File.SetAttributes(oldExe, File.GetAttributes(oldExe) | FileAttributes.Hidden); } catch { }
        RenameShortcuts();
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
        if (args.Length == 1 && args[0] == "--update") { CheckForUpdate(false); return; }  // "Update now" bar in the browser
        string profile = Path.Combine(root, "profile");
        if (args.Length >= 1 && args[0] == "--guest") {
            // Guest: a fresh private window every time; nothing is kept.
            profile = Path.Combine(root, "guest-profile");
            if (Process.GetProcessesByName("dusk").Length == 0 || !Directory.Exists(profile)) {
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
        if (args.Length == 0 && profile == Path.Combine(root, "profile")) CheckForUpdate(true);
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

    // Desktop / Start menu / taskbar shortcuts to the old LiteFox.exe now open Dusk.exe and are called Dusk
    static void RenameShortcuts() {
        try {
            var sh = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            string app = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            var dirs = new[] { Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Path.Combine(app, @"Microsoft\Windows\Start Menu\Programs"),
                Path.Combine(app, @"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar") };
            foreach (var d in dirs.Where(Directory.Exists))
                foreach (var f in Directory.GetFiles(d, "*.lnk")) {
                    dynamic l = sh.GetType().InvokeMember("CreateShortcut", System.Reflection.BindingFlags.InvokeMethod, null, sh, new object[] { f });
                    string t = l.TargetPath;
                    if (!t.Equals(oldExe, StringComparison.OrdinalIgnoreCase)) continue;
                    l.TargetPath = duskExe; l.WorkingDirectory = root; l.IconLocation = Path.Combine(root, "Dusk.ico") + ",0"; l.Save();
                    bool pinned = d.EndsWith("TaskBar");  // renaming a pinned shortcut would unpin it
                    string nf = Path.Combine(d, "Dusk.lnk");
                    if (!pinned && !File.Exists(nf)) File.Move(f, nf);
                }
        } catch { }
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

    static void CheckForUpdate(bool ask) {
        string urlFile = Path.Combine(root, "update-url.txt");
        if (!File.Exists(urlFile)) return;
        string manifestUrl = File.ReadAllText(urlFile).Trim();
        if (!manifestUrl.StartsWith("https://")) return;
        try {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            var wc = new WebClient();
            wc.Headers.Add("User-Agent", "Dusk-Updater");
            string json = wc.DownloadString(manifestUrl + "?t=" + DateTime.UtcNow.Ticks);  // skip caches
            string build = Field(json, "build"), zipUrl = Field(json, "url"), sha = Field(json, "sha256");
            string buildFile = Path.Combine(root, "build.txt");
            string current = File.Exists(buildFile) ? File.ReadAllText(buildFile).Trim() : "";
            if (build == null || zipUrl == null || sha == null || !zipUrl.StartsWith("https://")) return;
            if (build == current) return;
            if (ask && MessageBox.Show("A Dusk update is available.\n\nUpdate now? Dusk will close and reopen.",
                    "Dusk update", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;

            string zip = Path.Combine(Path.GetTempPath(), "Dusk-update.zip");
            wc.DownloadFile(zipUrl, zip);
            string got;
            using (var s = File.OpenRead(zip)) got = BitConverter.ToString(SHA256.Create().ComputeHash(s)).Replace("-", "");
            if (!got.Equals(sha, StringComparison.OrdinalIgnoreCase)) {
                MessageBox.Show("The update download was damaged, so nothing was changed. Try again later.", "Dusk update");
                return;
            }
            CloseBrowser();
            Install(zip);
            File.Delete(zip);
            File.WriteAllText(Path.Combine(root, "build.txt"), build);
            MessageBox.Show("Dusk was updated.", "Dusk update");
            Process.Start(duskExe);
        } catch (Exception e) {
            // No internet or no update server: just keep using the current version.
            Debug.WriteLine(e);
        }
    }

    static void CloseBrowser() {
        foreach (var p in Process.GetProcessesByName("dusk")) { try { p.CloseMainWindow(); } catch { } }
        for (int i = 0; i < 30 && Process.GetProcessesByName("dusk").Length > 0; i++) System.Threading.Thread.Sleep(500);
        foreach (var p in Process.GetProcessesByName("dusk")) { try { p.Kill(); } catch { } }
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

