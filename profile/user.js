// LiteFox: minimal LibreWolf. Edit here, restart to apply.

// Use chrome/userChrome.css
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);

// Vertical tabs sidebar: always shown; the top button switches small / wide
user_pref("sidebar.revamp", true);
// sidebar.verticalTabs: default set in engine/dusk.cfg so switching to horizontal tabs sticks
user_pref("sidebar.visibility", "always-show");
user_pref("sidebar.expandOnHover", false);
user_pref("sidebar.main.tools", "history");
user_pref("sidebar.position_start", true);

// One thin top bar: back, forward, reload, address, extensions
user_pref("browser.uiCustomization.state", "{\"placements\":{\"widget-overflow-fixed-list\":[],\"unified-extensions-area\":[],\"nav-bar\":[\"back-button\",\"forward-button\",\"stop-reload-button\",\"urlbar-container\",\"unified-extensions-button\",\"litefox-ubo-toggle\",\"firefoxlite-profiles-button\",\"litefox-find-button\"],\"toolbar-menubar\":[\"menubar-items\"],\"TabsToolbar\":[],\"vertical-tabs\":[\"tabbrowser-tabs\"],\"PersonalToolbar\":[]},\"seen\":[],\"dirtyAreaCache\":[],\"currentVersion\":23,\"newElementCount\":0}");
user_pref("browser.toolbars.bookmarks.visibility", "never");
user_pref("browser.compactmode.show", true);
user_pref("browser.uidensity", 1);

// Nothing pops up until you type
user_pref("browser.urlbar.suggest.topsites", false);
user_pref("browser.urlbar.suggest.recentsearches", false);
user_pref("browser.urlbar.suggest.trending", false);
user_pref("browser.urlbar.suggest.quickactions", false);
user_pref("browser.urlbar.suggest.engines", false);
user_pref("browser.urlbar.suggest.clipboard", false);
user_pref("browser.urlbar.trimURLs", true);
user_pref("browser.urlbar.shortcuts.bookmarks", false);
user_pref("browser.urlbar.shortcuts.tabs", false);
user_pref("browser.urlbar.shortcuts.history", false);
user_pref("browser.urlbar.shortcuts.actions", false);

// Blank start and new tab, no first-run screens or tips
user_pref("browser.startup.page", 3);
user_pref("browser.startup.homepage", "about:blank");
user_pref("browser.newtabpage.enabled", true);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.tabs.firefox-view", false);
user_pref("browser.ml.enable", false);
user_pref("browser.ml.chat.enabled", false);
user_pref("extensions.pocket.enabled", false);
user_pref("browser.translations.automaticallyPopup", false);
user_pref("browser.tabs.tabmanager.enabled", false);
user_pref("browser.tabs.hoverPreview.enabled", false);
user_pref("browser.download.alwaysOpenPanel", false);
user_pref("browser.tabs.warnOnClose", false);

// Lower RAM (site isolation stays on)
user_pref("dom.ipc.processCount", 2);
user_pref("browser.tabs.unloadOnLowMemory", true);
user_pref("browser.sessionhistory.max_total_viewers", 0);
user_pref("browser.cache.memory.capacity", 65536);
user_pref("browser.preferences.defaultPerformanceSettings.enabled", false);
user_pref("layers.acceleration.disabled", false);

// Never save passwords or form data; no prompts
user_pref("signon.rememberSignons", false);
user_pref("signon.autofillForms", false);
user_pref("signon.generation.enabled", false);
user_pref("signon.formlessCapture.enabled", false);
user_pref("signon.management.page.breach-alerts.enabled", false);
user_pref("browser.formfill.enable", false);
user_pref("extensions.formautofill.addresses.enabled", false);
user_pref("extensions.formautofill.creditCards.enabled", false);

