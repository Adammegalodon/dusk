# Dusk

A light, dark browser for Windows, built on the Firefox engine (via [LibreWolf](https://librewolf.net)).

**Download:** https://adammegalodon.github.io/dusk/

- Vertical tabs in a slim black sidebar, with site shortcuts and downloads
- Built-in ad blocker (no extension needed)
- No browsing history kept, passwords never saved
- Tuned for low memory use
- Updates itself from this repo's `latest` release

## How it is built

Dusk is not a fork of the Firefox source. It is a LibreWolf engine plus Dusk's own layer on top:

| Path | What it is |
|---|---|
| `tools/dusk.cfg.js` | Dusk's browser code (autoconfig): sidebar, shortcuts, downloads, ad blocker, updates, window look |
| `tools/patch_engine.py` | Turns a fresh LibreWolf engine folder into the Dusk engine (cfg, policies, branding, icon, version info) |
| `tools/policies-dusk.json` | Browser policies (no password saving, search engine, ...) |
| `tools/overlay/`, `tools/omni-branding/` | Logo and branding files |
| `tools/Dusk.cs` | The launcher (`Dusk.exe`): starts the browser, registers it with Windows, installs updates |
| `profile/user.js`, `profile/chrome/` | Settings, the look (`userChrome.css`) and the new tab page |
| `make-update.ps1` | Packs a build and publishes it as the `latest` release |
| `update-engine.ps1` | Upgrades to the newest LibreWolf engine and publishes it |
| `docs/` | The download website (GitHub Pages) |

Build the launcher with the .NET Framework compiler:

```
csc -target:winexe -out:Dusk.exe -win32icon:Dusk.ico -win32manifest:tools\Dusk.manifest -r:System.IO.Compression.dll -r:System.IO.Compression.FileSystem.dll -r:System.Windows.Forms.dll -r:Microsoft.CSharp.dll tools\Dusk.cs tools\AssemblyInfo.cs
```

## License

Dusk's own code is released under the [Mozilla Public License 2.0](LICENSE).
The browser engine is LibreWolf / Firefox, under their own licenses. Dusk is not affiliated with Mozilla or LibreWolf.
