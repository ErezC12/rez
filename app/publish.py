"""Publishes Rez on GitHub (github.com/ErezC12/rez) for friends and family.

    python -I app\\publish.py              # prepare: clean copy + release files + privacy check
    python -I app\\publish.py --release    # also commit, push and create the GitHub release

Only the app's own code goes out. Never published: the signing key and its
password, settings (home-PC code), cookies, the songs, the bin\\ tools and the old
shared app key. A privacy scan stops everything if any of those leak in.
Phones with Rez look at the latest GitHub release and offer the update by themselves.
"""
import glob
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))           # ...\app
ROOT = os.path.dirname(HERE)                                # ...\YouTube Downloader
OUT = os.path.join(ROOT, "_publish")
REPO_DIR = os.path.join(OUT, "repo")
ASSETS = os.path.join(OUT, "release")
REPO = "ErezC12/rez"
GH = shutil.which("gh") or r"C:\Program Files\GitHub CLI\gh.exe"

# what the public repository holds (paths relative to ROOT)
PUBLIC = ["Rez.cmd", "app/server.py", "app/version.json", "app/pick_folder.ps1", "app/rez-setup.cmd",
          "app/build_phone_installer.py", "app/publish.py",
          "app/android/AndroidManifest.xml", "app/android/build_apk.py"]
PUBLIC_DIRS = ["app/web", "app/android/src", "app/android/res"]

README = """# Rez 🌲

**Rez** – אפליקציית מוזיקה ביתית: מחפשים שיר, לוחצים *הורד*, והוא נשמר אצלכם בטלפון –
עם שם, שנה, ז'אנר ועטיפה. בלי פרסומות, בלי מנוי, עובד גם בלי אינטרנט.

## התקנה באנדרואיד (פעם אחת, ~10 דקות)
1. מתקינים את **F-Droid** מ-https://f-droid.org ובתוכו את **Termux**.
2. ב-Termux מריצים:
   ```
   termux-setup-storage
   curl -L -o rez-install.sh https://github.com/{repo}/releases/latest/download/rez-install.sh && bash rez-install.sh
   ```
3. מורידים ומתקינים את האפליקציה: https://github.com/{repo}/releases/latest/download/Rez.apk
4. פותחים את **Rez** ומאשרים את ההרשאות. זהו!

עדכונים מגיעים לבד – Rez מודיע כשיש גרסה חדשה.

## Windows
מורידים את **Rez-Setup.cmd** ולוחצים עליו פעמיים – הוא מתקין הכל לבד (Python, yt-dlp, ffmpeg) ויוצר קיצור דרך על שולחן העבודה:
https://github.com/{repo}/releases/latest/download/Rez-Setup.cmd

או: מקש Windows+R, מדביקים ולוחצים Enter:
```
powershell -ExecutionPolicy Bypass -c "irm https://github.com/{repo}/releases/latest/download/rez-setup.ps1 | iex"
```
השירים נשמרים בתיקייה Music ← Rez, ו-Rez מתעדכן לבד.

---
Rez is a personal music app: search for a song, download it and keep it on your
phone with proper title, year, genre and cover art. Android (via Termux) and Windows.
Use it only for music you have the right to download.
"""

GITIGNORE = """__pycache__/
*.pyc
app/android/build/
*.keystore
*.jks
keystore-password.txt
app_secret.txt
settings.json
cookies.txt
bin/
"""


def say(*a):
    print(*a, flush=True)


def version():
    with open(os.path.join(HERE, "version.json"), encoding="utf-8") as f:
        return json.load(f)


def export():
    """Fresh copy of the public files into the repo folder (keeps its .git)."""
    os.makedirs(REPO_DIR, exist_ok=True)
    for name in os.listdir(REPO_DIR):
        if name != ".git":
            p = os.path.join(REPO_DIR, name)
            shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
    files = list(PUBLIC)
    for d in PUBLIC_DIRS:
        for p in glob.glob(os.path.join(ROOT, *d.split("/"), "**", "*"), recursive=True):
            if os.path.isfile(p) and "__pycache__" not in p:
                files.append(os.path.relpath(p, ROOT).replace(os.sep, "/"))
    for rel in files:
        dst = os.path.join(REPO_DIR, *rel.split("/"))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(ROOT, *rel.split("/")), dst)
    with open(os.path.join(REPO_DIR, "README.md"), "w", encoding="utf-8", newline="\n") as f:
        f.write(README.replace("{repo}", REPO))
    with open(os.path.join(REPO_DIR, ".gitignore"), "w", encoding="utf-8", newline="\n") as f:
        f.write(GITIGNORE)
    return files


