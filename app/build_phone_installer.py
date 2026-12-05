"""Builds "טלפון/niggun-install.sh": a single file that installs Niggun on an
Android phone inside Termux (yt-dlp, ffmpeg, Node.js and the app itself).

Run again after changing the app to produce an updated installer:
    python app\\build_phone_installer.py
"""
import base64
import io
import os
import sys
import tarfile

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(APP_DIR, "טלפון")
FILES = ["app/server.py", "app/version.json"] + ["app/web/" + f for f in sorted(os.listdir(os.path.join(APP_DIR, "app", "web")))
                             if not f.endswith(".ico")]

SCRIPT = r'''#!/data/data/com.termux/files/usr/bin/bash
# Rez for Android (Termux) – installer / updater.
# Usage inside Termux:   bash rez-install.sh   (or from the Rez install page on the PC)
set -e
echo ""
echo "  ===  Rez: installing (a few minutes, needs internet)  ==="
echo ""
if [ ! -d "$HOME/storage/music" ]; then
  echo "  Allow Termux to access files (a permission window will open)..."
  termux-setup-storage
  for i in $(seq 1 30); do [ -d "$HOME/storage/music" ] && break; sleep 1; done
fi

pkg update -y
yes | pkg upgrade -y || true
pkg install -y python ffmpeg nodejs procps
pip install -U yt-dlp

APP="$HOME/niggun"
mkdir -p "$APP"
base64 -d <<'__NIGGUN_APP__' | tar -xz -C "$APP"
@@PAYLOAD@@
__NIGGUN_APP__

[ -d "$HOME/storage/music/Niggun" ] || mkdir -p "$HOME/storage/music/Rez"

cat > "$PREFIX/bin/niggun" <<'__LAUNCHER__'
#!/data/data/com.termux/files/usr/bin/bash
cd "$HOME/niggun" && exec python app/server.py "$@"
__LAUNCHER__
chmod +x "$PREFIX/bin/niggun"

# let the Niggun app start the engine in Termux by itself
mkdir -p "$HOME/.termux"
touch "$HOME/.termux/termux.properties"
sed -i '/^ *allow-external-apps/d' "$HOME/.termux/termux.properties"
echo "allow-external-apps = true" >> "$HOME/.termux/termux.properties"
termux-reload-settings 2>/dev/null || true

# start the engine (in the background) whenever Termux is opened
sed -i '/niggun-autostart/,+1d' "$HOME/.bashrc" 2>/dev/null || true
cat >> "$HOME/.bashrc" <<'__RC__'
# niggun-autostart
(niggun --no-open >/dev/null 2>&1 &)
__RC__

# restart the engine so the new version is used
pkill -f "app/server.py" 2>/dev/null || true
sleep 1
(niggun --no-open >/dev/null 2>&1 &)

echo ""
echo "  ===  Rez is installed!  ==="
echo "  Now open the Rez app (install niggun.apk if you haven't yet)."
echo "  Songs are saved in the phone's Music folder (Music/Rez)"
echo ""
'''


def build_script():
    """The whole installer (app bundled inside) as text."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for rel in FILES:
            tar.add(os.path.join(APP_DIR, rel.replace("/", os.sep)), arcname=rel)
    payload = base64.encodebytes(buf.getvalue()).decode("ascii").strip()
    return SCRIPT.replace("@@PAYLOAD@@", payload)


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, "rez-install.sh")
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(build_script())
    old = os.path.join(OUT_DIR, "niggun-install.sh")
    if os.path.exists(old):
        os.remove(old)
    print(out, os.path.getsize(out), "bytes,", len(FILES), "files")


if __name__ == "__main__":
    main()
