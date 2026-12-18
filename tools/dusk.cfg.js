// Dusk: profile button in the top bar; menu of LiteFox profiles (Default = profile\, others = profiles\<name>\)
try {
  const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
  const liteRoot = () => Services.dirsvc.get("GreD", Ci.nsIFile).parent;
  const logErr = e => {  // temporary: write launch errors next to the profile
    const f = Services.dirsvc.get("ProfD", Ci.nsIFile); f.append("litefox-error.txt");
    const os = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream);
    os.init(f, 0x02 | 0x08 | 0x10, 0o644, 0); const m = String(e) + "\n" + (e && e.stack || "") + "\n"; os.write(m, m.length); os.close();
  };
  const launch = name => { try { launchInner(name); } catch (e) { logErr(e); } };
  const launchInner = name => {
    const exe = liteRoot(); exe.append("Dusk.exe");
    const proc = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    proc.init(exe);
    // Account profiles start on Google's sign-in page for that address (password asked by Google)
    const signin = n => "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F" +
      (n.includes("@") ? "&Email=" + encodeURIComponent(n) : "");
    const args = name === "guest" ? ["--guest"] : name ? ["--profile", name, signin(name)] : [];
    proc.runw(false, args, args.length);
  };
  const profileNames = () => {
    const dir = liteRoot(); dir.append("profiles");
    const names = [];
    if (dir.exists()) for (const f of dir.directoryEntries) if (f.isDirectory()) names.push(f.leafName);
    return names.sort();
  };
  const currentName = () => {
    const p = Services.dirsvc.get("ProfD", Ci.nsIFile);
    return p.parent.leafName === "profiles" ? p.leafName : "";
  };
  // Google-style avatars: a coloured circle with the first letter
  const COLORS = ["#1a73e8", "#d93025", "#188038", "#e37400", "#9334e6", "#c5221f", "#007b83", "#b06000"];
  const colorFor = n => COLORS[[...(n || "Default")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
  const avatar = (n, size) => "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="${colorFor(n)}"/><text x="16" y="21.5" font-family="Segoe UI,Arial" font-size="16" font-weight="600" fill="#fff" text-anchor="middle">${(n || "D")[0].toUpperCase()}</text></svg>`);
  const HTML = "http://www.w3.org/1999/xhtml";
  CustomizableUI.createWidget({
    id: "firefoxlite-profiles-button",
    type: "button",
    label: "Profiles",
    tooltiptext: "Profiles",
    defaultArea: CustomizableUI.AREA_NAVBAR,
    onCreated(node) {
      let n = "";
      try {
        const { ContextualIdentityService: CIS } = ChromeUtils.importESModule("moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs");
        const a = CIS.getPublicIdentities().find(i => i.icon === "fingerprint" && i.userContextId === Services.prefs.getIntPref("litefox.lastAccount", 0));
        if (a) n = a.name;
      } catch (e) {}
      node.style.listStyleImage = `url("${avatar(n, 16)}")`;
    },
    onCommand(event) { try {
      const doc = event.target.ownerDocument, win = doc.defaultView;
      let panel = doc.getElementById("litefox-profiles-panel");
      if (!panel) {
        panel = doc.createXULElement("panel");
        panel.id = "litefox-profiles-panel";
        panel.setAttribute("type", "arrow");
        panel.setAttribute("noautofocus", "true");
        doc.getElementById("mainPopupSet").appendChild(panel);
      }
      const el = (tag, css, text) => { const e = doc.createElementNS(HTML, tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
      const img = (n, size) => { const i = el("img", `width:${size}px;height:${size}px;border-radius:50%;flex:none`); i.src = avatar(n, size); return i; };
      const row = (n, onClick) => {
        const r = el("div", "display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:8px;cursor:pointer");
        r.addEventListener("mouseenter", () => r.style.background = "color-mix(in srgb, currentColor 10%, transparent)");
        r.addEventListener("mouseleave", () => r.style.background = "");
        r.addEventListener("click", () => { panel.hidePopup(); onClick(); });
        r.append(img(n, 28), el("span", "font-size:13px", n || "Default"));
        return r;
      };
      // Accounts = container tabs in this window, each with its own logins.
      // Opening one wipes its logins first, so Google always asks for the password again.
      const { ContextualIdentityService: CIS } = ChromeUtils.importESModule("moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs");
      const accounts = () => CIS.getPublicIdentities().filter(i => i.icon === "fingerprint");
      const GOOGLE = "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F";
      const openAccount = (id, name) => {
        Services.prefs.setIntPref("litefox.lastAccount", id);
        Services.clearData.deleteDataFromOriginAttributesPattern({ userContextId: id });
        // Known email: Google skips straight to the password step
        const email = Services.prefs.getStringPref("litefox.accountEmail." + id, name && name.includes("@") ? name : "");
        name = email;
        const url = name ? GOOGLE + "&Email=" + encodeURIComponent(name) + "&login_hint=" + encodeURIComponent(name) : GOOGLE;
        const tab = win.gBrowser.addTab(url, { userContextId: id, triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
        win.gBrowser.selectedTab = tab;
      };
      // Show the account of this tab, else the last account you used
      const tabId = win.gBrowser.selectedTab.userContextId || 0;
      let curAcc = accounts().find(i => i.userContextId === tabId)
        || accounts().find(i => i.userContextId === Services.prefs.getIntPref("litefox.lastAccount", 0));
      const curId = curAcc ? curAcc.userContextId : 0;
      if (curAcc) Services.prefs.setIntPref("litefox.lastAccount", curId);
      event.target.style.listStyleImage = `url("${avatar(curAcc ? curAcc.name : "", 16)}")`;
      const cur = curAcc ? curAcc.name : "";
      const box = el("div", "width:280px;padding:12px;display:flex;flex-direction:column;gap:4px;font:menu");
      const head = el("div", "display:flex;flex-direction:column;align-items:center;gap:8px;padding:8px 0 12px");
      head.append(img(cur, 64), el("div", "font-size:15px;font-weight:600", cur || "Default"));
      box.append(head);
      const others = accounts().filter(i => i.userContextId !== curId);
      if (others.length || curAcc) {
        box.append(el("div", "font-size:11px;opacity:.7;padding:4px 12px", "Accounts"));
        if (curAcc) box.append(row("", () => { Services.prefs.setIntPref("litefox.lastAccount", 0); win.gBrowser.selectedTab = win.gBrowser.addTab(win.BROWSER_NEW_TAB_URL, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }); }));
        for (const i of others) {
          const r = row(i.name, () => openAccount(i.userContextId, i.name));
          const del = el("span", "margin-left:auto;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.6;font-size:14px", "\u2715");
          del.title = "Delete account";
          del.addEventListener("click", e => {
            e.stopPropagation();
            panel.hidePopup();
            if (!Services.prompt.confirm(win, "Delete account", `Delete ${i.name} from LiteFox? Its tabs close and its login is removed.`)) return;
            for (const w of Services.wm.getEnumerator("navigator:browser"))
              for (const t of [...w.gBrowser.tabs]) if (t.userContextId === i.userContextId) w.gBrowser.removeTab(t);
            Services.clearData.deleteDataFromOriginAttributesPattern({ userContextId: i.userContextId });
            Services.prefs.clearUserPref("litefox.accountEmail." + i.userContextId);
            CIS.remove(i.userContextId);
          });
          const ren = el("span", "width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.6;font-size:13px", "\u270E");
          ren.title = "Rename account";
          ren.style.marginLeft = "auto"; del.style.marginLeft = "0";
          ren.addEventListener("click", e => {
            e.stopPropagation();
            panel.hidePopup();
            const out = { value: i.name };
            if (!Services.prompt.prompt(win, "Rename account", "New name:", out, null, {})) return;
            const v = out.value.trim().slice(0, 40);
            if (v) CIS.update(i.userContextId, v, i.icon, i.color);
          });
          r.append(ren, del);
          box.append(r);
        }
      }
      const addRow = el("div", "display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:8px;cursor:pointer;margin-top:4px");
      addRow.addEventListener("mouseenter", () => addRow.style.background = "color-mix(in srgb, currentColor 10%, transparent)");
      addRow.addEventListener("mouseleave", () => addRow.style.background = "");
      const plus = doc.createElementNS(HTML, "img");  // SVG plus: a text "+" sits off-centre
      plus.style.cssText = "width:28px;height:28px;flex:none";
      plus.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="13.5" fill="none" stroke="#8a8a8a"/><path d="M14 8v12M8 14h12" stroke="#e8e8ea" stroke-width="2" stroke-linecap="round"/></svg>');
      addRow.append(plus,
                    el("span", "font-size:13px", "Add account"));
      addRow.addEventListener("click", () => {
        panel.hidePopup();
        const used = new Set(accounts().map(i => i.name));
        let n = 2; while (used.has("Account " + n)) n++;
        openAccount(CIS.create("Account " + n, "fingerprint", "blue").userContextId);
      });
      box.append(addRow);
      const guestRow = row("Guest", () => win.OpenBrowserWindow({ private: true }));
      guestRow.firstChild.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#5f6368"/><circle cx="16" cy="12.5" r="5" fill="#fff"/><path d="M7 26c1.5-5 5-7 9-7s7.5 2 9 7z" fill="#fff"/></svg>');
      box.append(guestRow);
      panel.replaceChildren(box);
      panel.openPopup(event.target, "bottomright topright");
    } catch (e) {
      // Write the error next to the profile so it can be read without devtools
      const f = Services.dirsvc.get("ProfD", Ci.nsIFile); f.append("litefox-error.txt");
      const os = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream);
      os.init(f, 0x02 | 0x08 | 0x20, 0o644, 0);
      const msg = String(e) + "\n" + (e.stack || "") + "\n"; os.write(msg, msg.length); os.close();
    } },
  });
} catch (e) { Components.utils.reportError(e); }

// FirefoxLite: remove the sidebar's bottom History/Customize buttons (inside sidebar-main's shadow DOM)
try {
  Services.obs.addObserver(win => {
    let tries = 0;
    const hide = () => {
      const root = win.document.querySelector("sidebar-main")?.shadowRoot;
      if (!root) { if (tries++ < 50) win.setTimeout(hide, 200); return; }
      const s = win.document.createElement("style");
      s.textContent = ".buttons-wrapper, .bottom-actions, .tools-and-extensions, #sidebar-tools-and-extensions-splitter { display: none !important; }";
      root.appendChild(s);
    };
    hide();
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: a shortcut hides/shows the sidebar and top bar - Ctrl+S by default (replaces Save Page), changeable in Settings
try {
  defaultPref("dusk.zenKey", "Ctrl+S");
  const combo = e => [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.key.length === 1 ? e.key.toUpperCase() : e.key].filter(Boolean).join("+");
  Services.obs.addObserver(win => {
    const doc = win.document, toggle = () => doc.documentElement.toggleAttribute("fflite-zen");
    const zenKey = () => Services.prefs.getStringPref("dusk.zenKey", "Ctrl+S");
    const key = doc.getElementById("key_savePage");
    if (key) {
      key.removeAttribute("command");
      key.removeAttribute("oncommand");
      key.addEventListener("command", () => zenKey() === "Ctrl+S" ? toggle() : win.saveBrowser(win.gBrowser.selectedBrowser));
    }
    win.addEventListener("keydown", e => {
      if (win._duskRecording || zenKey() === "Ctrl+S" || combo(e) !== zenKey()) return;
      e.preventDefault(); e.stopPropagation(); toggle();
    }, true);
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: vertical tabs by default; the user can switch to horizontal (Right-click a tab > Turn off vertical tabs)
defaultPref("sidebar.verticalTabs", true);

// Dusk: switching back to vertical tabs restores the LiteFox layout
try {
  Services.prefs.addObserver("sidebar.verticalTabs", (subject, topic, name) => {
    if (name !== "sidebar.verticalTabs" || !Services.prefs.getBoolPref("sidebar.verticalTabs", false)) return; // not the longer sidebar.verticalTabs.* prefs
    Services.prefs.setStringPref("sidebar.visibility", "always-show");
    Services.prefs.setBoolPref("sidebar.expandOnHover", false);
    Services.prefs.setStringPref("sidebar.main.tools", "history");
    const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
    ["back-button", "forward-button", "stop-reload-button", "urlbar-container", "unified-extensions-button", "litefox-ubo-toggle", "firefoxlite-profiles-button", "dusk-split-button", "litefox-find-button"]
      .forEach((id, i) => { try { CustomizableUI.addWidgetToArea(id, CustomizableUI.AREA_NAVBAR, i); } catch (e) {} });
    for (const id of CustomizableUI.getWidgetIdsInArea(CustomizableUI.AREA_NAVBAR)) {
      if (!["back-button", "forward-button", "stop-reload-button", "urlbar-container", "unified-extensions-button", "litefox-ubo-toggle", "firefoxlite-profiles-button", "dusk-split-button", "litefox-find-button"].includes(id)
          && !id.includes("ublock") && !id.startsWith("ublock0")) {
        try { CustomizableUI.removeWidgetFromArea(id); } catch (e) {}
      }
    }
  });
} catch (e) { Components.utils.reportError(e); }

// Dusk: new tabs and new windows open the Dusk search page (profile/chrome/newtab.html)
try {
  const page = Services.dirsvc.get("ProfD", Ci.nsIFile); page.append("chrome"); page.append("newtab.html");
  const url = Services.io.newFileURI(page).spec;
  Services.prefs.setStringPref("browser.startup.homepage", url);
  Services.obs.addObserver((subject) => {
    try {
      const { AboutNewTab } = ChromeUtils.importESModule("resource:///modules/AboutNewTab.sys.mjs");
      AboutNewTab.newTabURL = url;
    } catch (e) { Components.utils.reportError(e); }
    // Dusk: typing on the new tab goes into its own search box under the logo, not the address bar at the top
    try {
      const win = subject;
      const toPage = () => win.setTimeout(() => {
        const b = win.gBrowser.selectedBrowser;
        if (b.currentURI && b.currentURI.spec === url && !win.gURLBar.value) b.focus();
      }, 60);
      win.gBrowser.addProgressListener({
        QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
        onLocationChange(progress, request, location) { if (progress.isTopLevel && location.spec === url) toPage(); }
      });
      win.gBrowser.tabContainer.addEventListener("TabSelect", toPage);
    } catch (e) { Components.utils.reportError(e); }
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: pencil button at the top right opens find-in-page
try {
  const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
  CustomizableUI.createWidget({
    id: "litefox-find-button",
    type: "button",
    label: "Find text",
    tooltiptext: "Find text on this page (Ctrl+F)",
    defaultArea: CustomizableUI.AREA_NAVBAR,
    onCommand(event) {
      const btn = event.target, doc = btn.ownerDocument, win = doc.defaultView;
      const HTML = "http://www.w3.org/1999/xhtml";
      let panel = doc.getElementById("litefox-find-panel");
      if (!panel) {
        panel = doc.createXULElement("panel");
        panel.id = "litefox-find-panel";
        panel.setAttribute("type", "arrow");
        const box = doc.createElementNS(HTML, "div");
        box.style.cssText = "display:flex;align-items:center;gap:6px;padding:6px 8px;font:menu";
        const input = doc.createElementNS(HTML, "input");
        input.placeholder = "Find on page";
        input.style.cssText = "width:200px;padding:5px 8px;border-radius:6px;border:1px solid #2a2a2a;background:#111111;color:inherit;outline:none";
        const count = doc.createElementNS(HTML, "span");
        count.style.cssText = "min-width:52px;font-size:12px;opacity:.7;text-align:center";
        const mk = (label, title) => { const b = doc.createElementNS(HTML, "button"); b.textContent = label; b.title = title;
          b.style.cssText = "width:26px;height:26px;border:none;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font-size:14px"; return b; };
        const up = mk("↑", "Previous"), down = mk("↓", "Next");
        box.append(input, count, up, down);
        panel.append(box);
        doc.getElementById("mainPopupSet").appendChild(panel);
        const finder = () => win.gBrowser.selectedBrowser.finder;
        const listener = {
          onFindResult() {}, onHighlightFinished() {}, onCurrentSelection() {},
          onMatchesCountResult(r) { count.textContent = input.value ? (r.total ? `${r.current}/${r.total}` : "0/0") : ""; },
        };
        let attached = null;
        const attach = () => { const f = finder(); if (attached !== f) { try { attached && attached.removeResultListener(listener); } catch (e) {} f.addResultListener(listener); attached = f; } return f; };
        const find = back => { const f = attach(), q = input.value;
          if (!q) { count.textContent = ""; f.removeSelection(); return; }
          back === undefined ? f.fastFind(q, false, false) : f.findAgain(q, back, false, false);
          win.setTimeout(() => f.requestMatchesCount(q, false), 50); };
        input.addEventListener("input", () => find());
        input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); find(e.shiftKey); } });
        up.addEventListener("click", () => find(true));
        down.addEventListener("click", () => find(false));
        panel.addEventListener("popupshown", () => { input.focus(); input.select(); if (input.value) find(); });
        panel.addEventListener("popuphidden", () => { try { finder().removeSelection(); } catch (e) {} });
      }
      panel.openPopup(btn, "bottomright topright");
    },
  });
} catch (e) { Components.utils.reportError(e); }

// Dusk: name each account after its email once Gmail shows it in the tab title
try {
  Services.obs.addObserver(win => {
    win.gBrowser.tabContainer.addEventListener("TabAttrModified", e => {
      try {
        const tab = e.target, id = tab.userContextId;
        if (!id) return;
        const { ContextualIdentityService: CIS } = ChromeUtils.importESModule("moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs");
        const acc = CIS.getPublicIdentities().find(i => i.userContextId === id && i.icon === "fingerprint");
        const m = acc && /^Account \d+$/.test(acc.name) && tab.label.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
        const found = acc && tab.label.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
        if (found) Services.prefs.setStringPref("litefox.accountEmail." + id, found[0]);
        if (m) CIS.update(id, m[0], acc.icon, acc.color);
      } catch (err) { Components.utils.reportError(err); }
    });
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: built-in ad/tracker blocker (replaces uBlock Origin; much less RAM)
// Network: Hagezi "pro" domain list. Cosmetic: EasyList generic hide rules as one user stylesheet.
// Lists are saved in <profile>/litefox-block and refreshed weekly. Shield button = on/off.
try {
  const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
  const PREF = "litefox.adblock.enabled";
  const LISTS = {
    "domains.txt": "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/pro.plus-onlydomains.txt",
    "hide.txt": "https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_general_hide.txt",
    "hide2.txt": "https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_specific_hide.txt", // per-site visual ads
  };
  // Visual ad boxes EasyList's lists can miss, and the empty frames left behind when an ad request is blocked
  const VISUAL = `ins.adsbygoogle, [id^="google_ads_iframe"], [id^="div-gpt-ad"], [data-google-query-id], [data-ad-slot], [data-adunit],
    iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"], iframe[src*="amazon-adsystem.com"], iframe[src*="adnxs.com"],
    iframe[src*="taboola.com"], iframe[src*="outbrain.com"], iframe[id^="google_ads"], [id^="taboola-"], .trc_rbox_container, .OUTBRAIN,
    amp-ad, amp-embed[type="taboola"], amp-embed[type="outbrain"], [id^="ad-slot"], [id^="adslot"], .ad-slot, .adsbox, .adsbygoogle`;
  const dir = Services.dirsvc.get("ProfD", Ci.nsIFile); dir.append("litefox-block");
  const fileOf = n => { const f = dir.clone(); f.append(n); return f; };
  const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
  const cssUri = Services.io.newFileURI(fileOf("hide.css"));
  // Domains kept as sorted 53-bit hashes (8 bytes each) instead of strings: ~1.9 MB for 234k domains
  const hash53 = str => {
    let a = 0x811c9dc5, b = 5381;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
    return (a >>> 0) * 2097152 + ((b >>> 0) & 0x1fffff);
  };
  let blocked = new Float64Array(0);
  const has = h => { let lo = 0, hi = blocked.length - 1; const k = hash53(h);
    while (lo <= hi) { const m = (lo + hi) >> 1, v = blocked[m]; if (v === k) return true; if (v < k) lo = m + 1; else hi = m - 1; } return false; };
  const on = () => Services.prefs.getBoolPref(PREF, true);

  const load = async win => {
    try {
      // EXTRA: common ad/tracker/consent-popup hosts the Hagezi list leaves out (link-breaking ones like
      // redirector.googlevideo.com, i.instagram.com, siftscience checkout checks are deliberately not here)
      const EXTRA = `amazon-adsystem.com analytics.twitter.com onesignal.com usercentrics.eu appsflyer.com bluekai.com
        connatix.com cookielaw.org dynamicyield.com optimizely.com privacy-mgmt.com linksynergy.com cmp.inmobi.com
        inmobi.com osano.com cookiebot.com trustarc.com customer.io doubleverify.com posthog.com
        fundingchoicesmessages.google.com geolocation.onetrust.com privacyportal.onetrust.com redirectingat.com
        skimresources.com ironsource.mobi mineralt.io fwmrm.net nmetrics.samsung.com smetrics.samsung.com omtrdc.net
        prf.hn quantcast.com viglink.com sdk.privacy-center.org settings-win.data.microsoft.com shareasale.com
        consensu.org jwpltx.com ssl.p.jwpcdn.com statdynamic.com static.klaviyo.com a.klaviyo.com pepperjamnetwork.com
        udc.yahoo.com widget.intercom.io widgets.pinterest.com analytics.pinterest.com anrdoezrs.net awin1.com
        dpbolvw.net tkqlhce.com zenaps.com xp.apple.com ad.lgappstv.com us.ibs.lgappstv.com ngfts.lge.com
        amoeba.web.roku.com tvinteractive.tv kochava.com adjust.com segment.io rudderstack.com cdn.optimizely.com`;
      const txt = (await win.IOUtils.readUTF8(fileOf("domains.txt").path)) + "\n" + EXTRA.split(/\s+/).join("\n");
      // hash line by line (no array of 234k strings), into a right-sized typed array
      let count = 0;
      for (let i = txt.indexOf("\n"); i !== -1; i = txt.indexOf("\n", i + 1)) count++;
      const arr = new Float64Array(count + 1);
      let k = 0, start = 0;
      while (start < txt.length) {
        let end = txt.indexOf("\n", start); if (end === -1) end = txt.length;
        const line = txt.slice(start, end).trim();
        if (line && line[0] !== "#") arr[k++] = hash53(line);
        start = end + 1;
      }
      blocked = arr.subarray(0, k).slice().sort();
    } catch (e) { blocked = new Float64Array(0); }
    applyCss();
  };
  const applyCss = () => {
    const reg = sss.sheetRegistered(cssUri, sss.USER_SHEET);
    if (reg) sss.unregisterSheet(cssUri, sss.USER_SHEET);
    if (on() && fileOf("hide.css").exists()) sss.loadAndRegisterSheet(cssUri, sss.USER_SHEET);
  };
  // Valid selectors only (one bad selector would void its whole rule), 100 per rule
  const buildCss = (txt, win) => {
    const sels = [];
    for (const l of txt.split("\n")) {
      if (!l.startsWith("##")) continue;
      const s = l.slice(2).trim();
      try { if (s && win.CSS.supports(`selector(${s})`)) sels.push(s); } catch (e) {}
    }
    let css = "";
    for (let i = 0; i < sels.length; i += 100) css += sels.slice(i, i + 100).join(",\n") + " { display: none !important; }\n";
    return css;
  };
  // "site.com,other.com##selector" lines: only on those sites (and their subdomains); "~site" exclusions are dropped
  const buildSiteCss = (txt, win) => {
    const bySites = new Map();
    for (const l of txt.split("\n")) {
      const m = l.match(/^([^#\s!\[][^#\s]*)##(.+)$/); if (!m) continue;
      const sites = m[1].split(",").filter(d => d && !d.startsWith("~") && /^[a-z0-9.*-]+$/i.test(d) && !d.includes("*"));
      const sel = m[2].trim();
      if (!sites.length) continue;
      try { if (!win.CSS.supports(`selector(${sel})`)) continue; } catch (e) { continue; }
      const key = sites.join(",");
      if (!bySites.has(key)) bySites.set(key, []);
      bySites.get(key).push(sel);
    }
    let css = "";
    for (const [key, sels] of bySites) css += "@-moz-document " + key.split(",").map(d => `domain("${d}")`).join(", ") + " {\n" + sels.join(",\n") + " { display: none !important; }\n}\n";
    return css;
  };
  const refresh = async win => {
    try {
      const stamp = fileOf("updated.txt");
      const age = stamp.exists() ? Date.now() - Number(await win.IOUtils.readUTF8(stamp.path)) : Infinity;
      // also refresh at once when the saved list isn't the current one (list switched in an update)
      const cur = fileOf("domains.txt").exists() && (await win.IOUtils.readUTF8(fileOf("domains.txt").path)).startsWith("# Title: HaGeZi's Multi PRO++");
      if (age < 7 * 86400e3 && fileOf("hide.css").exists() && fileOf("hide2.txt").exists() && cur) return;
      await win.IOUtils.makeDirectory(dir.path, { ignoreExisting: true });
      for (const [name, url] of Object.entries(LISTS)) {
        const res = await win.fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(url + " " + res.status);
        const txt = await res.text();
        if (name === "domains.txt" && txt.split("\n").length < 10000) throw new Error("domain list too short");
        await win.IOUtils.writeUTF8(fileOf(name).path, txt);
      }
      const hide = await win.IOUtils.readUTF8(fileOf("hide.txt").path), hide2 = await win.IOUtils.readUTF8(fileOf("hide2.txt").path);
      await win.IOUtils.writeUTF8(fileOf("hide.css").path, buildCss(hide, win) + VISUAL + " { display: none !important; }\n" + buildSiteCss(hide2, win));
      await win.IOUtils.writeUTF8(stamp.path, String(Date.now()));
      await load(win);
    } catch (e) {  // keep the old lists; note why in the profile
      Components.utils.reportError(e);
      try { await win.IOUtils.writeUTF8(Services.dirsvc.get("ProfD", Ci.nsIFile).path + "\\litefox-error.txt", String(e) + "\n" + (e.stack || "")); } catch (e2) {}
    }
  };

  // Block requests to listed domains (and their subdomains); never the page you typed in
  Services.obs.addObserver(subject => {
    if (!blocked.length || !on()) return;
    try {
      const ch = subject.QueryInterface(Ci.nsIHttpChannel);
      const li = ch.loadInfo;
      if (li.externalContentPolicyType === Ci.nsIContentPolicy.TYPE_DOCUMENT) return;
      if (li.triggeringPrincipal && li.triggeringPrincipal.isSystemPrincipal) return;
      let h = ch.URI.host;
      while (h) {
        if (has(h)) { ch.cancel(Cr.NS_ERROR_ABORT); return; }
        const i = h.indexOf("."); if (i < 0) break; h = h.slice(i + 1);
      }
    } catch (e) {}
  }, "http-on-modify-request");

  // YouTube: ads ride inside the player data, so rename the ad fields (same length) before the page reads them
  const YT_HOST = /^(www\.|m\.|music\.)?youtube\.com$/;
  const YT_PATH = /^\/(watch|shorts\/|youtubei\/v1\/(player|next|reel)|$)/;
  const ytFilter = subject => {
    if (!on()) return;
    try {
      const ch = subject.QueryInterface(Ci.nsIHttpChannel);
      if (!YT_HOST.test(ch.URI.host) || !YT_PATH.test(ch.URI.filePath)) return;
      const chunks = [];
      const listener = {
        QueryInterface: ChromeUtils.generateQI(["nsIStreamListener", "nsIRequestObserver"]),
        onStartRequest(r) { this.next.onStartRequest(r); },
        onDataAvailable(r, stream, off, count) {
          const bis = Cc["@mozilla.org/binaryinputstream;1"].createInstance(Ci.nsIBinaryInputStream);
          bis.setInputStream(stream); chunks.push(bis.readBytes(count));
        },
        onStopRequest(r, status) {
          const data = chunks.join("").replace(/"(adPlacement|playerAd|adSlot)s"/g, '"$1z"');
          if (data.length) {
            const out = Cc["@mozilla.org/io/string-input-stream;1"].createInstance(Ci.nsIStringInputStream);
            out.setByteStringData(data);
            try { this.next.onDataAvailable(r, out, 0, data.length); } catch (e) {}
          }
          this.next.onStopRequest(r, status);
        },
      };
      listener.next = ch.QueryInterface(Ci.nsITraceableChannel).setNewListener(listener);
    } catch (e) { Components.utils.reportError(e); }
  };
  for (const t of ["http-on-examine-response", "http-on-examine-cached-response", "http-on-examine-merged-response"])
    Services.obs.addObserver(ytFilter, t);
  // Ask YouTube for those few responses uncompressed, so the fields can be found
  Services.obs.addObserver(subject => {
    if (!on()) return;
    try {
      const ch = subject.QueryInterface(Ci.nsIHttpChannel);
      if (YT_HOST.test(ch.URI.host) && YT_PATH.test(ch.URI.filePath)) ch.setRequestHeader("Accept-Encoding", "identity", false);
    } catch (e) {}
  }, "http-on-modify-request");

  const paint = node => {
    const nodes = node ? [node] : [...Services.wm.getEnumerator("navigator:browser")].map(w => w.document.getElementById("litefox-ubo-toggle"));
    for (const b of nodes) {
      if (!b) continue;
      // icon set here only (a userChrome !important rule would override it)
      b.style.listStyleImage = on() ? 'url("chrome://browser/skin/tracking-protection.svg")' : `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 1.2 2.5 3.3v4.1c0 3.3 2.3 6 5.5 7.4 3.2-1.4 5.5-4.1 5.5-7.4V3.3z" fill="none" stroke="#fbfbfe" stroke-width="1.3" stroke-linejoin="round"/><path d="M2.2 13.8 13.8 2.2" stroke="#ff3b3b" stroke-width="1.8" stroke-linecap="round"/></svg>')}")`;
      b.setAttribute("tooltiptext", on() ? "Ad blocker is ON (click to turn off)" : "Ad blocker is OFF (click to turn on)");
    }
  };
  CustomizableUI.createWidget({
    id: "litefox-ubo-toggle",
    type: "button",
    label: "Ad blocker on/off",
    tooltiptext: "Ad blocker on/off",
    defaultArea: CustomizableUI.AREA_NAVBAR,
    onCreated(node) { paint(node); },  // node isn't in the window yet, so paint it directly
    onCommand() { Services.prefs.setBoolPref(PREF, !on()); },
  });
  Services.prefs.addObserver(PREF, () => { applyCss(); paint(); });

  let started = false;
  Services.obs.addObserver(win => { if (!started) { started = true; load(win).then(() => refresh(win)); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: when a new tab opens, check for an update; the new tab page shows the update card
try {
  let lastCheck = 0;
  const root = Services.dirsvc.get("GreD", Ci.nsIFile).parent;
  const read = (win, name) => { const f = root.clone(); for (const n of name.split("\\")) f.append(n); return f.exists() ? win.IOUtils.readUTF8(f.path) : Promise.resolve(""); };
  const run = arg => {
    const exe = root.clone(); exe.append("Dusk.exe");
    const p = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    p.init(exe);
    p.runw(false, [arg], 1);
  };
  const check = async win => {
    if (Date.now() - lastCheck < 3600e3) return;  // at most once an hour
    lastCheck = Date.now();
    const url = (await read(win, "update-url.txt")).trim();
    if (!url.startsWith("https://")) return;
    const res = await win.fetch(url + "?t=" + Date.now(), { cache: "no-store" });
    const m = (await res.text()).match(/"build"\s*:\s*"([^"]+)"/);
    const current = (await read(win, "build.txt")).trim();
    const flag = Services.dirsvc.get("ProfD", Ci.nsIFile); flag.append("chrome"); flag.append("update.js");
    // downloads quietly like Brave; the card appears once the new build is ready to install
    const ready = (await read(win, "update\\pending.txt")).split(/\r?\n/)[0];
    const has = !!(m && m[1] !== current && ready === m[1]);
    if (m && m[1] !== current && !has) run("--update-download");
    await win.IOUtils.writeUTF8(flag.path, "window.DUSK_UPDATE = " + has + ";\n"); // the new tab page shows its update card from this
  };
  const runUpdate = () => run("--update");
  Services.obs.addObserver(win => {
    win.gBrowser.tabContainer.addEventListener("TabOpen", () => {
      check(win).catch(e => Components.utils.reportError(e));
    });
    check(win).catch(e => Components.utils.reportError(e)); // at startup too, so the first new tab already knows
    win.setInterval(() => check(win).catch(e => Components.utils.reportError(e)), 3 * 3600e3 + 1000);
    win.gBrowser.addTabsProgressListener({ // "Update" on the new tab page links to newtab.html#dusk-update
      onLocationChange(browser, progress, request, location) {
        if (progress.isTopLevel && location.schemeIs("file") && location.ref === "dusk-update") { runUpdate(); browser.goBack(); }
      }
    });
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }


// Dusk: give memory back - minimize after startup and whenever you are idle for 2 minutes
try {
  const minimize = () => {
    try {
      Services.obs.notifyObservers(null, "memory-pressure", "heap-minimize");
      Components.utils.forceGC(); Components.utils.forceCC();
    } catch (e) {}
  };
  let once = false;
  Services.obs.addObserver(() => {
    if (once) return; once = true;
    const t = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    t.initWithCallback(minimize, 45000, Ci.nsITimer.TYPE_ONE_SHOT);
    globalThis.__liteMinTimer = t;
  }, "browser-delayed-startup-finished");
  const idle = Cc["@mozilla.org/widget/useridleservice;1"].getService(Ci.nsIUserIdleService);
  idle.addIdleObserver({ observe(s, topic) { if (topic === "idle") minimize(); } }, 120);
} catch (e) { Components.utils.reportError(e); }

// Dusk: unload tabs you haven't looked at for 30 minutes (they reload when clicked)
try {
  const unloadOld = () => {
    const cutoff = Date.now() - 30 * 60e3;
    for (const w of Services.wm.getEnumerator("navigator:browser"))
      for (const t of w.gBrowser.tabs)
        if (!t.selected && !t.pinned && !t.soundPlaying && t.linkedPanel && t.lastAccessed < cutoff)
          try { w.gBrowser.discardBrowser(t); } catch (e) {}
  };
  const timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
  timer.initWithCallback(unloadOld, 10 * 60e3, Ci.nsITimer.TYPE_REPEATING_SLACK);
  globalThis.__liteUnloadTimer = timer;
} catch (e) { Components.utils.reportError(e); }


// Dusk: button at the top of the tab sidebar switches between the small icon column and the wide one (the choice is remembered)
try {
  Services.obs.addObserver(win => {
    try {
      const doc = win.document, strip = doc.getElementById("vertical-tabs");
      if (!strip || doc.getElementById("dusk-sidebar-toggle")) return;
      const btn = doc.createXULElement("toolbarbutton");
      btn.id = "dusk-sidebar-toggle";
      btn.className = "toolbarbutton-1";
      const sync = () => {
        const wide = !!win.SidebarController?._state?.launcherExpanded;
        btn.setAttribute("tooltiptext", wide ? "Small sidebar" : "Wide sidebar");
        btn.toggleAttribute("dusk-wide", wide);
      };
      btn.addEventListener("command", () => {
        win.SidebarController.handleToolbarButtonClick().then(() => win.setTimeout(sync, 50), () => {});
      });
      btn.setAttribute("slot", "tabstrip"); // sits in the sidebar above the tabs, outside Firefox's customizable tab strip
      strip.parentNode.prepend(btn); // always the very top of the sidebar
      sync();
      win.setTimeout(sync, 1000);
    } catch (e) { Components.utils.reportError(e); }
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: 6 big site shortcuts at the top of the wide sidebar (click = open / switch to it, empty = add, right-click = change, drop a tab = save it)
try {
  Services.obs.addObserver(win => {
    try {
      const doc = win.document, strip = doc.getElementById("vertical-tabs");
      if (!strip || doc.getElementById("dusk-shortcuts")) return;
      const H = "http://www.w3.org/1999/xhtml", pref = i => "dusk.shortcut." + i, ipref = i => "dusk.shortcut." + i + ".icon";
      const box = doc.createElementNS(H, "div");
      box.id = "dusk-shortcuts";
      box.setAttribute("slot", "tabstrip");
      const fix = s => { s = (s || "").trim(); if (!s) return ""; return /^[a-z]+:\/\//i.test(s) ? s : "https://" + s; };
      const host = u => { try { return new win.URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u.replace(/^[a-z]+:\/\//i, "").split("/")[0]; } };
      // the site's logo: its own app icon first, then DuckDuckGo's icon service (only the domain name is sent); saved so it loads instantly
      const fetchIcon = async (i, u) => {
        const h = host(u), urls = ["https://" + h + "/apple-touch-icon.png", "https://icons.duckduckgo.com/ip3/" + h + ".ico", "https://" + h + "/favicon.ico"];
        for (const src of urls) {
          try {
            const r = await win.fetch(src, { credentials: "omit" });
            const type = r.headers.get("content-type") || "";
            if (!r.ok || !/image/.test(type)) continue;
            const blob = await r.blob();
            if (blob.size < 100 || blob.size > 200000) continue;
            const data = await new Promise((ok, no) => { const fr = new win.FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
            if (Services.prefs.getStringPref(pref(i), "") !== u) return; // changed meanwhile
            Services.prefs.setStringPref(ipref(i), data);
            draw();
            return;
          } catch (e) {}
        }
      };
      const save = (i, u) => {
        Services.prefs.clearUserPref(ipref(i));
        if (u) { Services.prefs.setStringPref(pref(i), u); fetchIcon(i, u); } else Services.prefs.clearUserPref(pref(i));
        draw();
      };
      const ask = (i, cur) => {
        const v = { value: cur || "" };
        if (!Services.prompt.prompt(win, "Shortcut " + (i + 1), cur ? "Website (leave empty to remove):" : "Website to add, e.g. discord.com:", v, null, {})) return;
        save(i, fix(v.value));
      };
      const open = u => {
        const h = host(u);
        const t = win.gBrowser.tabs.find(t => { try { return t.linkedBrowser.currentURI.host.replace(/^www\./, "").endsWith(h); } catch (e) { return false; } });
        if (t) win.gBrowser.selectedTab = t; else win.openTrustedLinkIn(u, "tab");
      };
      const TAB = "application/x-moz-tabbrowser-tab";
      const dropUrl = dt => {
        try {
          const tab = dt.mozGetDataAt(TAB, 0);
          if (tab && tab.linkedBrowser) return tab.linkedBrowser.currentURI.spec;
        } catch (e) {}
        const s = dt.getData("text/x-moz-url") || dt.getData("text/uri-list") || dt.getData("text/plain") || "";
        return s.split("\n")[0].trim();
      };
      const draw = () => {
        box.textContent = "";
        for (let i = 0; i < 6; i++) {
          const u = Services.prefs.getStringPref(pref(i), ""), icon = Services.prefs.getStringPref(ipref(i), "");
          const b = doc.createElementNS(H, "button");
          b.className = "dusk-shortcut" + (u ? "" : " empty");
          if (u) {
            let pic;
            if (icon) { pic = doc.createElementNS(H, "img"); pic.src = icon; }
            else { pic = doc.createElementNS(H, "span"); pic.className = "dusk-letter"; pic.textContent = host(u).charAt(0).toUpperCase(); }
            const name = doc.createElementNS(H, "span");
            name.className = "dusk-name"; name.textContent = host(u).split(".")[0];
            b.append(pic, name);
            b.title = host(u) + "  (right-click to change)";
            b.addEventListener("click", () => open(u));
          } else {
            b.textContent = "+";
            b.title = "Add a website, or drag a tab here";
            b.addEventListener("click", () => ask(i, ""));
          }
          b.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); ask(i, u); });
          b.addEventListener("dragover", e => {
            const t = e.dataTransfer.types;
            if (t.includes(TAB) || t.includes("text/x-moz-url") || t.includes("text/uri-list")) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "link"; b.classList.add("drop"); }
          });
          b.addEventListener("dragleave", () => b.classList.remove("drop"));
          b.addEventListener("drop", e => {
            e.preventDefault(); e.stopPropagation(); b.classList.remove("drop");
            const url = dropUrl(e.dataTransfer);
            if (/^https?:\/\//i.test(url)) { try { save(i, new win.URL(url).origin + "/"); } catch (x) {} }
          });
          box.append(b);
        }
      };
      draw();
      for (let i = 0; i < 6; i++) { const u = Services.prefs.getStringPref(pref(i), ""); if (u && !Services.prefs.getStringPref(ipref(i), "")) fetchIcon(i, u); }
      strip.parentNode.insertBefore(box, strip);
    } catch (e) { Components.utils.reportError(e); }
  }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: split button in the top bar: two tabs side by side (click again to separate them)
try {
  const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
  CustomizableUI.createWidget({
    id: "dusk-split-button",
    type: "button",
    label: "Split view",
    tooltiptext: "Two tabs side by side (click again to separate)",
    defaultArea: CustomizableUI.AREA_NAVBAR,
    onCommand(event) {
      const gB = event.target.ownerGlobal.gBrowser, tab = gB.selectedTab;
      if (tab.splitview) { tab.splitview.unsplitTabs("menu_separate"); return; }
      const picker = gB.addTrustedTab("about:opentabs"); // pick which tab goes on the right, or type a new site
      gB.addTabSplitView([tab, picker], { insertBefore: tab, trigger: "menu_add" });
      gB.selectedTab = picker;
    },
  });
  Services.obs.addObserver(() => { try { // existing profiles: put it next to the find button (after the saved layout has loaded)
    if (CustomizableUI.getPlacementOfWidget("dusk-split-button")) return;
    const find = CustomizableUI.getPlacementOfWidget("litefox-find-button");
    CustomizableUI.addWidgetToArea("dusk-split-button", CustomizableUI.AREA_NAVBAR, find ? find.position : undefined);
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: drag a tab out of a split view to separate it; drag a tab onto the page to split with it
try {
  Services.obs.addObserver(win => { try {
    const gB = win.gBrowser, TAB = "application/x-moz-tabbrowser-tab";
    gB.tabContainer.addEventListener("dragstart", e => { // runs before Firefox's own handler, which would drag the whole pair
      const tab = e.target.closest && e.target.closest(".tabbrowser-tab");
      if (tab && tab.splitview) tab.splitview.unsplitTabs("menu_separate");
    }, true);
    const dragged = e => { const dt = e.dataTransfer; return dt && dt.types.includes(TAB) ? dt.mozGetDataAt(TAB, 0) : null; };
    gB.tabpanels.addEventListener("dragover", e => {
      const t = dragged(e);
      if (!t || t.ownerGlobal !== win || t === gB.selectedTab || t.pinned) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move"; // "move" also stops it tearing off into a new window
    }, true);
    gB.tabpanels.addEventListener("drop", e => {
      const t = dragged(e), sel = gB.selectedTab;
      if (!t || t.ownerGlobal !== win || t === sel || t.pinned) return;
      e.preventDefault(); e.stopPropagation();
      if (sel.splitview) sel.splitview.unsplitTabs("menu_separate"); // swap the other side without closing it
      if (t.splitview) t.splitview.unsplitTabs("menu_separate");
      gB.addTabSplitView([sel, t], { insertBefore: sel, trigger: "drag" });
      gB.selectedTab = t;
    }, true);
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: Glance (like Zen) - Ctrl+click a link on a page and it opens in a floating preview instead of a new tab
try {
  Services.obs.addObserver(win => { try {
    const doc = win.document, gB = win.gBrowser;
    defaultPref("dusk.glance", "ctrl"); // ctrl | shift | off (Settings)
    let ctrl = false, shift = false, box = null, size = null; // size: last resize, kept for the next glance
    win.addEventListener("keydown", e => { ctrl = e.ctrlKey; shift = e.shiftKey; if (e.key === "Escape" && box) { e.preventDefault(); close(); } }, true);
    win.addEventListener("keyup", e => { ctrl = e.ctrlKey; shift = e.shiftKey; }, true);
    win.addEventListener("blur", () => { ctrl = shift = false; });
    const close = () => { if (box) { box.remove(); box = null; } };
    const open = (url, params) => {
      close();
      const H = "http://www.w3.org/1999/xhtml";
      box = doc.createElementNS(H, "div"); box.id = "dusk-glance";
      const card = doc.createElementNS(H, "div"); card.className = "dusk-glance-card";
      const bar = doc.createElementNS(H, "div"); bar.className = "dusk-glance-bar";
      const btn = (txt, tip, fn) => { const b = doc.createElementNS(H, "button"); b.textContent = txt; b.title = tip; b.addEventListener("click", fn); bar.appendChild(b); };
      const br = doc.createXULElement("browser");
      for (const [k, v] of [["type", "content"], ["remote", "true"], ["maychangeremoteness", "true"], ["messagemanagergroup", "browsers"], ["flex", "1"]]) br.setAttribute(k, v);
      btn("\u2715", "Close (Esc)", close);
      btn("\u2922", "Open as a full tab", () => {
        const u = (br.currentURI && br.currentURI.spec !== "about:blank") ? br.currentURI.spec : url;
        close(); gB.selectedTab = gB.addTrustedTab(u);
      });
      const grip = doc.createElementNS(H, "div"); grip.className = "dusk-glance-grip"; grip.title = "Drag to resize";
      if (size) { card.style.width = size[0] + "px"; card.style.height = size[1] + "px"; }
      grip.addEventListener("pointerdown", e => {
        e.preventDefault(); grip.setPointerCapture(e.pointerId);
        const x0 = e.screenX, y0 = e.screenY, w0 = card.getBoundingClientRect().width, h0 = card.getBoundingClientRect().height;
        br.style.pointerEvents = "none"; // the page would swallow the mouse while dragging
        const move = ev => { // card is centred, so it grows on both sides: twice the mouse movement
          const w = Math.max(320, Math.min(win.innerWidth - 20, w0 + (ev.screenX - x0) * 2)), h = Math.max(200, Math.min(win.innerHeight - 20, h0 + (ev.screenY - y0) * 2));
          card.style.width = w + "px"; card.style.height = h + "px"; size = [w, h];
        };
        const up = () => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); br.style.pointerEvents = ""; };
        grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up);
      });
      card.append(bar, br, grip); box.appendChild(card);
      box.addEventListener("click", e => { if (e.target === box) close(); });
      doc.getElementById("browser").appendChild(box);
      br.fixupAndLoadURIString(url, { triggeringPrincipal: params.triggeringPrincipal || Services.scriptSecurityManager.createNullPrincipal({}) });
    };
    const orig = win.openLinkIn;
    win.openLinkIn = function (url, where, params) {
      const mode = Services.prefs.getStringPref("dusk.glance", "ctrl");
      const hit = mode === "ctrl" ? ctrl && (where === "tab" || where === "tabshifted") : mode === "shift" ? shift && !ctrl && where === "window" : false;
      if (hit && params && params.openerBrowser && /^https?:/i.test(url)) { open(url, params); return null; }
      return orig.apply(this, arguments);
    };
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: the address shows in the wide sidebar (like Zen); clicking it opens the floating address bar
try {
  Services.obs.addObserver(win => { try {
    const doc = win.document, gB = win.gBrowser, strip = doc.getElementById("vertical-tabs");
    if (!strip || doc.getElementById("dusk-url")) return;
    const pill = doc.createXULElement("hbox");
    pill.id = "dusk-url"; pill.setAttribute("slot", "tabstrip"); pill.setAttribute("align", "center");
    const icon = doc.createXULElement("image"), label = doc.createXULElement("label");
    icon.className = "dusk-url-icon"; label.setAttribute("crop", "end"); label.setAttribute("flex", "1");
    const copy = doc.createXULElement("image");
    copy.className = "dusk-url-copy"; copy.setAttribute("tooltiptext", "Copy link");
    copy.addEventListener("click", e => {
      e.stopPropagation(); // don't open the address bar
      const u = gB.currentURI; if (!u) return;
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(u.displaySpec);
      copy.setAttribute("copied", "true"); win.setTimeout(() => copy.removeAttribute("copied"), 1200);
    });
    pill.append(icon, label, copy);
    const sync = () => {
      const u = gB.currentURI, spec = u ? u.spec : "";
      let text = "Search or enter address";
      try { if (/^https?$/.test(u.scheme)) text = u.host.replace(/^www\./, "") + (u.pathQueryRef.length > 1 ? u.pathQueryRef : ""); else if (spec && !/^about:(home|newtab|blank)$/.test(spec)) text = spec; } catch (e) {}
      label.setAttribute("value", text);
      pill.toggleAttribute("secure", !!(u && u.scheme === "https"));
    };
    pill.addEventListener("click", () => { win.gURLBar.focus(); win.gURLBar.select(); });
    const top = doc.getElementById("dusk-sidebar-toggle");
    strip.parentNode.insertBefore(pill, top ? top.nextSibling : strip);
    gB.addProgressListener({ onLocationChange: sync, QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]) });
    gB.tabContainer.addEventListener("TabSelect", sync);
    sync();
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: no top bar - its buttons (and the window buttons) live in a row at the top of the tab sidebar, like Zen.
// The address bar stays hidden in the old bar and pops up in the middle when focused (sidebar address / Ctrl+L).
try {
  Services.obs.addObserver(win => { try {
    if (!Services.prefs.getBoolPref("sidebar.verticalTabs", false)) return; // horizontal tabs keep the normal top bar
    const doc = win.document, strip = doc.getElementById("vertical-tabs");
    if (!strip || doc.getElementById("dusk-sidebar-bar")) return;
    doc.documentElement.setAttribute("dusk-no-topbar", "true");
    const bar = doc.createXULElement("hbox");
    bar.id = "dusk-sidebar-bar"; bar.setAttribute("slot", "tabstrip"); bar.setAttribute("align", "center");
    strip.parentNode.prepend(bar);
    const IDS = ["dusk-sidebar-toggle", "back-button", "forward-button", "stop-reload-button", "dusk-split-button", "litefox-find-button",
      "litefox-ubo-toggle", "firefoxlite-profiles-button", "unified-extensions-button"];
    const fill = () => {
      for (const id of IDS) { const n = doc.getElementById(id); if (n && n.parentNode !== bar) bar.appendChild(n); }
      // min/max/close: yellow/green/red dots fixed in the window's top right corner
      const caption = doc.querySelector("#nav-bar .titlebar-buttonbox-container, #dusk-sidebar-bar .titlebar-buttonbox-container");
      const host = doc.getElementById("browser");
      if (caption && host && caption.parentNode !== host) { caption.id = "dusk-caption"; host.appendChild(caption); }
      // the extensions button did nothing in the wide sidebar: if the panel did not open by itself, open it
      const ext = doc.getElementById("unified-extensions-button");
      if (ext && !ext._duskFix) {
        ext._duskFix = true; let was = false;
        ext.addEventListener("mousedown", () => { was = ext.hasAttribute("open"); }, true);
        ext.addEventListener("click", e => { if (e.button || was) return; win.setTimeout(() => { try { if (!ext.hasAttribute("open")) win.gUnifiedExtensions.togglePanel(e); } catch (x) { Components.utils.reportError(x); } }, 150); });
      }
    };
    fill();
    win.setTimeout(fill, 1500); // buttons some features add a little later
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: downloads at the bottom of the sidebar (newest first, live progress) + a button that opens the download manager
try {
  defaultPref("browser.download.alwaysOpenPanel", false); // they show in the sidebar instead of the popup
  Services.obs.addObserver(win => { try {
    const doc = win.document, strip = doc.getElementById("vertical-tabs");
    if (!strip || doc.getElementById("dusk-downloads")) return;
    const H = "http://www.w3.org/1999/xhtml", el = (t, c) => { const e = doc.createElementNS(H, t); if (c) e.className = c; return e; };
    const box = el("div"); box.id = "dusk-downloads"; box.setAttribute("slot", "tabstrip");
    const list = el("div", "dusk-dl-list");
    const bar = el("div", "dusk-dl-bar");
    const btn = el("button", "dusk-dl-button");
    btn.textContent = "Downloads"; btn.title = "Open the download manager";
    btn.addEventListener("click", () => win.openTrustedLinkIn("about:downloads", "tab"));
    bar.append(btn); box.append(list, bar);
    strip.after(box);
    const shown = [];
    const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
    const draw = () => {
      list.textContent = "";
      for (const d of shown.slice(0, 4)) {
        const row = el("div", "dusk-dl" + (d.succeeded ? " done" : d.error || d.canceled ? " failed" : ""));
        const name = el("span", "dusk-dl-name"); name.textContent = win.PathUtils.filename(d.target.path);
        const info = el("span", "dusk-dl-info");
        info.textContent = d.succeeded ? size(d.target.size || d.totalBytes) : d.error ? "Failed" : d.canceled ? "Canceled" : (d.hasProgress ? d.progress + "%" : size(d.currentBytes));
        const x = el("button", "dusk-dl-x"); x.textContent = "×"; x.title = "Remove from list";
        x.addEventListener("click", e => { e.stopPropagation(); if (!d.stopped) d.cancel(); allList.then(l => l.remove(d)); });
        const pct = d.succeeded ? 100 : d.progress || 0;
        const top = el("div", "dusk-dl-top"), track = el("div", "dusk-dl-track"), fill = el("div", "dusk-dl-fill"), num = el("span", "dusk-dl-pct");
        fill.style.width = pct + "%"; num.textContent = pct + "%";
        track.append(fill); top.append(track, num);
        const line = el("div", "dusk-dl-line"); line.append(name, info, x);
        row.append(top, line);
        row.title = d.target.path + "\nClick: open  -  Right-click: show in folder";
        row.addEventListener("click", () => { if (d.succeeded) d.launch().catch(() => {}); });
        row.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); d.showContainingDirectory().catch(() => {}); });
        list.append(row);
      }
      box.toggleAttribute("has-downloads", shown.length > 0);
    };
    const { Downloads } = ChromeUtils.importESModule("resource://gre/modules/Downloads.sys.mjs");
    const allList = Downloads.getList(Downloads.ALL);
    allList.then(l => l.addView({
      onDownloadAdded(d) { shown.unshift(d); shown.sort((a, b) => b.startTime - a.startTime); draw(); },
      onDownloadChanged() { draw(); },
      onDownloadRemoved(d) { const i = shown.indexOf(d); if (i >= 0) shown.splice(i, 1); draw(); },
    })).catch(e => Components.utils.reportError(e));
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: "Copy URL" at the top of the tab right-click menu (several selected tabs = one URL per line)
try {
  Services.obs.addObserver(win => { try {
    const doc = win.document, menu = doc.getElementById("tabContextMenu");
    if (!menu || doc.getElementById("dusk-copy-url")) return;
    const item = doc.createXULElement("menuitem");
    item.id = "dusk-copy-url";
    item.setAttribute("label", "Copy URL");
    item.setAttribute("accesskey", "U");
    item.addEventListener("command", () => {
      const tabs = win.TabContextMenu.contextTabs || [win.TabContextMenu.contextTab];
      const text = tabs.map(t => t.linkedBrowser.currentURI.displaySpec).join("\n");
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(text);
    });
    menu.prepend(item, doc.createXULElement("menuseparator"));
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: see-through window like other apps (whole-window opacity, works without Windows "Transparency effects"); pref dusk.opacity 30-100
try {
  defaultPref("dusk.opacity", 100); // see-through off (user asked); set dusk.opacity below 100 to bring it back
  const { ctypes } = ChromeUtils.importESModule("resource://gre/modules/ctypes.sys.mjs");
  const u32 = ctypes.open("user32.dll");
  const HWND = ctypes.voidptr_t, LONG_PTR = ctypes.intptr_t;
  const GetWindowLongPtrW = u32.declare("GetWindowLongPtrW", ctypes.winapi_abi, LONG_PTR, HWND, ctypes.int);
  const SetWindowLongPtrW = u32.declare("SetWindowLongPtrW", ctypes.winapi_abi, LONG_PTR, HWND, ctypes.int, LONG_PTR);
  const SetLayeredWindowAttributes = u32.declare("SetLayeredWindowAttributes", ctypes.winapi_abi, ctypes.int32_t, HWND, ctypes.uint32_t, ctypes.uint8_t, ctypes.uint32_t);
  const GWL_EXSTYLE = -20, WS_EX_LAYERED = 0x80000, LWA_ALPHA = 2;
  const ntf = Services.dirsvc.get("ProfD", Ci.nsIFile); ntf.append("chrome"); ntf.append("newtab.html");
  const NEWTAB = Services.io.newFileURI(ntf).spec;
  const apply = win => {
    try {
      const h = win.docShell.treeOwner.QueryInterface(Ci.nsIBaseWindow).nativeHandle;
      const hwnd = ctypes.voidptr_t(ctypes.UInt64(h));
      const cur = win.gBrowser && win.gBrowser.selectedBrowser.currentURI;
      const onNewTab = !cur || cur.spec === NEWTAB || cur.spec === "about:blank" || cur.spec === "about:newtab";
      const pct = onNewTab ? Math.max(30, Math.min(100, Services.prefs.getIntPref("dusk.opacity", 85))) : 100; // see-through only on the new tab page
      const ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
      if (pct === win._duskPct) return; // per window
      win._duskPct = pct;
      if (pct >= 100) { SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ctypes.Int64(Number(ex) & ~WS_EX_LAYERED)); return; }
      SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ctypes.Int64(Number(ex) | WS_EX_LAYERED));
      SetLayeredWindowAttributes(hwnd, 0, Math.round(pct * 2.55), LWA_ALPHA);
    } catch (e) { Components.utils.reportError(e); }
  };
  // 15px rounded window corners: a window region, set only for a real window size (a bad size would hide the window)
  const RECT = new ctypes.StructType("RECT", [{ l: ctypes.int32_t }, { t: ctypes.int32_t }, { r: ctypes.int32_t }, { b: ctypes.int32_t }]);
  const GetWindowRect = u32.declare("GetWindowRect", ctypes.winapi_abi, ctypes.int32_t, HWND, RECT.ptr);
  const SetWindowRgn = u32.declare("SetWindowRgn", ctypes.winapi_abi, ctypes.int32_t, HWND, ctypes.voidptr_t, ctypes.int32_t);
  const CreateRoundRectRgn = ctypes.open("gdi32.dll").declare("CreateRoundRectRgn", ctypes.winapi_abi, ctypes.voidptr_t, ctypes.int32_t, ctypes.int32_t, ctypes.int32_t, ctypes.int32_t, ctypes.int32_t, ctypes.int32_t);
  const DwmSetWindowAttribute = ctypes.open("dwmapi.dll").declare("DwmSetWindowAttribute", ctypes.winapi_abi, ctypes.int32_t, HWND, ctypes.uint32_t, ctypes.voidptr_t, ctypes.uint32_t);
  const GetClientRect = u32.declare("GetClientRect", ctypes.winapi_abi, ctypes.int32_t, HWND, RECT.ptr);
  const ClientToScreen = u32.declare("ClientToScreen", ctypes.winapi_abi, ctypes.int32_t, HWND, RECT.ptr);
  const round = win => {
    try {
      const hwnd = ctypes.voidptr_t(ctypes.UInt64(win.docShell.treeOwner.QueryInterface(Ci.nsIBaseWindow).nativeHandle));
      const r = new RECT();
      const ok = GetWindowRect(hwnd, r.address());
      const w = r.r - r.l, h = r.b - r.t;
      if (!ok || win.windowState !== win.STATE_NORMAL || win.fullScreen || w < 200 || h < 150) { SetWindowRgn(hwnd, ctypes.voidptr_t(0), 1); return; }
      const d = Math.round(30 * win.devicePixelRatio); // diameter = 2 x 15px
      // only the client area: the resize border outside it shows as a grey strip on a see-through window
      const c = new RECT(); GetClientRect(hwnd, c.address());
      const o = new RECT(); o.l = 0; o.t = 0; ClientToScreen(hwnd, o.address()); // POINT = first 8 bytes of RECT
      let x = o.l - r.l, y = o.t - r.t, cw = c.r, ch = c.b;
      if (x === 0) { const b = Math.round(8 * win.devicePixelRatio); x = b; cw -= 2 * b; ch -= b; } // Firefox draws the 8px resize border inside its client area
      SetWindowRgn(hwnd, CreateRoundRectRgn(x, y, x + cw + 1, y + ch + 1, d, d), 1);
      const none = ctypes.uint32_t(0xFFFFFFFE); // DWMWA_COLOR_NONE: no white window border line
      DwmSetWindowAttribute(hwnd, 34, none.address(), 4);
    } catch (e) { Components.utils.reportError(e); }
  };
  Services.obs.addObserver(win => {
    apply(win);
    win.gBrowser.tabContainer.addEventListener("TabSelect", () => apply(win));
    win.gBrowser.addProgressListener({
      QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
      onLocationChange(progress) { if (progress.isTopLevel) apply(win); }
    });
    let t = 0; const later = () => { win.clearTimeout(t); t = win.setTimeout(() => round(win), 50); };
    later();
    win.addEventListener("resize", later);
    win.addEventListener("sizemodechange", later);
  }, "browser-delayed-startup-finished");
  Services.prefs.addObserver("dusk.opacity", () => { for (const w of Services.wm.getEnumerator("navigator:browser")) apply(w); });
} catch (e) { Components.utils.reportError(e); }

// Dusk: small sidebar = the top bar comes back (dots, buttons and the address at the top); wide sidebar = all of it in the sidebar
try {
  Services.obs.addObserver(win => { try {
    const doc = win.document, side = doc.querySelector("sidebar-main"), nav = doc.getElementById("nav-bar");
    if (!side || !nav || !Services.prefs.getBoolPref("sidebar.verticalTabs", false)) return;
    const place = () => {
      const bar = doc.getElementById("dusk-sidebar-bar"), cap = doc.getElementById("dusk-caption"), strip = doc.getElementById("vertical-tabs");
      const small = !side.hasAttribute("expanded");
      doc.documentElement.toggleAttribute("dusk-small", small);
      if (small) {
        if (bar && bar.parentNode !== nav) nav.prepend(bar);
        if (cap && cap.parentNode !== nav) nav.prepend(cap);
      } else {
        if (bar && strip && bar.parentNode === nav) strip.parentNode.prepend(bar);
        if (cap && cap.parentNode === nav) doc.getElementById("browser").appendChild(cap);
      }
      // a strip at the very top of the sidebar (behind the dots) to drag the window by
      let drag = doc.getElementById("dusk-drag");
      if (!drag) { drag = doc.createXULElement("hbox"); drag.id = "dusk-drag"; drag.setAttribute("slot", "tabstrip"); }
      if (strip && strip.parentNode.firstElementChild !== drag) strip.parentNode.prepend(drag);
    };
    new win.MutationObserver(place).observe(side, { attributes: true, attributeFilter: ["expanded"] });
    win.setTimeout(place, 0); // after the sidebar row is built (observers run newest first)
    win.setTimeout(place, 1600); // again once the sidebar row and the dots are built
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: the settings page is chrome:// so it runs with browser rights. Registered at startup, so a restored Settings tab loads too.
try {
  let handle; // unregisters if garbage collected, the observer keeps it alive
  Services.obs.addObserver(() => { try {
    const m = Services.dirsvc.get("ProfD", Ci.nsIFile); m.append("chrome"); m.append("chrome.manifest");
    handle = Cc["@mozilla.org/addons/addon-manager-startup;1"].getService(Ci.amIAddonManagerStartup).registerChrome(Services.io.newFileURI(m), [["content", "dusk", "./"]]);
  } catch (e) { Components.utils.reportError(e); } }, "final-ui-startup");
} catch (e) { Components.utils.reportError(e); }

// Dusk: address bar shortcuts. "yt @name" opens that channel, "yt words" searches; the same for tt, tw and r
try {
  const enc = encodeURIComponent, who = s => enc(s.replace(/^@/, "").replace(/\s+/g, ""));
  const SITES = {
    yt: s => s.startsWith("@") ? "https://www.youtube.com/@" + who(s) : "https://www.youtube.com/results?search_query=" + enc(s),
    tt: s => s.startsWith("@") ? "https://www.tiktok.com/@" + who(s) : "https://www.tiktok.com/search?q=" + enc(s),
    tw: s => "https://www.twitch.tv/" + who(s),
    r: s => "https://www.reddit.com/r/" + who(s.replace(/^r\//, "")),
  };
  Services.obs.addObserver(win => { try {
    const bar = win.gURLBar, orig = bar.handleCommand;
    bar.handleCommand = function (...args) {
      const m = /^(yt|tt|tw|r)\s+(\S.*)$/i.exec(this.value.trim());
      if (!m) return orig.apply(this, args);
      const url = SITES[m[1].toLowerCase()](m[2].trim()), tab = args[0] && args[0].altKey;
      this.view.close(); this.handleRevert(); this.blur();
      win.openTrustedLinkIn(url, tab ? "tab" : "current");
    };
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: user.js is tuned for speed; PCs with 12 GB of RAM or less get the lighter values
try {
  Services.obs.addObserver(() => { try {
    if (Services.sysinfo.getProperty("memsize") > 12 * 1024 ** 3) return;
    for (const [k, v] of [["dom.ipc.processCount", 2], ["dom.ipc.processCount.webIsolated", 1], ["browser.sessionhistory.max_total_viewers", 2],
      ["browser.cache.memory.capacity", 65536], ["media.memory_cache_max_size", 16384], ["image.mem.surfacecache.max_size_kb", 65536]])
      Services.prefs.setIntPref(k, v);
    Services.prefs.setBoolPref("dom.ipc.processPrelaunch.enabled", false);
  } catch (e) { Components.utils.reportError(e); } }, "final-ui-startup");
} catch (e) { Components.utils.reportError(e); }

// Dusk: put back what was chosen on the Settings page (user.js is applied before this and would win otherwise)
try {
  Services.obs.addObserver(() => { try {
    for (const [k, v] of Object.entries(JSON.parse(Services.prefs.getStringPref("dusk.saved", "{}"))))
      Services.prefs[typeof v === "boolean" ? "setBoolPref" : typeof v === "number" ? "setIntPref" : "setStringPref"](k, v);
  } catch (e) { Components.utils.reportError(e); } }, "final-ui-startup");
} catch (e) { Components.utils.reportError(e); }

// Dusk: Settings (bottom of the sidebar, or the top bar with tabs on top): tabs on top like Chrome, and a RAM limit while minimized like Opera GX
try {
  defaultPref("dusk.ramLimitMB", 0); // 0 = off
  defaultPref("dusk.ramLimitOpenMB", 0); // same while the window is open
  const restart = () => Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart);
  // the layout is built at startup, so a switch restarts Dusk. Observers also fire for longer pref names
  // starting with this one (sidebar.verticalTabs.dragToPinPromo...), so check the exact name and that it really changed.
  const startVertical = Services.prefs.getBoolPref("sidebar.verticalTabs", false);
  Services.prefs.addObserver("sidebar.verticalTabs", (subject, topic, name) => {
    if (name === "sidebar.verticalTabs" && Services.prefs.getBoolPref(name, false) !== startVertical) Services.tm.dispatchToMainThread(restart);
  });
  const used = async () => { const i = await ChromeUtils.requestProcInfo(); return [i, ...i.children].reduce((s, p) => s + (p.memory || 0), 0); };
  // minimized: unload background tabs (least recently used first) until Dusk is under the limit
  const trim = async win => {
    const limit = Services.prefs.getIntPref("dusk.ramLimitMB", 0) * 1048576;
    if (!limit) return;
    const tabs = [];
    for (const w of Services.wm.getEnumerator("navigator:browser"))
      for (const t of w.gBrowser.tabs) if (!t.selected && !t.soundPlaying && t.linkedPanel) tabs.push([w, t]);
    tabs.sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);
    // 250 MB: every background tab is unloaded, no measuring (the tab you are on stays)
    const minimized = () => win.windowState === win.STATE_MINIMIZED; // stop if the window comes back mid-way
    while (minimized() && tabs.length && (limit <= 256 * 1048576 || await used() > limit)) {
      for (const [w, t] of tabs.splice(0, 3)) try { w.gBrowser.discardBrowser(t); } catch (e) {}
      await new Promise(r => win.setTimeout(r, 700)); // let the unloaded tabs' processes exit before measuring again
    }
    // still over (always at 250 MB): unload the tab you are on too; a blank tab stands in until the window comes back
    const g = win.gBrowser, cur = g.selectedTab;
    if (!win._duskParked && !cur.soundPlaying && cur.linkedPanel && (limit <= 256 * 1048576 || await used() > limit) && minimized()) {
      const blank = g.addTrustedTab("about:blank", { skipAnimation: true });
      g.selectedTab = blank;
      await new Promise(r => win.setTimeout(r, 300));
      win._duskParked = [cur, blank];
      if (minimized()) try { g.discardBrowser(cur); } catch (e) {} else { g.selectedTab = cur; g.removeTab(blank, { animate: false }); win._duskParked = null; }
    }
    Services.obs.notifyObservers(null, "memory-pressure", "heap-minimize");
    await emptyWorkingSets(); // hand the freed memory back to Windows (Task Manager shows it)
  };
  // window open: over the limit, first drop caches, then unload hidden tabs one by one (oldest first) down to 90% of it;
  // tabs on screen, pinned, playing sound or used in the last minute are never touched
  let trimming = false;
  const trimOpen = async win => {
    const limit = Math.max(Services.prefs.getIntPref("dusk.ramLimitOpenMB", 0), 1024) * 1048576;
    if (trimming || !Services.prefs.getIntPref("dusk.ramLimitOpenMB", 0) || win.windowState === win.STATE_MINIMIZED || await used() <= limit) return;
    trimming = true;
    try {
      const wait = () => new Promise(r => win.setTimeout(r, 700));
      Services.obs.notifyObservers(null, "memory-pressure", "heap-minimize");
      await wait();
      if (await used() <= limit) return;
      const tabs = [...win.gBrowser.tabs].sort((a, b) => a.lastAccessed - b.lastAccessed);
      for (const t of tabs) {
        if (t.selected || t.pinned || t.soundPlaying || !t.linkedPanel || t.linkedBrowser.docShellIsActive || t.lastAccessed > Date.now() - 60e3) continue;
        try { win.gBrowser.discardBrowser(t); } catch (e) { continue; }
        await wait(); await wait(); // give the tab's process time to exit before measuring
        if (await used() <= limit * 0.9) break;
      }
    } finally { trimming = false; }
  };
  const emptyWorkingSets = async () => {
    const { ctypes } = ChromeUtils.importESModule("resource://gre/modules/ctypes.sys.mjs");
    const k = ctypes.open("kernel32.dll");
    try {
      const open = k.declare("OpenProcess", ctypes.winapi_abi, ctypes.voidptr_t, ctypes.uint32_t, ctypes.int32_t, ctypes.uint32_t);
      const empty = k.declare("K32EmptyWorkingSet", ctypes.winapi_abi, ctypes.int32_t, ctypes.voidptr_t);
      const close = k.declare("CloseHandle", ctypes.winapi_abi, ctypes.int32_t, ctypes.voidptr_t);
      const i = await ChromeUtils.requestProcInfo();
      for (const p of [i, ...i.children]) { const h = open(0x0500, 0, p.pid); if (!h.isNull()) { empty(h); close(h); } } // QUERY_INFORMATION | SET_QUOTA
    } finally { k.close(); }
  };
  Services.obs.addObserver(win => { try {
    const run = () => trim(win).catch(e => Components.utils.reportError(e));
    let again = null;
    win.setInterval(() => trimOpen(win).catch(e => Components.utils.reportError(e)), 10000);
    win.addEventListener("sizemodechange", () => {
      if (win.windowState === win.STATE_MINIMIZED) {
        win.setTimeout(run, 1000);
        win.clearInterval(again);
        again = win.setInterval(run, 30000); // pages keep growing in the background: check again while minimized
      } else {
        win.clearInterval(again);
        const parked = win._duskParked; win._duskParked = null;
        if (parked && parked[0].isConnected && parked[1].isConnected) { win.gBrowser.selectedTab = parked[0]; win.gBrowser.removeTab(parked[1], { animate: false }); }
      }
    });
    const doc = win.document, vertical = Services.prefs.getBoolPref("sidebar.verticalTabs", false);
    const pop = doc.createXULElement("menupopup"); pop.id = "dusk-settings-menu";
    // attrs with false are left out: checked="false" still shows a tick
    const item = (label, attrs, cmd) => { const m = doc.createXULElement("menuitem"); m.setAttribute("label", label); for (const k in attrs) if (attrs[k] !== false) m.setAttribute(k, attrs[k]); m.addEventListener("command", cmd); pop.append(m); return m; };
    pop.addEventListener("popupshowing", () => {
      pop.textContent = "";
      item("Horizontal tabs (on top, like Chrome)", { type: "checkbox", checked: !vertical }, () => Services.prefs.setBoolPref("sidebar.verticalTabs", !vertical));
      const head = doc.createXULElement("menuitem"); head.setAttribute("label", "RAM limit when minimized"); head.setAttribute("disabled", "true");
      pop.append(doc.createXULElement("menuseparator"), head);
      const cur = Services.prefs.getIntPref("dusk.ramLimitMB", 0);
      for (const [label, mb] of [["Off", 0], ["250 MB (unloads all tabs)", 250], ["500 MB", 500], ["1 GB", 1024], ["2 GB", 2048], ["4 GB", 4096]])
        item(label, { type: "radio", name: "dusk-ram", checked: cur === mb }, () => Services.prefs.setIntPref("dusk.ramLimitMB", mb));
      pop.append(doc.createXULElement("menuseparator"));
      item("Hide sidebar and top bar: " + Services.prefs.getStringPref("dusk.zenKey", "Ctrl+S") + " (click to change)", {}, record);
      const glance = Services.prefs.getStringPref("dusk.glance", "ctrl");
      const gHead = doc.createXULElement("menuitem"); gHead.setAttribute("label", "Glance (link preview)"); gHead.setAttribute("disabled", "true");
      pop.append(gHead);
      for (const [label, v] of [["Ctrl+click a link", "ctrl"], ["Shift+click a link", "shift"], ["Off", "off"]])
        item(label, { type: "radio", name: "dusk-glance", checked: glance === v }, () => Services.prefs.setStringPref("dusk.glance", v));
      // language the Translate button translates into (Firefox picks the most recent target language first)
      const TR = "browser.translations.mostRecentTargetLanguages";
      const now = Services.prefs.getStringPref(TR, "").split(",").filter(Boolean).pop() || "";
      const LANGS = [["English", "en"], ["Hungarian", "hu"], ["German", "de"], ["French", "fr"], ["Spanish", "es"], ["Italian", "it"], ["Portuguese", "pt"], ["Dutch", "nl"], ["Polish", "pl"], ["Romanian", "ro"], ["Czech", "cs"], ["Slovak", "sk"], ["Croatian", "hr"], ["Serbian", "sr"], ["Turkish", "tr"], ["Russian", "ru"], ["Ukrainian", "uk"], ["Swedish", "sv"], ["Danish", "da"], ["Norwegian", "nb"], ["Finnish", "fi"], ["Greek", "el"], ["Arabic", "ar"], ["Hebrew", "he"], ["Hindi", "hi"], ["Japanese", "ja"], ["Korean", "ko"], ["Chinese", "zh"]];
      // a second small menu (a nested submenu would not open in this window)
      item("Translate pages to: " + ((LANGS.find(l => l[1] === now) || [])[0] || "automatic") + " (click to change)", {}, () => {
        const lp = doc.createXULElement("menupopup"); doc.getElementById("mainPopupSet").append(lp);
        for (const [label, code] of LANGS) {
          const m = doc.createXULElement("menuitem"); m.setAttribute("label", label); m.setAttribute("type", "radio"); m.setAttribute("name", "dusk-trlang");
          if (now === code) m.setAttribute("checked", "true");
          m.addEventListener("command", () => Services.prefs.setStringPref(TR, code));
          lp.append(m);
        }
        lp.addEventListener("popuphidden", () => lp.remove());
        win.setTimeout(() => lp.openPopup(doc.getElementById("dusk-settings-button") || doc.querySelector(".dusk-settings"), "before_start"), 50);
      });
    });
    // the next key pressed becomes the hide-sidebar shortcut
    const record = () => {
      const tip = doc.createElementNS("http://www.w3.org/1999/xhtml", "div"); tip.id = "dusk-key-tip";
      tip.textContent = "Press the new shortcut for hiding the sidebar and top bar (Esc = cancel)";
      doc.getElementById("browser").append(tip);
      win._duskRecording = true;
      const on = e => {
        if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation();
        win.removeEventListener("keydown", on, true); tip.remove(); win._duskRecording = false;
        if (e.key !== "Escape") Services.prefs.setStringPref("dusk.zenKey", [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.key.length === 1 ? e.key.toUpperCase() : e.key].filter(Boolean).join("+"));
      };
      win.addEventListener("keydown", on, true);
    };
    // Settings open as a real tab: a page from the profile chrome folder (it runs with full rights, so it can change prefs)
    const openSettings = () => {
      const url = "chrome://dusk/content/dusk-settings.xhtml";
      const have = win.gBrowser.tabs.find(t => t.linkedBrowser.currentURI.spec.split("#")[0] === url);
      if (have) win.gBrowser.selectedTab = have; else win.openTrustedLinkIn(url, "tab");
    };
    doc.getElementById("mainPopupSet").append(pop);
    win.setTimeout(() => { try { // after the downloads row is built (observers run newest first)
    let btn;
    if (vertical) {
      const bar = doc.querySelector("#dusk-downloads .dusk-dl-bar");
      if (!bar) return;
      btn = doc.createElementNS("http://www.w3.org/1999/xhtml", "button");
      btn.className = "dusk-dl-button dusk-settings"; btn.textContent = "Settings"; btn.title = "Dusk settings";
      bar.append(btn);
      btn.addEventListener("click", openSettings);
    } else {
      // horizontal tabs: + (new tab) in the top left corner, red/yellow/green dots in the top right
      doc.documentElement.setAttribute("dusk-horizontal", "true");
      const cap = doc.querySelector("#TabsToolbar .titlebar-buttonbox-container");
      if (cap) cap.id = "dusk-caption";
      const tabs = doc.getElementById("tabbrowser-tabs");
      if (tabs && !doc.getElementById("dusk-newtab")) {
        const plus = doc.createXULElement("toolbarbutton");
        plus.id = "dusk-newtab"; plus.className = "toolbarbutton-1"; plus.setAttribute("tooltiptext", "New tab (Ctrl+T)");
        plus.addEventListener("command", () => win.BrowserCommands.openTab());
        tabs.before(plus);
      }
      btn = doc.createXULElement("toolbarbutton");
      btn.id = "dusk-settings-button"; btn.className = "toolbarbutton-1"; btn.setAttribute("tooltiptext", "Dusk settings");
      doc.getElementById("nav-bar-customization-target").append(btn);
      btn.addEventListener("command", openSettings);
    }
    } catch (e) { Components.utils.reportError(e); } }, 0);
  } catch (e) { Components.utils.reportError(e); } }, "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: workspaces (like Vivaldi) - each workspace has its own tabs. The row above the shortcuts switches between them,
// "+ New workspace" above Downloads adds one, right-click a workspace to rename or delete it. Pinned tabs show in every workspace.
try {
  defaultPref("dusk.workspaces", "[]");
  defaultPref("dusk.workspace", "");
  let SessionStore; // imported when the first window is set up
  const list = () => { try { return JSON.parse(Services.prefs.getStringPref("dusk.workspaces", "[]")); } catch (e) { return []; } };
  const save = l => Services.prefs.setStringPref("dusk.workspaces", JSON.stringify(l));
  const cur = () => Services.prefs.getStringPref("dusk.workspace", "");
  const newId = () => Math.random().toString(36).slice(2, 10);
  const setup = win => {
    SessionStore ||= ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/SessionStore.sys.mjs").SessionStore;
    const doc = win.document, gB = win.gBrowser, strip = doc.getElementById("vertical-tabs"), dl = doc.getElementById("dusk-downloads");
    if (!strip || !dl || !Services.prefs.getBoolPref("sidebar.verticalTabs", false)) return;
    const H = "http://www.w3.org/1999/xhtml", el = (t, c) => { const e = doc.createElementNS(H, t); if (c) e.className = c; return e; };
    // a tab without a workspace (older tabs) belongs to the first one
    const wsOf = t => SessionStore.getCustomTabValue(t, "duskWs") || (list()[0] || {}).id || "";
    const row = el("div"); row.id = "dusk-workspaces"; row.setAttribute("slot", "tabstrip");
    (doc.getElementById("dusk-url") || doc.getElementById("dusk-shortcuts") || strip).before(row); // above the address and the shortcuts
    const add = el("button", "dusk-dl-button dusk-ws-add"); add.textContent = "New workspace"; add.title = "Make a new workspace";
    dl.insertBefore(add, dl.querySelector(".dusk-dl-bar"));

    const draw = () => {
      const ws = list(); row.textContent = ""; row.hidden = !ws.length;
      for (const w of ws) {
        const b = el("button", "dusk-ws" + (w.id === cur() ? " on" : ""));
        b.textContent = w.name; b.dataset.letter = w.name.slice(0, 1).toUpperCase(); b.title = w.name + "\nRight-click: rename or delete";
        b.addEventListener("click", () => apply(w.id));
        b.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); target = w; pop.openPopupAtScreen(e.screenX, e.screenY, true); });
        row.append(b);
      }
    };
    // show the workspace's tabs, hide the others (a workspace with no tabs gets a new tab)
    const apply = id => {
      const ws = list();
      if (!ws.length) { for (const t of gB.tabs) if (t.hidden) gB.showTab(t); draw(); return; }
      if (!ws.some(w => w.id === id)) id = ws[0].id;
      Services.prefs.setStringPref("dusk.workspace", id);
      let mine = [...gB.tabs].filter(t => !t.pinned && !t.closing && wsOf(t) === id);
      for (const t of mine) gB.showTab(t);
      if (!mine.length) { win.BrowserCommands.openTab(); mine = [gB.selectedTab]; }
      if (!gB.selectedTab.pinned && !mine.includes(gB.selectedTab)) gB.selectedTab = mine.reduce((a, b) => (b.lastAccessed > a.lastAccessed ? b : a));
      for (const t of gB.tabs) if (!t.pinned && !mine.includes(t) && !t.selected) gB.hideTab(t);
      draw();
    };
    const pop = doc.createXULElement("menupopup"); doc.getElementById("mainPopupSet").append(pop);
    let target = null;
    const mi = (label, fn) => { const m = doc.createXULElement("menuitem"); m.setAttribute("label", label); m.addEventListener("command", fn); pop.append(m); };
    const ask = (title, value) => { const r = { value }; return Services.prompt.prompt(win, title, "Name:", r, null, {}) && r.value.trim() ? r.value.trim().slice(0, 30) : null; };
    mi("Rename", () => {
      const name = ask("Rename workspace", target.name); if (!name) return;
      const ws = list(), w = ws.find(x => x.id === target.id); if (w) { w.name = name; save(ws); draw(); }
    });
    mi("Delete (its tabs move to another workspace)", () => {
      let ws = list().filter(w => w.id !== target.id);
      const to = ws[0];
      for (const t of gB.tabs) if (wsOf(t) === target.id) SessionStore.setCustomTabValue(t, "duskWs", to ? to.id : "");
      const next = cur() === target.id ? (to ? to.id : "") : cur();
      if (ws.length < 2) ws = []; // one workspace left = back to no workspaces
      save(ws); apply(next);
    });
    add.addEventListener("click", () => {
      const name = ask("New workspace", ""); if (!name) return;
      const ws = list();
      if (!ws.length) { // the tabs you already have become "Main"
        const main = { id: newId(), name: "Main" }; ws.push(main);
        for (const t of gB.tabs) if (!t.pinned) SessionStore.setCustomTabValue(t, "duskWs", main.id);
      }
      const n = { id: newId(), name }; ws.push(n); save(ws); apply(n.id);
    });

    let ready = false; // tabs restored from the last session keep their own workspace
    gB.tabContainer.addEventListener("TabOpen", e => {
      if (ready && list().length && !SessionStore.getCustomTabValue(e.target, "duskWs")) SessionStore.setCustomTabValue(e.target, "duskWs", cur());
    });
    gB.tabContainer.addEventListener("TabSelect", e => { // e.g. picked from the tab list or a link from another workspace
      const t = e.target;
      if (ready && list().length && !t.pinned && wsOf(t) !== cur()) apply(wsOf(t));
    });
    gB.tabContainer.addEventListener("TabClose", e => { // closing the workspace's last tab: open a fresh one instead of jumping to another workspace
      const t = e.target;
      if (!ready || !list().length || t.pinned) return;
      if (![...gB.tabs].some(x => x !== t && !x.pinned && !x.hidden && !x.closing)) win.BrowserCommands.openTab();
    });
    SessionStore.promiseAllWindowsRestored.then(() => { ready = true; apply(cur()); });
  };
  Services.obs.addObserver(win => win.setTimeout(() => { try { setup(win); } catch (e) { Components.utils.reportError(e); } }, 0), "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }

// Dusk: Translate button - whole-page translation with Firefox's built-in offline translator (language packs download once, then nothing leaves your PC)
try {
  Services.obs.addObserver(win => win.setTimeout(() => { try {
    const doc = win.document;
    if (doc.getElementById("dusk-translate-button")) return;
    const btn = doc.createXULElement("toolbarbutton");
    btn.id = "dusk-translate-button"; btn.className = "toolbarbutton-1"; btn.setAttribute("tooltiptext", "Translate this page");
    btn.addEventListener("click", e => { // the panel anchors to its own (hidden) urlbar button unless told to use this one
      if (e.button !== 0) return;
      const P = win.FullPageTranslationsPanel; P.buttonElements.button = btn;
      P.open(e).catch(err => Components.utils.reportError(err));
    });
    const bar = doc.getElementById("dusk-sidebar-bar");
    if (bar) bar.append(btn); else doc.getElementById("nav-bar-customization-target").append(btn);
  } catch (e) { Components.utils.reportError(e); } }, 2200), "browser-delayed-startup-finished");
} catch (e) { Components.utils.reportError(e); }