def build_assets():
    """rez-bundle.tar.gz (what phones update from), Rez.apk and rez-install.sh."""
    shutil.rmtree(ASSETS, ignore_errors=True)
    os.makedirs(ASSETS)
    apk = os.path.join(HERE, "android", "build", "niggun.apk")
    if not os.path.isfile(apk):
        sys.exit("APK missing – run: python -I app\\android\\build_apk.py")
    web = os.path.join(HERE, "web")
    with tarfile.open(os.path.join(ASSETS, "rez-bundle.tar.gz"), "w:gz") as tar:
        for rel in ["app/server.py", "app/version.json", "app/pick_folder.ps1"] + \
                   ["app/web/" + f for f in sorted(os.listdir(web))]:
            tar.add(os.path.join(ROOT, *rel.split("/")), arcname=rel)
        tar.add(apk, arcname="niggun.apk")
    shutil.copy2(apk, os.path.join(ASSETS, "Rez.apk"))
    # the Windows installer: one file that is both a .cmd (double-click) and a PowerShell script (irm | iex)
    setup = open(os.path.join(HERE, "rez-setup.cmd"), encoding="utf-8").read().replace("\r\n", "\n").replace("\n", "\r\n")
    for name in ("Rez-Setup.cmd", "rez-setup.ps1"):
        with open(os.path.join(ASSETS, name), "w", encoding="ascii", newline="") as f:
            f.write(setup)
    sys.path.insert(0, HERE)
    import build_phone_installer
    with open(os.path.join(ASSETS, "rez-install.sh"), "w", encoding="utf-8", newline="\n") as f:
        f.write(build_phone_installer.build_script())


def private_values():
    """Strings that must never appear in anything published."""
    vals = {}

    def add(label, v):
        v = (v or "").strip()
        if len(v) >= 6:
            vals[v] = label
    for label, path in [("old app key", os.path.join(HERE, "app_secret.txt")),
                        ("keystore password", os.path.join(HERE, "android", "keystore-password.txt"))]:
        if os.path.isfile(path):
            add(label, open(path, encoding="utf-8").read())
    try:
        s = json.load(open(os.path.join(ROOT, "settings.json"), encoding="utf-8"))
        add("phone code", str(s.get("phoneCode", "")))
        add("phone code", str(s.get("pcCode", "")))
    except Exception:
        pass
    try:
        email = subprocess.run(["git", "config", "--global", "user.email"], capture_output=True, text=True).stdout
        add("e-mail", email)
    except Exception:
        pass
    vals["192." + "168."] = "home network address"
    return vals


def scan():
    """Stop if a private value, key file or song slipped into the repo or the release files."""
    bad = []
    vals = private_values()
    blobs = []
    for base in (REPO_DIR, ASSETS):
        for p in glob.glob(os.path.join(base, "**", "*"), recursive=True):
            if ".git" + os.sep in p or not os.path.isfile(p):
                continue
            low = p.lower()
            if low.endswith((".keystore", ".jks", ".mp3", ".m4a", ".mp4", ".webm", ".exe")) or \
                    os.path.basename(low) in ("cookies.txt", "settings.json", "app_secret.txt", "keystore-password.txt"):
                bad.append("forbidden file: " + p)
                continue
            data = open(p, "rb").read()
            blobs.append((p, data))
            if p.endswith(".tar.gz"):
                with tarfile.open(p) as t:
                    for m in t.getmembers():
                        if m.isfile():
                            blobs.append((p + "!" + m.name, t.extractfile(m).read()))
    for p, data in blobs:
        for v, label in vals.items():
            if v.encode() in data:
                bad.append("%s found in %s" % (label, p))
    if bad:
        say("\n".join("  ✗ " + b for b in bad))
        sys.exit("STOPPED: private data would be published.")
    say("  privacy check passed (%d files, %d private values checked)" % (len(blobs), len(vals)))


def run(*cmd, cwd=REPO_DIR, check=True):
    say("  $", " ".join(cmd))
    return subprocess.run(cmd, cwd=cwd, check=check, capture_output=True, text=True, encoding="utf-8")


def release():
    v = version()
    tag = "v" + v["app"]
    uid = json.loads(run(GH, "api", "user").stdout)
    if not os.path.isdir(os.path.join(REPO_DIR, ".git")):
        run("git", "init", "-b", "main")
        run("git", "remote", "add", "origin", "https://github.com/%s.git" % REPO)
    # commits carry the GitHub no-reply address, never a personal e-mail
    run("git", "config", "user.name", uid["login"])
    run("git", "config", "user.email", "%d+%s@users.noreply.github.com" % (uid["id"], uid["login"]))
    run(GH, "auth", "setup-git")
    run("git", "add", "-A")
    if run("git", "diff", "--cached", "--quiet", check=False).returncode:
        run("git", "commit", "-m", "Rez " + v["app"])
    run("git", "push", "-u", "origin", "main")
    notes = "Rez %s (Android app %d)" % (v["app"], v["apk"])
    run(GH, "release", "create", tag, "--repo", REPO, "--title", "Rez " + v["app"], "--notes", notes,
        os.path.join(ASSETS, "rez-bundle.tar.gz"), os.path.join(ASSETS, "Rez.apk"), os.path.join(ASSETS, "rez-install.sh"),
        os.path.join(ASSETS, "Rez-Setup.cmd"), os.path.join(ASSETS, "rez-setup.ps1"))
    say("released", tag, "→ https://github.com/%s/releases/tag/%s" % (REPO, tag))


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    say("Rez", version()["app"])
    files = export()
    say("  repo copy:", REPO_DIR, "(%d files)" % len(files))
    build_assets()
    say("  release files:", ASSETS, ", ".join(sorted(os.listdir(ASSETS))))
    scan()
    if "--release" in sys.argv:
        release()


if __name__ == "__main__":
    main()