// Keep site logins (cookies) across restarts; wipe cache and downloads list on close
user_pref("privacy.sanitize.sanitizeOnShutdown", true);
user_pref("privacy.clearOnShutdown_v2.cookiesAndStorage", false);
user_pref("privacy.clearOnShutdown.cookies", false);
user_pref("privacy.clearOnShutdown.offlineApps", false);
user_pref("privacy.clearOnShutdown_v2.cache", true);
user_pref("privacy.clearOnShutdown_v2.formdata", true);
user_pref("privacy.clearOnShutdown_v2.downloads", true);
user_pref("privacy.clearOnShutdown_v2.siteSettings", false);
// History stays off instead of wiped: wiping it would also wipe the saved tabs
user_pref("privacy.clearOnShutdown_v2.browsingHistoryAndDownloads", true);
user_pref("privacy.clearOnShutdown_v2.historyFormDataAndDownloads", true);
user_pref("privacy.clearOnShutdown.history", true);
user_pref("privacy.clearOnShutdown.sessions", false);
user_pref("places.history.enabled", false);
user_pref("browser.privatebrowsing.autostart", false);

// Reopen your tabs on a normal relaunch; after a crash or blue screen ask first
user_pref("browser.sessionstore.resume_from_crash", true);
user_pref("browser.sessionstore.max_resumed_crashes", 0);
user_pref("browser.sessionstore.interval", 5000);

// No proxy (.onion support removed); these reset the old Tor settings on updated installs
user_pref("network.proxy.type", 0);
user_pref("network.proxy.autoconfig_url", "");
user_pref("network.dns.blockDotOnion", true);

// ===== Max RAM / speed tuning =====
// Fewer processes, no spare process waiting in the background
user_pref("dom.ipc.processCount", 1);
user_pref("dom.ipc.processCount.webIsolated", 1);
user_pref("dom.ipc.processPrelaunch.enabled", false);
user_pref("browser.newtab.preload", false);
user_pref("browser.startup.preXulSkeletonUI", false);
// Sleep background tabs early and often
user_pref("browser.tabs.unloadOnLowMemory", true);
user_pref("browser.low_commit_space_threshold_percent", 40);
user_pref("browser.tabs.min_inactive_duration_before_unload", 300000);
// Small memory caches
user_pref("browser.cache.memory.capacity", 32768);
user_pref("browser.cache.memory.max_entry_size", 2048);
user_pref("media.memory_cache_max_size", 16384);
user_pref("image.cache.size", 5242880);
user_pref("image.mem.surfacecache.max_size_kb", 262144);
user_pref("browser.sessionhistory.max_entries", 10);
user_pref("browser.sessionstore.max_tabs_undo", 5);
user_pref("javascript.options.mem.gc_incremental_slice_ms", 5);
// No background guessing or prefetching
user_pref("network.prefetch-next", false);
user_pref("network.dns.disablePrefetch", true);
user_pref("network.predictor.enabled", false);
user_pref("network.http.speculative-parallel-limit", 0);
user_pref("browser.places.speculativeConnect.enabled", false);
user_pref("browser.urlbar.speculativeConnect.enabled", false);
// Zen feel: smooth animations; paint right away, GPU rendering
user_pref("toolkit.cosmeticAnimations.enabled", true);
user_pref("ui.prefersReducedMotion", 0);
user_pref("nglayout.initialpaint.delay", 0);
user_pref("nglayout.initialpaint.delay_in_oopif", 0);
user_pref("gfx.webrender.all", true);
user_pref("media.hardware-video-decoding.enabled", true);
// Skip unused features that cost memory
user_pref("accessibility.force_disabled", 1);
user_pref("extensions.screenshots.disabled", true);
user_pref("browser.tabs.groups.enabled", true); // Zen-style tab folders
// Site isolation off: all sites share one process (big RAM saving, weaker isolation)
user_pref("fission.autostart", false);

// Extra privacy (prefs only, no extra RAM)
user_pref("dom.security.https_only_mode", true);
user_pref("privacy.globalprivacycontrol.enabled", true);
user_pref("media.peerconnection.ice.no_host", true);
user_pref("browser.send_pings", false);
user_pref("geo.enabled", false);
user_pref("dom.battery.enabled", false);
user_pref("network.http.speculative-parallel-limit", 0);
user_pref("browser.places.speculativeConnect.enabled", false);
user_pref("browser.urlbar.speculativeConnect.enabled", false);
user_pref("network.IDN_show_punycode", true);
user_pref("privacy.trackingprotection.enabled", true);
user_pref("privacy.trackingprotection.socialtracking.enabled", true);
user_pref("privacy.query_stripping.enabled", true);

