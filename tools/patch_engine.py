"""Turn a fresh LibreWolf engine folder into the Dusk engine.

Usage: python -I patch_engine.py <engine_dir>
Re-applies everything Dusk changes inside the engine; files come from this tools folder.
"""
import json, os, shutil, subprocess, sys, zipfile

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)

OMNI_STRINGS = {  # archive -> en-US files where "LibreWolf" becomes "Dusk"
    "omni.ja": [r"chrome\en-US\locale\en-US\global\appstrings.properties",
                r"localization\en-US\toolkit\about\aboutLibreWolf.ftl"],
    r"browser\omni.ja": [r"chrome\en-US\locale\branding\brand.dtd",
                         r"chrome\en-US\locale\branding\brand.properties",
                         r"chrome\en-US\locale\browser\appstrings.properties",
                         r"localization\en-US\branding\brand.ftl",
                         r"localization\en-US\browser\aboutDialog.ftl",
                         r"localization\en-US\browser\preferences\preferences.ftl"],
}


def zip_update(ja, changes):
    """Rewrite archive ja with members replaced/added from changes {name: bytes or callable(old bytes)->bytes}."""
    tmp = ja + ".new"
    with zipfile.ZipFile(ja) as src, zipfile.ZipFile(tmp, "w") as dst:
        seen = set()
        for info in src.infolist():
            data = src.read(info)
            if info.filename in changes:
                c = changes[info.filename]
                data = c(data) if callable(c) else c
                seen.add(info.filename)
            dst.writestr(info, data, compress_type=info.compress_type)
        for name, c in changes.items():
            if name not in seen and not callable(c):
                dst.writestr(name, c, compress_type=zipfile.ZIP_STORED)
    os.replace(tmp, ja)


def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)


def patch(engine):
    assert os.path.isfile(os.path.join(engine, "librewolf.exe")), "not an engine folder"

    # 1. Dusk code appended to LibreWolf's own autoconfig
    cfg = os.path.join(engine, "librewolf.cfg")
    base = open(cfg, encoding="utf-8").read()
    assert "Dusk: profile button" not in base, "engine already patched"
    extra = open(os.path.join(TOOLS, "dusk.cfg.js"), encoding="utf-8").read()
    open(cfg, "w", encoding="utf-8", newline="").write(base.rstrip("\n") + "\n\n" + extra)

    # 2. Plain files (sandbox-off pref, icons, tiles)
    overlay = os.path.join(TOOLS, "overlay")
    for dirpath, _, files in os.walk(overlay):
        for f in files:
            src = os.path.join(dirpath, f)
            dst = os.path.join(engine, os.path.relpath(src, overlay))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)

    # 3. Dusk policies on top of LibreWolf's
    pol_path = os.path.join(engine, "distribution", "policies.json")
    pol = json.load(open(pol_path, encoding="utf-8"))
    pol["policies"].update(json.load(open(os.path.join(TOOLS, "policies-dusk.json"), encoding="utf-8")))
    json.dump(pol, open(pol_path, "w", encoding="utf-8", newline=""), indent=2)

    # 4. Logo inside browser/omni.ja
    brand = os.path.join(TOOLS, "omni-branding")
    logo = {}
    for dirpath, _, files in os.walk(brand):
        for f in files:
            full = os.path.join(dirpath, f)
            logo[os.path.relpath(full, brand).replace("\\", "/")] = open(full, "rb").read()
    zip_update(os.path.join(engine, "browser", "omni.ja"), logo)

    # 5. Name: LibreWolf -> Dusk in the en-US strings (a file missing in a new version is skipped)
    rename = lambda b: b.decode("utf-8").replace("LibreWolf", "Dusk").encode("utf-8")
    for archive, members in OMNI_STRINGS.items():
        zip_update(os.path.join(engine, archive), {m.replace("\\", "/"): rename for m in members})

    # about:support reads the name compiled into the exe (LibreWolf)
    zip_update(os.path.join(engine, "omni.ja"), {"modules/Troubleshoot.sys.mjs":
        lambda b: b.replace(b"name: Services.appinfo.name,", b'name: "Dusk",')})

    # 6. exe icon and the name in its version info
    exe = os.path.join(engine, "librewolf.exe")
    run(os.path.join(TOOLS, "SetIcon.exe"), exe, os.path.join(ROOT, "Dusk.ico"))
    data = bytearray(open(exe, "rb").read())
    start = data.rfind("VS_VERSION_INFO".encode("utf-16-le"))  # the resource copy is the last one
    assert start > 0, "no version info"
    old, new = "LibreWolf".encode("utf-16-le"), ("Dusk" + "\0" * 5).encode("utf-16-le")
    end, n = start + 4096, 0
    i = data.find(old, start, end)
    while i != -1:
        data[i:i + len(old)] = new
        n += 1
        i = data.find(old, i + len(new), end)
    open(exe, "wb").write(data)
    # 7. File names: librewolf.exe/.cfg -> dusk (taskbar and Task Manager show Dusk)
    os.replace(exe, os.path.join(engine, "dusk.exe"))
    os.replace(cfg, os.path.join(engine, "dusk.cfg"))
    print(f"engine patched (version-info names replaced: {n})")


if __name__ == "__main__":
    patch(sys.argv[1])
