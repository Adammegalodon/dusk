const P = Services.prefs;
const get = (r) => r.k === "bool" ? P.getBoolPref(r.p, r.d) : r.k === "int" ? P.getIntPref(r.p, r.d) : P.getStringPref(r.p, r.d);
const set = (r, v) => {
  const val = r.k === "bool" ? !!v : r.k === "int" ? +v : String(v);
  P[r.k === "bool" ? "setBoolPref" : r.k === "int" ? "setIntPref" : "setStringPref"](r.p, val);
  const saved = JSON.parse(P.getStringPref("dusk.saved", "{}")); saved[r.p] = val; // user.js would undo it at the next start
  P.setStringPref("dusk.saved", JSON.stringify(saved));
};
const TR = "browser.translations.mostRecentTargetLanguages";
const LANGS = [["English","en"],["Hungarian","hu"],["German","de"],["French","fr"],["Spanish","es"],["Italian","it"],["Portuguese","pt"],["Dutch","nl"],["Polish","pl"],["Romanian","ro"],["Czech","cs"],["Slovak","sk"],["Croatian","hr"],["Serbian","sr"],["Turkish","tr"],["Russian","ru"],["Ukrainian","uk"],["Swedish","sv"],["Danish","da"],["Norwegian","nb"],["Finnish","fi"],["Greek","el"],["Arabic","ar"],["Hebrew","he"],["Hindi","hi"],["Japanese","ja"],["Korean","ko"],["Chinese","zh"]];
// k = pref kind, on/off = values for a switch, opts = [label, value] list for a menu, restart = needs a restart
const chromeWin = window.browsingContext.topChromeWindow;
const open = (url) => chromeWin.openTrustedLinkIn(url, "tab");
const PERM = [["Ask every time", 0], ["Block", 2]];
const pickFolder = () => {
  const fp = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
  fp.init(window.browsingContext, "Download folder", Ci.nsIFilePicker.modeGetFolder);
  fp.open(res => { if (res !== Ci.nsIFilePicker.returnOK) return; P.setStringPref("browser.download.dir", fp.file.path); P.setIntPref("browser.download.folderList", 2); note("Downloads go to " + fp.file.path); });
};
const SECTIONS = [
  ["Appearance", [
    { l: "Text size on pages", p: "font.size.variable.x-western", k: "int", d: 16, opts: [["Small", 13], ["Normal", 16], ["Large", 19], ["Very large", 22]] },
    { l: "Smallest allowed text", p: "font.minimum-size.x-western", k: "int", d: 0, opts: [["Any", 0], ["10 px", 10], ["12 px", 12], ["14 px", 14], ["16 px", 16]] },
    { l: "Colour scheme", p: "layout.css.prefers-color-scheme.content-override", k: "int", d: 2, opts: [["Follow Windows", 2], ["Dark", 0], ["Light", 1]] },
    { l: "Tabs on the side", s: "Off = tabs on top, like Chrome", p: "sidebar.verticalTabs", k: "bool", d: true, restart: true },
    { l: "Smooth scrolling", p: "general.smoothScroll", k: "bool", d: true },
    { l: "Bookmarks bar", p: "browser.toolbars.bookmarks.visibility", k: "str", d: "newtab", opts: [["Only on new tabs", "newtab"], ["Always", "always"], ["Never", "never"]] },
    { l: "Default page zoom", p: "layout.css.devPixelsPerPx", k: "str", d: "-1.0", opts: [["Windows default", "-1.0"], ["100%", "1.0"], ["125%", "1.25"], ["150%", "1.5"], ["175%", "1.75"], ["200%", "2.0"]] },
    { l: "Remember zoom for each site", p: "browser.zoom.siteSpecific", k: "bool", d: true },
  ]],
  ["Privacy and security", [
    { l: "Clear browsing data", b: "Clear...", run: () => chromeWin.document.getElementById("Tools:Sanitize").doCommand() },
    { l: "Saved passwords", b: "Open", run: () => open("about:logins") },
    { l: "History", b: "Open", run: () => chromeWin.document.getElementById("Browser:ShowAllHistory").doCommand() },
    { l: "Block pop-up windows", p: "dom.disable_open_during_load", k: "bool", d: true },
    { l: "Secure DNS", s: "Encrypts the lookup of site names", p: "network.trr.mode", k: "int", d: 0, opts: [["Default", 0], ["On, with fallback", 2], ["Strict", 3], ["Off", 5]] },
    { l: "Fill in addresses", p: "extensions.formautofill.addresses.enabled", k: "bool", d: true },
    { l: "Fill in payment cards", p: "extensions.formautofill.creditCards.enabled", k: "bool", d: true },
    { l: "Block trackers", p: "privacy.trackingprotection.enabled", k: "bool", d: false },
    { l: "Stop cross-site tracking", s: "Keeps each site's cookies to itself", p: "network.cookie.cookieBehavior", k: "int", d: 5, on: 5, off: 4 },
    { l: "Try HTTPS first", s: "Only allow secure pages", p: "dom.security.https_only_mode", k: "bool", d: false },
    { l: "Tell sites not to track me", p: "privacy.globalprivacycontrol.enabled", k: "bool", d: true },
    { l: "Offer to save passwords", p: "signon.rememberSignons", k: "bool", d: true },
    { l: "Clear history when Dusk closes", p: "privacy.sanitize.sanitizeOnShutdown", k: "bool", d: false },
    { l: "Always start in private browsing", p: "browser.privatebrowsing.autostart", k: "bool", d: false, restart: true },
    { l: "Block fingerprinting", p: "privacy.fingerprintingProtection", k: "bool", d: false },
    { l: "Sign in with passkeys and security keys", p: "security.webauth.webauthn", k: "bool", d: true },
  ]],
  ["Site permissions", [
    { l: "Notifications", p: "permissions.default.desktop-notification", k: "int", d: 0, opts: PERM },
    { l: "Location", p: "permissions.default.geo", k: "int", d: 0, opts: PERM },
    { l: "Camera", p: "permissions.default.camera", k: "int", d: 0, opts: PERM },
    { l: "Microphone", p: "permissions.default.microphone", k: "int", d: 0, opts: PERM },
    { l: "Play protected (DRM) video", p: "media.eme.enabled", k: "bool", d: true },
  ]],
  ["Search and start", [
    { l: "Search engine", id: "engine" },
    { l: "Open my tabs from last time", p: "browser.startup.page", k: "int", d: 1, on: 3, off: 1 },
    { l: "Home page", p: "browser.startup.homepage", k: "str", d: "about:home", text: true },
    { l: "Search suggestions", p: "browser.search.suggest.enabled", k: "bool", d: true },
    { l: "Suggest from history", p: "browser.urlbar.suggest.history", k: "bool", d: true },
    { l: "Suggest from bookmarks", p: "browser.urlbar.suggest.bookmark", k: "bool", d: true },
    { l: "Suggest open tabs", p: "browser.urlbar.suggest.openpage", k: "bool", d: true },
  ]],
  ["Tabs and memory", [
    { l: "RAM limit while open", s: "Unloads hidden tabs, oldest first. Lowest limit is 1 GB", p: "dusk.ramLimitOpenMB", k: "int", d: 0, range: 1024 },
    { l: "RAM limit when minimized", s: "Unloads tabs until Dusk is under the limit. 256 MB unloads all tabs", p: "dusk.ramLimitMB", k: "int", d: 0, range: 256 },
    { l: "Unload tabs when the PC is low on memory", p: "browser.tabs.unloadOnLowMemory", k: "bool", d: true },
    { l: "Link preview (Glance)", p: "dusk.glance", k: "str", d: "ctrl", opts: [["Ctrl + click", "ctrl"], ["Shift + click", "shift"], ["Off", "off"]] },
    { l: "Warn before closing several tabs", p: "browser.tabs.warnOnClose", k: "bool", d: false },
    { l: "Open new tabs next to the current one", p: "browser.tabs.insertAfterCurrent", k: "bool", d: false },
    { l: "Ctrl+Tab goes in recently used order", p: "browser.ctrlTab.sortByRecentlyUsed", k: "bool", d: false },
  ]],
  ["Pages and media", [
    { l: "Page languages", s: "Order sites should use, like hu, en", p: "intl.accept_languages", k: "str", d: "en-US, en", text: true },
    { l: "Open PDF files in Dusk", p: "pdfjs.disabled", k: "bool", d: false, inv: true },
    { l: "Translate pages to", id: "lang" },
    { l: "Video pop-out button", p: "media.videocontrols.picture-in-picture.video-toggle.enabled", k: "bool", d: true },
    { l: "Autoplay", p: "media.autoplay.default", k: "int", d: 1, opts: [["Allow", 0], ["Block sound", 1], ["Block all", 5]] },
    { l: "Spell check", p: "layout.spellcheck.default", k: "int", d: 1, on: 1, off: 0 },
    { l: "Search as you type on a page", p: "accessibility.typeaheadfind", k: "bool", d: false },
    { l: "Hardware acceleration", p: "layers.acceleration.disabled", k: "bool", d: false, inv: true, restart: true },
  ]],
  ["Downloads", [
    { l: "Download folder", b: "Choose...", run: pickFolder },
    { l: "Downloaded files", b: "Open", run: () => open("about:downloads") },
    { l: "Ask where to save each file", p: "browser.download.useDownloadDir", k: "bool", d: true, inv: true },
  ]],
  ["Advanced", [
    { l: "Extensions and themes", b: "Open", run: () => open("about:addons") },
    { l: "Bookmarks", b: "Open", run: () => chromeWin.document.getElementById("Browser:ShowAllBookmarks").doCommand() },
    { l: "All browser settings", s: "Proxy, default browser and the rest", b: "Open", run: () => open("about:preferences") },
    { l: "Every hidden option", b: "Open", run: () => open("about:config") },
    { l: "About Dusk", b: "Open", run: () => open("about:support") },
  ]],
];
const note = (t) => { const n = document.getElementById("note"); n.textContent = t; n.classList.add("on"); clearTimeout(note.t); note.t = setTimeout(() => n.classList.remove("on"), 1800); };
const h = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const menu = (opts, cur, change) => {
  const s = h("select");
  for (const [l, v] of opts) { const o = h("option", "", l); o.value = v; if (String(v) === String(cur)) o.selected = true; s.append(o); }
  s.addEventListener("change", () => change(s.value));
  return s;
};
const list = document.getElementById("list"), tabs = document.getElementById("tabs");
const show = (title) => {
  for (const p of list.children) p.hidden = p.dataset.t !== title;
  for (const b of tabs.children) b.classList.toggle("on", b.textContent === title);
  history.replaceState(null, "", "#" + encodeURIComponent(title)); // a reload stays on the same tab
};
const first = decodeURIComponent(location.hash.slice(1));
for (const [title] of SECTIONS) { const b = h("button", "", title); b.addEventListener("click", () => show(title)); tabs.append(b); }
(async () => {
  for (const [title, rows] of SECTIONS) {
    const panel = h("div"), card = h("div", "card");
    panel.dataset.t = title; panel.hidden = title !== (SECTIONS.some(x => x[0] === first) ? first : SECTIONS[0][0]);
    panel.append(h("h2", "", title), card); list.append(panel);
    for (const r of rows) {
      const row = h("div", "row"), lab = h("div"); lab.append(document.createTextNode(r.l));
      if (r.s) lab.append(h("small", "", r.s));
      row.append(lab); card.append(row);
      try {
        if (r.id === "engine") {
          // newer Firefox moved the search service out of Services
          const search = Services.search || ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs").SearchService;
          await search.init();
          const eng = await search.getVisibleEngines(), cur = (await search.getDefault()).name;
          row.append(menu(eng.map(e => [e.name, e.name]), cur, v => { search.setDefault(eng.find(e => e.name === v), Ci.nsISearchService?.CHANGE_REASON_USER ?? 1); note("Saved"); }));
        } else if (r.id === "lang") {
          const cur = P.getStringPref(TR, "").split(",").filter(Boolean).pop() || "";
          row.append(menu(LANGS, cur, v => { P.setStringPref(TR, v); note("Saved"); }));
        } else if (r.run) {
          const b = h("button", "act", r.b); b.addEventListener("click", () => { try { r.run(); } catch (e) { note("Could not open this"); console.error(e); } });
          row.append(b);
        } else if (r.range) {
          // slider (far left = Off, far right = 16 GB) plus a box to type any amount in MB (0 = Off)
          const box = h("div", "range"), i = h("input"), num = h("input");
          const ram = Math.floor(Services.sysinfo.getProperty("memsize") / 1048576);
          i.type = "range"; i.step = 256; i.min = r.range - 256; i.max = Math.min(16384, Math.floor(ram / 256) * 256);
          num.type = "number"; num.min = 0; num.max = ram; num.step = "any";
          i.setAttribute("aria-label", r.l); num.setAttribute("aria-label", r.l + " in MB, 0 is off");
          const val = () => +i.value < r.range ? 0 : +i.value;
          num.value = get(r); i.value = +num.value || i.min;
          i.addEventListener("input", () => { num.value = val(); });
          i.addEventListener("change", () => { set(r, val()); note("Saved"); });
          num.addEventListener("change", () => {
            let v = Math.round(+num.value) || 0;
            v = v <= 0 ? 0 : Math.min(Math.max(v, r.range), ram);
            set(r, v); num.value = v; i.value = v || i.min; note("Saved");
          });
          box.append(i, num, h("span", "", "MB")); row.append(box);
          if (r.p === "dusk.ramLimitOpenMB") { // live reading, so a limit can be picked sensibly
            const now = h("small"); lab.append(now);
            const read = async () => { const p = await ChromeUtils.requestProcInfo(); now.textContent = "Dusk uses " + Math.round([p, ...p.children].reduce((a, c) => a + c.memory, 0) / 1048576) + " MB now"; };
            read(); setInterval(() => { if (!document.hidden) read(); }, 3000);
          }
        } else if (r.opts) {
          row.append(menu(r.opts, get(r), v => { set(r, v); note("Saved"); }));
        } else if (r.text) {
          const i = h("input"); i.type = "text"; i.value = get(r);
          i.addEventListener("change", () => { set(r, i.value); note("Saved"); });
          row.append(i);
        } else {
          const c = h("input", "sw"); c.type = "checkbox";
          const v = get(r);
          c.checked = r.inv ? !v : r.on !== undefined ? v === r.on : v;
          c.addEventListener("change", () => {
            set(r, r.on !== undefined ? (c.checked ? r.on : r.off) : r.inv ? !c.checked : c.checked);
            note(r.restart ? "Saved - applies after you restart Dusk" : "Saved");
          });
          row.append(c);
        }
      } catch (e) { row.append(h("small", "", "unavailable")); console.error(e); }
    }
  }
  show(SECTIONS.some(x => x[0] === first) ? first : SECTIONS[0][0]);
})();