// Block trackers automatically (strict Enhanced Tracking Protection)
user_pref("browser.contentblocking.category", "strict");
user_pref("privacy.trackingprotection.pbmode.enabled", true);
user_pref("privacy.trackingprotection.cryptomining.enabled", true);
user_pref("privacy.trackingprotection.fingerprinting.enabled", true);
user_pref("privacy.trackingprotection.emailtracking.enabled", true);
user_pref("network.cookie.cookieBehavior", 5);
user_pref("privacy.userContext.enabled", true);

// Nothing leaves the PC: no telemetry, reports, sync or crash uploads
user_pref("datareporting.healthreport.uploadEnabled", false);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.enabled", false);
user_pref("toolkit.telemetry.unified", false);
user_pref("toolkit.telemetry.archive.enabled", false);
user_pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false);
user_pref("breakpad.reportURL", "");
user_pref("identity.fxaccounts.enabled", false);
user_pref("browser.discovery.enabled", false);
user_pref("app.shield.optoutstudies.enabled", false);
user_pref("app.normandy.enabled", false);
user_pref("browser.ping-centre.telemetry", false);
user_pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
user_pref("browser.newtabpage.activity-stream.telemetry", false);

// Less idle RAM
user_pref("layers.gpu-process.enabled", false);
user_pref("browser.translations.enable", false);
user_pref("browser.translations.automaticallyPopup", false);
user_pref("browser.tabs.groups.smart.enabled", false);
user_pref("browser.urlbar.quicksuggest.enabled", false);
user_pref("extensions.pocket.enabled", false);
user_pref("browser.sessionstore.max_tabs_undo", 5);
user_pref("browser.sessionstore.max_windows_undo", 1);
user_pref("browser.tabs.unloadOnLowMemory", true);
user_pref("javascript.options.mem.gc_incremental_slice_ms", 5);
user_pref("image.mem.surfacecache.max_size_kb", 65536);

// Speed: faster page loads and tab opening
user_pref("browser.tabs.remote.separateFileUriProcess", false);  // Dusk start page shares the web process
user_pref("network.http.max-persistent-connections-per-server", 10);
user_pref("network.http.max-urgent-start-excessive-connections-per-host", 5);
user_pref("network.http.pacing.requests.enabled", false);
user_pref("network.dnsCacheEntries", 1000);
user_pref("network.dnsCacheExpiration", 3600);
user_pref("network.ssl_tokens_cache_capacity", 10240);
user_pref("content.notify.interval", 100000);
user_pref("gfx.canvas.accelerated", true);
user_pref("browser.sessionstore.restore_on_demand", true);
user_pref("browser.sessionstore.restore_tabs_lazily", true);
user_pref("browser.sessionhistory.max_entries", 15);
user_pref("extensions.formautofill.addresses.supported", "off");
user_pref("extensions.formautofill.creditCards.supported", "off");
user_pref("browser.ipProtection.enabled", false);
user_pref("extensions.webextensions.remote", false);  // built-in add-ons run in the main process: one process less

// Sidebar always starts as the narrow icon column (never the wide expanded launcher)

// Zen-style split view (two tabs side by side: right-click a tab > Add Split View)
user_pref("browser.tabs.splitView.enabled", true);

// Dusk: no browsing data kept (history off, cleared on exit; cookies/logins stay)
user_pref("places.history.enabled", false);
user_pref("browser.formfill.enable", false);
user_pref("browser.urlbar.suggest.history", false);

// Dusk: no Windows backdrop (with Transparency effects off it is a grey frame around the rounded window)
user_pref("widget.windows.mica", false);
user_pref("widget.windows.mica.popups", 0);
user_pref("widget.windows.mica.toplevel-backdrop", 0);
user_pref("browser.tabs.allow_transparent_browser", true);
user_pref("browser.tabs.inTitlebar", 1);
