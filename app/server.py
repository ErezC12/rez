"""
Rez (formerly Niggun) – local music downloader, library and player.

Python standard library only. Serves the UI in app/web to an Edge window in
"app mode" and runs yt-dlp / ffmpeg from ..\\bin. Data for a music folder
lives in <music folder>\\.niggun (library.json, covers\\, views.json).

  pythonw app\\server.py               normal start (opens the window)
  python app\\server.py --dev --port 8770 --music-dir X --settings Y   (testing)
"""
import argparse
import ctypes
import difflib
import hashlib
import hmac
import io
import tarfile
import http.cookies
import json
import mimetypes
import os
import queue
import random
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
IS_WIN = os.name == "nt"
if IS_WIN:
    from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_DIR = os.path.join(APP_DIR, "app", "web")
BIN_DIR = os.path.join(APP_DIR, "bin")
if IS_WIN:
    YTDLP = os.path.join(BIN_DIR, "yt-dlp.exe")
    FFMPEG = os.path.join(BIN_DIR, "ffmpeg.exe")
else:  # Android (Termux) / Linux: tools installed with pkg / pip
    YTDLP = shutil.which("yt-dlp") or "yt-dlp"
    FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
    BIN_DIR = os.path.dirname(FFMPEG) or "/usr/bin"
COOKIES = os.path.join(BIN_DIR, "cookies.txt")
LOCAL = os.path.join(os.environ["LOCALAPPDATA"], "Niggun") if IS_WIN and os.environ.get("LOCALAPPDATA")     else os.path.join(os.path.expanduser("~"), ".niggun-app")
NOWIN = 0x08000000 if IS_WIN else 0  # CREATE_NO_WINDOW
MEDIA_EXT = (".mp3", ".mp4", ".m4a")
UA = "Niggun/1.0 (personal music library app)"

CLEAN_TITLE_RE = (r"(?i)\s*[\(\[][^\)\]]*?(official|video|audio|lyric|visuali[sz]er|remaster|\bhd\b|\b4k\b|upgrade)"
                  r"[^\)\]]*[\)\]]")
PY_CLEAN_RE = re.compile(CLEAN_TITLE_RE[4:], re.I)

ARGS = None
SETTINGS_PATH = os.path.join(APP_DIR, "settings.json")
# a PC that installed Rez with Rez-Setup updates itself from GitHub, like the phones
# (the PC Rez is developed on has publish.py next to the server, and is never overwritten)
SELF_UPDATE = IS_WIN and not os.path.isfile(os.path.join(APP_DIR, "app", "publish.py"))
settings = {}
settings_lock = threading.Lock()
last_seen = time.time()
shutdown_event = threading.Event()


def log_error(msg):
    try:
        os.makedirs(LOCAL, exist_ok=True)
        with open(os.path.join(LOCAL, "errors.log"), "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + str(msg) + "\n")
    except Exception:
        pass


# ---------------------------------------------------------------- utilities

def now_ms():
    return int(time.time() * 1000)


def read_json(path, default):
    try:
        with open(path, encoding="utf-8-sig") as f:
            return json.load(f)
    except Exception:
        return default


def write_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def set_hidden(path):
    if not IS_WIN:
        return
    try:
        ctypes.windll.kernel32.SetFileAttributesW(path, 2)
    except Exception:
        pass


class SHFILEOPSTRUCTW(ctypes.Structure if IS_WIN else object):
    _fields_ = [] if not IS_WIN else [("hwnd", wintypes.HWND), ("wFunc", wintypes.UINT), ("pFrom", wintypes.LPCWSTR),
                ("pTo", wintypes.LPCWSTR), ("fFlags", ctypes.c_uint16), ("fAnyOperationsAborted", wintypes.BOOL),
                ("hNameMappings", ctypes.c_void_p), ("lpszProgressTitle", wintypes.LPCWSTR)]


def recycle(path):
    """Send a file to the Recycle Bin (never a permanent delete)."""
    if not os.path.exists(path):
        return True
    if not IS_WIN:  # no Recycle Bin on Android: keep deleted songs in .niggun/trash
        trash = os.path.join(os.path.dirname(path), ".niggun", "trash")
        os.makedirs(trash, exist_ok=True)
        shutil.move(path, os.path.join(trash, os.path.basename(path)))
        return not os.path.exists(path)
    op = SHFILEOPSTRUCTW(None, 3, path + "\0", None, 0x0040 | 0x0010 | 0x0400 | 0x0004, False, None, None)
    ctypes.windll.shell32.SHFileOperationW(ctypes.byref(op))
    return not os.path.exists(path)


def safe_filename(name):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', lambda m: {"/": "⧸", ":": "：", "?": "？", '"': "'", "|": "｜", "*": "＊"}.get(m.group(0), ""), name)
    return name.strip(" .")[:150] or "song"


def norm(s):
    """Normalise a title/artist for matching and duplicate detection."""
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    s = PY_CLEAN_RE.sub("", s)
    s = re.sub(r"\((?:feat|ft|with)\.?[^)]*\)|\s(?:feat|ft)\.?\s.*$", "", s)
    s = re.sub(r"[\(\[].*?[\)\]]", "", s)
    s = s.replace("&", " and ")
    s = re.sub(r"[^\w֐-׿؀-ۿ]+", " ", s)
    s = re.sub(r"^the\s+", "", s.strip())
    return re.sub(r"\s+", " ", s).strip()


def similar(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    if a in b or b in a:
        return 0.9
    return difflib.SequenceMatcher(None, a, b).ratio()


QUOTE_CHARS = "‘’“”\"`«»„"


def split_title(title):
    """ "Artist - Song", also "Artist- Song" and a quoted name with promo text after it:
    "‘Queen - Return of the Champions’ available on platforms now!" -> ("Queen", "Return of the Champions")"""
    t = (title or "").strip()
    q = re.match(r"^[‘“\"«„](.+?)[’”\"»“]", t)
    if q and re.search(r"\s[-–—]\s|[-–—]\s", q.group(1)):
        t = q.group(1)
    m = re.match(r"^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+)(.+)$", t) or re.match(r"^([^:：]{2,40})\s*[:：]\s+(.+)$", t)
    strip = QUOTE_CHARS + " "
    return (m.group(1).strip(strip), m.group(2).strip(strip)) if m else ("", t.strip(strip))


def has_hebrew(s):
    return bool(re.search(r"[֐-׿]", s or ""))


def kill_tree(proc):
    if proc and proc.poll() is None and not IS_WIN:
        import signal
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except OSError:
            proc.kill()
        return
    if proc and proc.poll() is None:
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True, creationflags=NOWIN)


def find_node():
    if not IS_WIN:
        return shutil.which("node") or ""
    for d in [BIN_DIR] + os.environ.get("PATH", "").split(";") + [os.path.join(os.environ.get("ProgramFiles", ""), "nodejs")]:
        p = os.path.join(d.strip(), "node.exe")
        if d.strip() and os.path.isfile(p):
            return p
    return ""


NODE = find_node()

# ---------------------------------------------------------------- settings

def _phone_music_dir():
    """Music/Rez on new phones; phones that started as "Niggun" keep their folder."""
    music = os.path.join(os.path.expanduser("~"), "storage", "music")
    old = os.path.join(music, "Niggun")
    return old if os.path.isdir(old) else os.path.join(music, "Rez")


DEFAULTS = {
    "outDir": os.path.join(APP_DIR, "הורדות מיוטיוב") if IS_WIN else _phone_music_dir(),
    "kind": "mp3", "mp3Quality": "0", "mp4Quality": "1080",
    "cleanNames": True, "embedMeta": True, "skipExisting": True,
    "smartNames": True, "byDecade": IS_WIN, "byGenre": IS_WIN,
    # updates: the PC serves new versions on the home network, the phone fetches them
    "phoneUpdates": False, "phoneCode": "", "pcAddr": "", "pcCode": "", "autoEngine": True,
    # PC: phones the owner approved ({id: {name, status: pending|ok|blocked, send}})
    "devices": {},
    # phone: its own identity towards the PC, and whether to send its downloads there
    "deviceId": "", "deviceName": "", "sendToPc": True,
}


def load_settings():
    global settings
    s = dict(DEFAULTS)
    s.update({k: v for k, v in read_json(SETTINGS_PATH, {}).items() if k in DEFAULTS})
    if ARGS and ARGS.music_dir:
        s["outDir"] = ARGS.music_dir
    settings = s


def save_settings():
    if ARGS and ARGS.dev:
        return
    write_json(SETTINGS_PATH, settings)


# ---------------------------------------------------------------- engine

engine = {"version": "", "busy": "", "lastLog": "", "latest": ""}


def engine_version():
    try:
        p = subprocess.run([YTDLP, "--version"], capture_output=True, timeout=60, creationflags=NOWIN)
        engine["version"] = p.stdout.decode("utf-8", "replace").strip().splitlines()[0]
    except Exception as e:
        engine["version"] = ""
        log_error("version: %s" % e)


def engine_update():
    if engine["busy"] or downloader.running:
        return False

    def work():
        engine["busy"] = "update"
        try:
            cmd = [YTDLP, "-U"] if IS_WIN else [sys.executable, "-m", "pip", "install", "-U", "yt-dlp"]
            p = subprocess.run(cmd, capture_output=True, timeout=600, creationflags=NOWIN)
            engine["lastLog"] = (p.stdout + p.stderr).decode("utf-8", "replace")
            try:
                os.remove(YTDLP + ".old")
            except OSError:
                pass
        finally:
            engine_version()
            engine["busy"] = ""
    threading.Thread(target=work, daemon=True).start()
    return True


def engine_latest():
    """Newest yt-dlp release (PyPI), so the app can tell "up to date" from "update available"."""
    try:
        req = urllib.request.Request("https://pypi.org/pypi/yt-dlp/json", headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as r:
            engine["latest"] = json.loads(r.read().decode("utf-8"))["info"]["version"]
    except Exception as e:
        log_error("engine latest: %s" % e)


def engine_auto_loop():
    """Keep the download engine current without the user having to think about it."""
    time.sleep(20)
    while True:
        engine_latest()
        v, latest = engine.get("version"), engine.get("latest")
        if settings.get("autoEngine", True) and v and latest and vtuple(latest) > vtuple(v) \
                and not engine["busy"] and downloader and not downloader.running:
            engine_update()
        time.sleep(6 * 3600)


def modern_engine():
    return engine["version"] >= "2026.11"


# ---------------------------------------------------------------- ID3 tags (read)

def read_id3(path, want_picture=False):
    """Minimal ID3v2.3/2.4 reader: title, artist, year, genre, comment, url, picture."""
    out = {}
    try:
        with open(path, "rb") as f:
            head = f.read(10)
            if len(head) < 10 or head[:3] != b"ID3":
                return out
            ver = head[3]
            size = (head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9]
            data = f.read(size)
        pos = 0
        if head[5] & 0x40 and len(data) > 4:  # extended header
            ext = int.from_bytes(data[0:4], "big")
            pos = ext if ver == 3 else ((data[0] << 21) | (data[1] << 14) | (data[2] << 7) | data[3])
        while pos + 10 <= len(data):
            fid = data[pos:pos + 4]
            if not fid.strip(b"\0"):
                break
            if ver == 4:
                fs = (data[pos + 4] << 21) | (data[pos + 5] << 14) | (data[pos + 6] << 7) | data[pos + 7]
            else:
                fs = int.from_bytes(data[pos + 4:pos + 8], "big")
            body = data[pos + 10:pos + 10 + fs]
            pos += 10 + fs
            fid = fid.decode("latin-1", "replace")

            def txt(b):
                enc = b[0] if b else 0
                raw = b[1:]
                codec = {0: "latin-1", 1: "utf-16", 2: "utf-16-be", 3: "utf-8"}.get(enc, "latin-1")
                return raw.decode(codec, "replace").replace("\x00", " ").strip()
            if fid == "TIT2":
                out["title"] = txt(body)
            elif fid == "TPE1":
                out["artist"] = txt(body)
            elif fid in ("TDRC", "TYER") and "year" not in out:
                m = re.search(r"\d{4}", txt(body))
                if m:
                    out["year"] = int(m.group(0))
            elif fid == "TCON":
                out["genre"] = txt(body)
            elif fid in ("COMM", "TXXX", "WXXX"):
                blob = body.decode("latin-1", "replace") + body.decode("utf-16-le", "ignore") + body[1:].decode("utf-16-le", "ignore")
                m = re.search(r"(?:v=|youtu\.be/)([A-Za-z0-9_-]{11})", blob)
                if m:
                    out["videoId"] = m.group(1)
            elif fid == "APIC" and want_picture:
                enc = body[0]
                i = body.index(b"\0", 1)
                mime = body[1:i].decode("latin-1")
                i += 2  # picture type
                if enc in (1, 2):
                    while i + 1 < len(body) and body[i:i + 2] != b"\0\0":
                        i += 2
                    i += 2
                else:
                    i = body.index(b"\0", i) + 1
                out["picture"] = (mime or "image/jpeg", body[i:])
    except Exception:
        pass
    return out


# ---------------------------------------------------------------- music metadata lookup

GENRE_MAP = [
    ("ישראלי", ["israeli", "hebrew", "mizrahi", "mediterranean"]),
    ("היפ הופ", ["hip-hop", "hip hop", "rap"]),
    ("R&B ונשמה", ["r&b", "soul", "funk", "disco", "motown"]),
    ("דאנס ואלקטרוני", ["dance", "electronic", "house", "techno", "electronica", "trance", "edm"]),
    ("רוק כבד", ["metal", "hard rock"]),
    ("אלטרנטיבי", ["alternative", "indie", "grunge", "new wave"]),
    ("רוק", ["rock", "punk"]),
    ("פולק וקאנטרי", ["singer/songwriter", "folk", "country", "americana"]),
    ("פסקולים", ["soundtrack", "film", "musicals"]),
    ("ג'אז ובלוז", ["jazz", "blues", "vocal", "classical", "easy listening"]),
    ("לטיני ועולמי", ["latin", "reggae", "world", "arabic", "french pop", "k-pop", "afro"]),
    ("פופ", ["pop", "adult contemporary"]),
]
GENRES = [g for g, _ in GENRE_MAP] + ["אחר"]


def map_genre(raw, hebrew=False):
    r = (raw or "").lower()
    if not r:
        return "ישראלי" if hebrew else ""
    for label, keys in GENRE_MAP:
        if any(k in r for k in keys):
            return label
    return "אחר"


def decade_of(year):
    try:
        y = int(year)
    except (TypeError, ValueError):
        return ""
    if y < 1900 or y > 2100:
        return ""
    d = y // 10 * 10
    return "%02ds" % (d % 100) if d < 2000 else "%ds" % d


_rate = {"mb": 0.0, "it": 0.0, "itq": 0.0, "lrc": 0.0, "sug": 0.0}
_rate_lock = threading.Lock()


def http_json(url, kind, gap):
    for attempt in range(4):
        with _rate_lock:
            wait = _rate[kind] + gap - time.time()
            if wait > 0:
                time.sleep(wait)
            _rate[kind] = time.time()
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 3:
                raise
            time.sleep(2 + attempt * 3)  # the service asked us to slow down


CLASSIFY_VERSION = 2
RECHECK_VERSION = 3  # unmatched songs only: titles are read better since 1.15.1

# words that mark an alternative recording rather than the original song
VARIANT_RE = re.compile(r"(?i)\b(live|acoustic|remix|demo|edit|mix|version|instrumental|sessions?|re-?recorded|karaoke|"
                        r"cover|sped up|slowed|unplugged|reprise|extended|orchestral|piano|a cappella)\b")
_PART_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "i": 1, "ii": 2, "iii": 3, "iv": 4}


def base_title(t):
    """Song title without (...) / [...] extras and without "| other language" tails."""
    t = re.split(r"\s+[|｜]\s+", t or "")[0]
    t = re.sub(r"[\(\[][^\)\]]*[\)\]]", "", t)
    return re.sub(r"\s{2,}", " ", t).strip(" -‘’'\"")


def part_num(t):
    m = re.search(r"(?i)\b(?:part|pt\.?)\s*(\d+|one|two|three|four|iv|iii|ii|i)\b", t or "")
    if not m:
        return None
    v = m.group(1).lower()
    return int(v) if v.isdigit() else _PART_WORDS.get(v)


def variant_text(name):
    extra = " ".join(re.findall(r"[\(\[]([^\)\]]*)[\)\]]", name or ""))
    if " - " in (name or ""):
        extra += " " + name.split(" - ", 1)[1]
    return extra


def _itunes_best(artist, track, orig, hebrew):
    term = (artist + " " + base_title(track)).strip()
    q = urllib.parse.urlencode({"term": term, "entity": "song", "limit": 20, "country": "IL" if hebrew else "US"})
    data = http_json("https://itunes.apple.com/search?" + q, "it", 3.2)
    wants_variant = bool(VARIANT_RE.search(variant_text(orig)))
    best, best_score = None, 0.0
    for r in data.get("results", []):
        name = r.get("trackName") or ""
        pa, pb = part_num(name), part_num(orig)
        if pa and pb and pa != pb:
            continue  # "Another Brick in the Wall, Pt. 1" is not Part 2
        # also try the reversed order ("Song - Artist" titles)
        ts, as_ = max(((similar(name, t), similar(r.get("artistName"), a) if a else 0.6)
                       for a, t in ((artist, track), (track, artist) if artist else (artist, track))),
                      key=lambda p: p[0] * 0.6 + p[1] * 0.4)
        score = ts * 0.6 + as_ * 0.4
        if VARIANT_RE.search(variant_text(name)) and not wants_variant:
            score -= 0.3  # live / acoustic / remix… when the video is the original
        if r.get("collectionArtistName") == "Various Artists" or re.search(
                r"(?i)hits|greatest|best of|collection|throwback|now that|essential|anthology|gold|karaoke|tribute|playlist|workout|party",
                r.get("collectionName") or ""):
            score -= 0.12  # prefer the original album over compilations
        if ts >= 0.75 and as_ >= 0.6 and score > best_score:
            best, best_score = r, score
    return best


def lookup_song(title, artist="", channel=""):
    """Find canonical artist/track, original year and genre for a song.
    iTunes gives genre, clean names and square artwork; MusicBrainz gives the
    earliest release year (iTunes often lists a later remaster)."""
    if not artist:
        artist, track = split_title(title)
    else:
        track = title
    if not artist and channel:
        artist = re.sub(r"(?i)\s*(vevo|official|- topic|music)$", "", channel).strip()
    orig = track
    hebrew = has_hebrew(title + artist)
    res = {"artist": artist, "track": base_title(track) or track, "year": None, "genre": "", "rawGenre": "", "art": "", "matched": False}

    # candidate readings of the title: as given, then "Artist - Song" / "Artist: Song" found inside the title
    pairs = [(artist, track)]
    a2, t2 = split_title(base_title(track) if not re.search(r"[|｜]", track) else re.split(r"\s+[|｜]\s+", track)[0])
    if a2:
        pairs.append((a2, t2))
    best = None
    for a, t in pairs:
        try:
            best = _itunes_best(a, t, orig, hebrew)
        except Exception as e:
            log_error("itunes %s: %s" % (title, e))
        if best:
            break
    years = []
    if best:
        res["matched"] = True
        res["artist"] = best.get("artistName") or artist
        if res["artist"].isupper() and " " in res["artist"]:  # "LINKIN PARK" -> "Linkin Park" (keeps ABBA, AC/DC)
            res["artist"] = res["artist"].title()
        name = re.sub(r"\s+-\s+(\d{4}\s+)?(Remaster|Remastered|Single|Radio|Mono|Stereo|Live|Version|Edit|Mix).*$", "",
                      best.get("trackName") or track, flags=re.I)
        if not VARIANT_RE.search(variant_text(orig)):
            name = re.sub(r"(?i)\s*[\(\[][^\)\]]*\b(live|acoustic|remix|demo|edit|mix|version|session|re-?recorded|from|soundtrack|remaster(ed)?)\b[^\)\]]*[\)\]]", "", name)
        res["track"] = PY_CLEAN_RE.sub("", name).strip()
        res["rawGenre"] = best.get("primaryGenreName", "")
        res["art"] = (best.get("artworkUrl100") or "").replace("100x100bb", "600x600bb")
        m = re.match(r"(\d{4})", best.get("releaseDate") or "")
        if m:
            years.append(int(m.group(1)))
    try:
        a = res["artist"].replace('"', "")
        t = base_title(res["track"]).replace('"', "")
        q = 'recording:"%s"' % t + (' AND artist:"%s"' % a if a else "")
        data = http_json("https://musicbrainz.org/ws/2/recording/?" + urllib.parse.urlencode({"query": q, "fmt": "json", "limit": 25}), "mb", 1.1)
        for r in data.get("recordings", []):
            if int(r.get("score", 0)) < 80:
                continue
            credit = " ".join(c.get("name", "") for c in r.get("artist-credit", []))
            if a and similar(credit, a) < 0.7:
                continue
            if similar(r.get("title"), t) < 0.85:
                continue
            pa, pb = part_num(r.get("title")), part_num(res["track"])
            if pa and pb and pa != pb:
                continue
            m = re.match(r"(\d{4})", r.get("first-release-date") or "")
            if m:
                years.append(int(m.group(1)))
                res["matched"] = True
            if not res["rawGenre"]:
                tags = sorted(r.get("tags", []), key=lambda x: -x.get("count", 0))
                if tags:
                    res["rawGenre"] = tags[0]["name"]
    except Exception as e:
        log_error("musicbrainz %s: %s" % (title, e))
    years = [y for y in years if 1930 <= y <= time.localtime().tm_year + 1]  # MusicBrainz sometimes holds "1900" placeholders
    if years:
        res["year"] = min(years)
    res["genre"] = "ישראלי" if hebrew else map_genre(res["rawGenre"])
    return res


def spelling_fix(q):
    """What the user probably meant ("bitels yestrday" -> "beatles yesterday"), from YouTube's search suggestions."""
    try:
        d = http_json("https://suggestqueries.google.com/complete/search?" + urllib.parse.urlencode(
            {"client": "chrome", "ds": "yt", "q": q}), "sug", 0.2)
        best = (d[1] or [""])[0].strip()
    except Exception:
        return ""
    return best if best and norm(best) != norm(q) else ""


def _find_hits(q, results):
    """How many results really have all the searched words in them."""
    words = norm(q).split()
    return sum(1 for r in results if all(w in norm(r["artist"] + " " + r["title"]) for w in words))


def find_search(q):
    """The Downloads search; with a spelling mistake ("metalica nothing els maters") the fixed words are used,
    when they find the songs better than the words as typed."""
    q = (q or "").strip()
    res = find_songs(q)
    if len(q) >= 3:
        fixed = spelling_fix(q)
        if fixed:
            more = find_songs(fixed)
            if _find_hits(fixed, more) > _find_hits(q, res) or (more and not res):
                return {"ok": True, "results": more, "corrected": fixed}
    return {"ok": True, "results": res}


def find_songs(q):
    """Song search for the Downloads tab: clean results with year, cover and a 30-second preview."""
    q = (q or "").strip()
    if len(q) < 2:
        return []
    hebrew = has_hebrew(q)
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": q, "entity": "song", "limit": 30, "country": "IL" if hebrew else "US"})
    data = http_json(url, "itq", 0.4)
    keys = library.norm_keys()
    out, seen = [], set()
    for r in data.get("results", []):
        artist = r.get("artistName", "")
        title = PY_CLEAN_RE.sub("", re.sub(r"\s+-\s+(\d{4}\s+)?(Remaster|Remastered)\b.*$", "", r.get("trackName", ""), flags=re.I)).strip()
        key = norm(artist) + "|" + norm(title)
        if not title or key in seen:
            continue
        seen.add(key)
        y = (r.get("releaseDate") or "")[:4]
        out.append({
            "id": r.get("trackId"), "title": title, "artist": artist, "album": r.get("collectionName", ""),
            "year": int(y) if y.isdigit() else None,
            "genre": "ישראלי" if has_hebrew(artist + title) else map_genre(r.get("primaryGenreName", "")),
            "duration": round((r.get("trackTimeMillis") or 0) / 1000),
            "art": (r.get("artworkUrl100") or "").replace("100x100bb", "300x300bb"),
            "preview": r.get("previewUrl", ""), "have": key in keys,
        })
    return out


# ---------------------------------------------------------------- new songs from my artists

artist_new = {"running": False, "done": 0, "total": 0, "ts": 0, "results": [], "error": ""}
ARTIST_SPLIT_RE = re.compile(r"\s+(?:feat\.?|ft\.?|featuring|x|vs\.?|עם)\s+|\s*;\s*", re.I)


NOT_NEW_RE = re.compile(r"(?i)\b(mixed|remaster(ed)?|anniversary|deluxe|greatest hits|best of|the best|live|reissue|collection|hits)\b")


def _base_song_title(t):
    """"Song (Remastered 2024)" / "Song - Live" -> "Song" """
    t = re.sub(r"\s*[\(\[][^\)\]]*[\)\]]", "", t or "")
    t = re.sub(r"\s+-\s+.*$", "", t)
    return re.sub(r"\s+(19|20)\d\d$", "", t).strip()  # "Song 2026" (a new recording of an old song)


def _artist_new_path():
    return os.path.join(library.data_dir, "new_from_artists.json")


def artist_new_load():
    if not artist_new["ts"]:
        d = read_json(_artist_new_path(), {})
        artist_new.update(ts=d.get("ts", 0), results=d.get("results", []))
    return artist_new


def artist_new_public():
    artist_new_load()
    with library.lock:
        mine = [(norm(s.get("artist", "")), norm(s.get("title", ""))) for s in library.songs.values()]
    keys = {a + "|" + t for a, t in mine}
    res = []
    for r in artist_new["results"]:
        a, t = norm(r["artist"]), norm(r["title"])
        have = (a + "|" + t) in keys or any(ma and (ma in a or a in ma) and similar(mt, t) > 0.85 for ma, mt in mine)
        res.append(dict(r, have=have))
    return {k: v for k, v in artist_new.items() if k != "results"} | {"results": res}


def artist_new_refresh():
    """Look up the songs the artists you listen to most released during the last year."""
    if artist_new["running"]:
        return
    artist_new.update(running=True, done=0, total=0, error="")
    try:
        counts, names = {}, {}
        with library.lock:
            for s in library.songs.values():
                main = ARTIST_SPLIT_RE.split(s.get("artist") or "")[0].strip()
                if main:
                    k = norm(main)
                    counts[k] = counts.get(k, 0) + 1
                    names.setdefault(k, main)
        top = sorted(counts, key=lambda k: -counts[k])[:20]
        artist_new["total"] = len(top)
        since = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 365 * 86400))
        out, seen, per_artist = [], set(), {}
        for k in top:
            name = names[k]
            country = "IL" if has_hebrew(name) else "US"
            try:
                found = http_json("https://itunes.apple.com/search?" + urllib.parse.urlencode(
                    {"term": name, "entity": "musicArtist", "limit": 5, "country": country}), "itq", 0.5).get("results", [])
                match = next((a for a in found if similar(a.get("artistName", ""), name) > 0.85), None)
                if not match:
                    continue
                songs = http_json("https://itunes.apple.com/lookup?" + urllib.parse.urlencode(
                    {"id": match["artistId"], "entity": "song", "limit": 100, "sort": "recent", "country": country}), "itq", 0.5).get("results", [])
                # the whole catalogue too, to tell a brand-new song from an old hit that was re-released
                catalogue = http_json("https://itunes.apple.com/lookup?" + urllib.parse.urlencode(
                    {"id": match["artistId"], "entity": "song", "limit": 200, "country": country}), "itq", 0.5).get("results", [])
                # the artist's best-known songs: the originals of old hits that were recorded again
                catalogue += [r for r in http_json("https://itunes.apple.com/search?" + urllib.parse.urlencode(
                    {"term": name, "entity": "song", "attribute": "artistTerm", "limit": 200, "country": country}), "itq", 0.5).get("results", [])
                    if r.get("artistId") == match["artistId"]]
            except Exception as e:
                artist_new["error"] = str(e)
                continue
            finally:
                artist_new["done"] += 1
            first = {}  # each song's earliest release in the catalogue
            for r in songs + catalogue:
                if r.get("wrapperType") == "track" and r.get("releaseDate"):
                    t = norm(_base_song_title(r.get("trackName", "")))
                    d = r["releaseDate"][:10]
                    if t and (t not in first or d < first[t]):
                        first[t] = d
            for r in songs:
                if r.get("wrapperType") != "track":
                    continue
                released = (r.get("releaseDate") or "")[:10]
                title = PY_CLEAN_RE.sub("", r.get("trackName", "")).strip()
                if not title or released < since or VARIANT_RE.search(title) or NOT_NEW_RE.search(r.get("trackName", "")) \
                        or NOT_NEW_RE.search(r.get("collectionName", "")):
                    continue
                if first.get(norm(_base_song_title(title)), released) < since:
                    continue  # an old song on a new release (best-of, anniversary edition…)
                if per_artist.get(match["artistId"], 0) >= 10:
                    break  # newest first: keep room for the other artists
                per_artist[match["artistId"]] = per_artist.get(match["artistId"], 0) + 1
                key = norm(r.get("artistName", "")) + "|" + norm(title)
                if key in seen:
                    continue
                seen.add(key)
                out.append({
                    "id": r.get("trackId"), "title": title, "artist": r.get("artistName", ""), "album": r.get("collectionName", ""),
                    "year": int(released[:4]) if released[:4].isdigit() else None, "released": released,
                    "duration": round((r.get("trackTimeMillis") or 0) / 1000),
                    "art": (r.get("artworkUrl100") or "").replace("100x100bb", "300x300bb"), "preview": r.get("previewUrl", ""),
                })
        out.sort(key=lambda r: r["released"], reverse=True)
        artist_new.update(results=out[:80], ts=int(time.time()))
        if os.path.isdir(library.dir):
            write_json(_artist_new_path(), {"ts": artist_new["ts"], "results": artist_new["results"]})
    finally:
        artist_new["running"] = False


def pick_youtube(cands, artist, track, duration):
    """Choose the original studio version among YouTube results: the right title and
    artist, a length matching the catalogue, and not a live / remix / cover."""
    wants_variant = bool(VARIANT_RE.search(track))
    best, best_score = None, -99
    for c in cands:
        title, channel, dur = c["title"], c.get("channel", ""), c.get("duration") or 0
        score = 2 * max(similar(title, track), similar(title, artist + " - " + track))
        official = bool(artist and norm(artist) and norm(artist) in norm(channel)) or \
            bool(re.search(r"(?i)- topic$|vevo|official|הרשמי", channel))
        if artist and norm(artist) in norm(title):
            score += 0.6
        if official:
            score += 0.9  # the artist's own channel / YouTube Music "Topic" channel
        elif re.search(r"(?i)\blyrics?\b", title):
            score -= 0.6  # fan lyric videos: right song, but not the source
        if duration and dur:
            diff = abs(dur - duration)
            score += 1.6 if diff <= 3 else 1.0 if diff <= 8 else 0.3 if diff <= 20 else -1.2
        if VARIANT_RE.search(title) and not wants_variant:
            score -= 1.3
        if re.search(r"(?i)cover|karaoke|tribute|8d audio|sped up|nightcore", title):
            score -= 2
        if re.search(r"(?i)- topic$", channel) or re.search(r"(?i)official (audio|music video|video)", title):
            score += 0.4
        if score > best_score:
            best, best_score = c, score
    return best


# ---------------------------------------------------------------- library

class Library:
    def __init__(self):
        self.lock = threading.RLock()
        self.dir = ""
        self.songs = {}
        self.version = 0
        self.classify = {"running": False, "done": 0, "total": 0, "current": ""}
        self._classify_q = []
        self._org_timer = None

    # -- storage
    @property
    def data_dir(self):
        return os.path.join(self.dir, ".niggun")

    def open(self, folder):
        with self.lock:
            self.dir = folder
            self.songs = {}
            if os.path.isdir(folder):
                os.makedirs(os.path.join(self.data_dir, "covers"), exist_ok=True)
                set_hidden(self.data_dir)
                try:  # keep the cover images out of the phone's photo gallery
                    open(os.path.join(self.data_dir, ".nomedia"), "a").close()
                except OSError:
                    pass
                for s in read_json(os.path.join(self.data_dir, "library.json"), {"songs": []}).get("songs", []):
                    self.songs[s["id"]] = s
            self.scan()

    def save(self):
        with self.lock:
            if not os.path.isdir(self.dir):
                return
            os.makedirs(self.data_dir, exist_ok=True)
            write_json(os.path.join(self.data_dir, "library.json"), {"songs": list(self.songs.values())})
            self.version += 1

    def path(self, s):
        return os.path.join(self.dir, s["file"])

    def scan(self):
        """Sync the database with the media files in the folder."""
        with self.lock:
            if not os.path.isdir(self.dir):
                self.version += 1
                return
            files = [f for f in os.listdir(self.dir) if f.lower().endswith(MEDIA_EXT) and os.path.isfile(os.path.join(self.dir, f))]
            by_file = {s["file"].lower(): s for s in self.songs.values()}
            present = set()
            for f in files:
                s = by_file.get(f.lower())
                if s:
                    present.add(s["id"])
                    continue
                s = self._song_from_file(f)
                self.songs[s["id"]] = s
                present.add(s["id"])
            for sid in [k for k in self.songs if k not in present]:
                del self.songs[sid]
            self.save()

    def _song_from_file(self, f):
        p = os.path.join(self.dir, f)
        tags = read_id3(p) if f.lower().endswith(".mp3") else {}
        m = re.search(r"\[([A-Za-z0-9_-]{11})\]\.\w+$", f)
        vid = tags.get("videoId") or (m.group(1) if m else "")
        base = os.path.splitext(f)[0]
        base = re.sub(r"\s*\[[A-Za-z0-9_-]{11}\]$", "", base)
        title = tags.get("title") or base
        artist = tags.get("artist") or ""
        a2, t2 = split_title(title)
        if a2 and (not artist or similar(a2, artist) > 0.8):
            artist, title = a2, t2
        sid = vid or ("f_" + hashlib.sha1(f.lower().encode("utf-8")).hexdigest()[:10])
        if sid in self.songs:  # same video twice (e.g. old and new copy)
            sid = sid + "_" + hashlib.sha1(f.encode("utf-8")).hexdigest()[:4]
        year = tags.get("year")
        song = {
            "id": sid, "videoId": vid, "file": f, "title": title, "artist": artist,
            "year": None, "uploadYear": year, "genre": "", "kind": "mp4" if f.lower().endswith(".mp4") else "mp3",
            "added": int(os.path.getmtime(p) * 1000), "size": os.path.getsize(p),
            "classified": False, "edited": False, "lowQuality": bool(m),
        }
        if tags.get("genre") in GENRES and year:
            # a file Niggun already classified (e.g. copied from the PC): trust its tags
            song.update({"year": year, "genre": tags["genre"], "classified": True, "clsVer": CLASSIFY_VERSION,
                         "title": tags.get("title") or title, "artist": tags.get("artist") or artist})
        return song

    # -- queries
    def list(self):
        with self.lock:
            out = []
            for s in self.songs.values():
                d = dict(s)
                d["decade"] = decade_of(s.get("year"))
                out.append(d)
            return out

    def find_video(self, kind, vid):
        with self.lock:
            for s in self.songs.values():
                if s.get("videoId") == vid and s.get("kind") == kind and os.path.exists(self.path(s)):
                    return s
        return None

    def norm_keys(self):
        with self.lock:
            return {norm(s.get("artist", "")) + "|" + norm(s.get("title", "")) for s in self.songs.values()} | \
                   {norm(s.get("title", "")) for s in self.songs.values()}

    def duplicates(self):
        groups = {}
        with self.lock:
            for s in self.songs.values():
                k = norm(s.get("artist", "")) + "|" + norm(s.get("title", ""))
                if norm(s.get("title", "")):
                    groups.setdefault((k, s.get("kind")), []).append(dict(s, decade=decade_of(s.get("year"))))
        return [sorted(g, key=lambda x: (x.get("lowQuality", False), -x.get("size", 0))) for g in groups.values() if len(g) > 1]

    # -- changes
    def add_download(self, info):
        """Register a file yt-dlp just saved: {videoId, file(abs), title, channel, duration, uploadDate, kind, lowQuality}"""
        with self.lock:
            f = os.path.basename(info["file"])
            for sid in [k for k, s in self.songs.items() if s["file"].lower() == f.lower()]:
                del self.songs[sid]
            artist, track = split_title(info.get("title", ""))
            sid = info["videoId"]
            if sid in self.songs:
                sid = sid + "_" + info["kind"]
            up = info.get("uploadDate") or ""
            s = {
                "id": sid, "videoId": info["videoId"], "file": f, "title": track, "artist": artist,
                "channel": info.get("channel", ""), "duration": info.get("duration"),
                "year": None, "uploadYear": int(up[:4]) if up[:4].isdigit() else None, "genre": "",
                "kind": info["kind"], "added": now_ms(), "size": os.path.getsize(info["file"]),
                "classified": False, "edited": False, "lowQuality": bool(info.get("lowQuality")),
            }
            self.songs[sid] = s
            self.save()
        self.queue_classify([sid])
        return s

    def edit(self, sid, fields):
        with self.lock:
            s = self.songs.get(sid)
            if not s:
                return None
            for k in ("title", "artist", "genre"):
                if k in fields:
                    s[k] = str(fields[k] or "").strip()
            if "year" in fields:
                y = str(fields["year"] or "").strip()
                s["year"] = int(y) if y.isdigit() else None
            s["edited"] = True
            s["classified"] = True
        self.apply_names_and_tags(sid)
        self.save()
        self.organize_soon()
        return s

    def delete(self, sid):
        with self.lock:
            s = self.songs.get(sid)
            if not s:
                return False
            ok = recycle(self.path(s))
            if ok:
                del self.songs[sid]
                self.remove_view_links(s["file"])
                self.save()
            return ok

    def apply_names_and_tags(self, sid):
        """Rename to "Artist - Title.ext" (if enabled) and write the tags with ffmpeg."""
        with self.lock:
            s = self.songs.get(sid)
            if not s:
                return
            src = self.path(s)
            if not os.path.exists(src):
                return
            ext = os.path.splitext(s["file"])[1]
            target_name = s["file"]
            if settings.get("smartNames") and s.get("title"):
                target_name = safe_filename((s["artist"] + " - " if s.get("artist") else "") + s["title"]) + ext
            target = os.path.join(self.dir, target_name)
            if target_name.lower() != s["file"].lower() and os.path.exists(target):
                target_name, target = s["file"], src  # name taken by another file: keep current name
        meta = []
        for key, val in (("title", s.get("title")), ("artist", s.get("artist")),
                         ("date", s.get("year")), ("genre", s.get("genre"))):
            if val:
                meta += ["-metadata", "%s=%s" % (key, val)]
        tmp = os.path.join(self.dir, ".niggun", "tagging" + ext)
        cover = os.path.join(self.data_dir, "covers", (s.get("videoId") or s["id"]) + ".jpg")
        try:
            if meta:
                if ext.lower() == ".mp3" and s.get("squareCover") and os.path.isfile(cover):
                    # replace the 16:9 video frame with the square album artwork
                    args = [FFMPEG, "-y", "-v", "error", "-i", src, "-i", cover, "-map", "0:a", "-map", "1:v", "-c", "copy",
                            "-disposition:v", "attached_pic", "-metadata:s:v", "comment=Cover (front)", "-id3v2_version", "3"]
                else:
                    args = [FFMPEG, "-y", "-v", "error", "-i", src, "-map", "0", "-c", "copy"]
                    if ext.lower() == ".mp3":
                        args += ["-id3v2_version", "3"]
                p = subprocess.run(args + meta + [tmp], capture_output=True, timeout=120, creationflags=NOWIN)
                if p.returncode == 0 and os.path.getsize(tmp) > 1000:
                    os.replace(tmp, src)
            if target != src:
                old = s["file"]
                os.rename(src, target)
                with self.lock:
                    s["file"] = target_name
                self.remove_view_links(old)
        except Exception as e:
            log_error("tag %s: %s" % (s["file"], e))
            try:
                os.remove(tmp)
            except OSError:
                pass

    # -- classification
    def queue_classify(self, ids=None, force=False):
        with self.lock:
            if ids is None:  # unclassified songs, and songs classified by an older algorithm
                ids = [k for k, s in self.songs.items()
                       if not s.get("classified") or (s.get("clsVer") not in (CLASSIFY_VERSION, RECHECK_VERSION) and not s.get("edited"))
                       or (not s.get("matched") and s.get("clsVer") != RECHECK_VERSION and not s.get("edited"))]
            for sid in ids:
                if force and sid in self.songs:
                    self.songs[sid]["classified"] = False
                if sid not in self._classify_q:
                    self._classify_q.append(sid)
            self.classify["total"] = self.classify["done"] + len(self._classify_q)
            if not self.classify["running"] and self._classify_q:
                self.classify["running"] = True
                threading.Thread(target=self._classify_worker, daemon=True).start()

    def _classify_worker(self):
        try:
            while True:
                with self.lock:
                    if not self._classify_q:
                        break
                    sid = self._classify_q.pop(0)
                    s = self.songs.get(sid)
                    if not s or s.get("edited") and s.get("classified"):
                        self.classify["done"] += 1
                        continue
                    title, artist, channel = s["title"], s.get("artist", ""), s.get("channel", "")
                    vid, yt = s.get("videoId"), s.get("ytTitle")
                    self.classify["current"] = (artist + " - " if artist else "") + title
                # Match from the original YouTube title (our stored name may come from an earlier, wrong match)
                if vid and not yt:
                    try:
                        url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote("https://www.youtube.com/watch?v=" + vid)
                        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=10) as resp:
                            o = json.loads(resp.read().decode("utf-8"))
                        yt = o.get("title") or ""
                        with self.lock:
                            s["ytTitle"] = yt
                            s["channel"] = channel = s.get("channel") or o.get("author_name", "")
                    except Exception:
                        yt = ""
                if yt:
                    title, artist = PY_CLEAN_RE.sub("", yt).strip(), ""
                r = lookup_song(title, artist, channel)
                with self.lock:
                    s = self.songs.get(sid)
                    if not s:
                        continue
                    if r["matched"]:
                        s["artist"], s["title"] = r["artist"], r["track"]
                    elif not s.get("edited"):
                        pa, pt = split_title(title)
                        if pa and (not s.get("artist") or norm(s["artist"]) == norm(pa)):
                            s["artist"], s["title"] = pa, base_title(pt) or pt
                    s["year"] = r["year"] or s.get("year")
                    if not s["year"] and s.get("uploadYear") and s["uploadYear"] >= time.localtime().tm_year - 1:
                        s["year"] = s["uploadYear"]  # a new release: the upload year is the release year
                    s["clsVer"] = CLASSIFY_VERSION if r["matched"] else RECHECK_VERSION
                    s["genre"] = r["genre"] or s.get("genre") or ""
                    s["rawGenre"] = r["rawGenre"]
                    s["classified"] = True
                    s["matched"] = r["matched"]
                    vid = s.get("videoId") or sid
                if r["art"]:
                    try:
                        req = urllib.request.Request(r["art"], headers={"User-Agent": UA})
                        with urllib.request.urlopen(req, timeout=20) as resp:
                            data = resp.read()
                        if len(data) > 2000:
                            with open(os.path.join(self.data_dir, "covers", vid + ".jpg"), "wb") as f:
                                f.write(data)
                            s["squareCover"] = True
                    except Exception as e:
                        log_error("art: %s" % e)
                self.apply_names_and_tags(sid)
                with self.lock:
                    self.classify["done"] += 1
                    self.save()
        except Exception as e:
            log_error("classify: %s" % e)
        finally:
            with self.lock:
                self.classify["running"] = False
                self.classify["current"] = ""
                if not self._classify_q:
                    self.classify["done"] = self.classify["total"] = 0
            self.save()
            self.organize_soon()

    # -- folder views (hard links)
    VIEWS = (("byDecade", "לפי עשור"), ("byGenre", "לפי ז'אנר"))

    def organize_soon(self):
        if self._org_timer:
            self._org_timer.cancel()
        self._org_timer = threading.Timer(1.5, self.organize)
        self._org_timer.daemon = True
        self._org_timer.start()

    def _views_record(self):
        return os.path.join(self.data_dir, "views.json")

    def remove_view_links(self, file_name):
        rec = read_json(self._views_record(), {"links": []})
        keep = []
        for link in rec["links"]:
            if os.path.basename(link).lower() == file_name.lower():
                try:
                    os.remove(os.path.join(self.dir, link))
                except OSError:
                    pass
            else:
                keep.append(link)
        rec["links"] = keep
        try:
            write_json(self._views_record(), rec)
        except Exception:
            pass

    def organize(self):
        """Rebuild "לפי עשור" / "לפי ז'אנר": every song appears there as a hard
        link (same file, no extra disk space) inside its decade/genre folder."""
        with self.lock:
            if not os.path.isdir(self.dir):
                return {"ok": False}
            rec = read_json(self._views_record(), {"links": []})
            for link in rec["links"]:
                try:
                    os.remove(os.path.join(self.dir, link))
                except OSError:
                    pass
            links, errors = [], 0
            for key, folder in self.VIEWS:
                base = os.path.join(self.dir, folder)
                if settings.get(key):
                    for s in self.songs.values():
                        sub = decade_of(s.get("year")) if key == "byDecade" else s.get("genre")
                        sub = safe_filename(sub or "לא מסווג")
                        d = os.path.join(base, sub)
                        os.makedirs(d, exist_ok=True)
                        rel = os.path.join(folder, sub, s["file"])
                        try:
                            if not os.path.exists(os.path.join(self.dir, rel)):
                                os.link(self.path(s), os.path.join(self.dir, rel))
                            links.append(rel)
                        except OSError:
                            errors += 1
                if os.path.isdir(base):  # drop empty sub-folders and the view itself if empty
                    for sub in os.listdir(base):
                        p = os.path.join(base, sub)
                        if os.path.isdir(p) and not os.listdir(p):
                            os.rmdir(p)
                    if not os.listdir(base):
                        os.rmdir(base)
            rec["links"] = links
            write_json(self._views_record(), rec)
            return {"ok": True, "links": len(links), "errors": errors}


library = Library()


# ---------------------------------------------------------------- favourites, playlists, plays

class Lists:
    """Per-library (so per device) favourites, playlists and listening history:
    <music folder>/.niggun/playlists.json"""
    def __init__(self):
        self.lock = threading.Lock()
        self.version = 0

    def _path(self):
        return os.path.join(library.data_dir, "playlists.json")

    def get(self):
        d = read_json(self._path(), {})
        d.setdefault("favorites", [])
        d.setdefault("playlists", [])
        d.setdefault("plays", {})
        d.setdefault("artistMerge", [])
        return d

    def change(self, fn):
        with self.lock:
            d = self.get()
            result = fn(d)
            os.makedirs(library.data_dir, exist_ok=True)
            write_json(self._path(), d)
            self.version += 1
        backup_auto()
        return result

    def favorite(self, sid, on):
        def f(d):
            fav = [x for x in d["favorites"] if x != sid]
            if on:
                fav.insert(0, sid)
            d["favorites"] = fav
        self.change(f)

    def create(self, name, ids=None):
        pid = "p" + secrets.token_hex(4)
        self.change(lambda d: d["playlists"].append({"id": pid, "name": (name or "פלייליסט חדש").strip()[:60],
                                                     "songs": list(ids or []), "created": now_ms()}))
        return pid

    def _pl(self, d, pid):
        return next((p for p in d["playlists"] if p["id"] == pid), None)

    def update(self, pid, action, b):
        def f(d):
            pl = self._pl(d, pid)
            if not pl:
                return False
            if action == "rename":
                pl["name"] = str(b.get("name") or pl["name"]).strip()[:60]
            elif action == "delete":
                d["playlists"].remove(pl)
            elif action == "add":
                for sid in b.get("ids", []):
                    if sid not in pl["songs"]:
                        pl["songs"].append(sid)
            elif action == "remove":
                pl["songs"] = [x for x in pl["songs"] if x not in set(b.get("ids", []))]
            elif action == "order":
                pl["songs"] = [x for x in b.get("ids", []) if x in pl["songs"]]
            return True
        return self.change(f)

    def artist_merge(self, frm, to, on):
        """An artist the user joined by hand to another one (the same name in Hebrew and English, a nickname)."""
        frm, to = str(frm or "").strip()[:120], str(to or "").strip()[:120]
        if not frm:
            return False

        def f(d):
            d["artistMerge"] = [p for p in d["artistMerge"] if p[0] != frm]
            if on and to and to != frm:
                d["artistMerge"].append([frm, to])
            return True
        return self.change(f)

    def played(self, sid, secs=0):
        def f(d):
            p = d["plays"].setdefault(sid, {"count": 0, "last": 0})
            p["count"] += 1
            p["last"] = now_ms()
            month = time.strftime("%Y-%m")  # for the yearly summary
            m = d.setdefault("months", {}).setdefault(month, {})
            m[sid] = m.get(sid, 0) + 1
            listen = d.setdefault("listen", {})
            listen[month] = listen.get(month, 0) + max(0, min(int(secs or 0), 3600))
        self.change(f)


lists = Lists()


# ---------------------------------------------------------------- backup and restore
# Favourites, playlists, listening history and the look of the app, in one file in the music folder:
# a new one every day (the last 7 are kept) and whenever the user asks. Restoring adds to what is
# there and never deletes; restoring the same file twice changes nothing.

BACKUP_DIR_NAME = "Rez - גיבויים"
UI_PREFS = ("theme", "xfade", "bigUi", "sort", "view", "npLyrics", "shuffle", "repeat", "vol")
_backup_last = {"t": 0.0}


def backup_dir():
    return os.path.join(library.dir, BACKUP_DIR_NAME)


def backup_make(auto=False):
    d = lists.get()
    if not (d["favorites"] or d["playlists"] or d["plays"]):
        return None
    ids = set(d["favorites"]) | set(d["plays"]) | {i for pl in d["playlists"] for i in pl["songs"]}
    with library.lock:
        songs = {sid: {"videoId": x.get("videoId"), "artist": x.get("artist", ""), "title": x.get("title", ""), "file": x.get("file", "")}
                 for sid, x in library.songs.items() if sid in ids}
    data = {"app": "rez", "kind": "backup", "v": 1, "created": now_ms(), "from": "המחשב" if IS_WIN else device_name(),
            "lists": d, "songs": songs, "prefs": settings.get("uiPrefs") or {}}
    folder = backup_dir()
    os.makedirs(folder, exist_ok=True)
    # the day's automatic copy is kept up to date during the day; a manual one is a new file each time
    name = "auto-rez-backup-" + time.strftime("%Y-%m-%d") + ".json" if auto else "rez-backup-" + time.strftime("%Y-%m-%d_%H%M%S") + ".json"
    write_json(os.path.join(folder, name), data)
    if auto:
        old = sorted(f for f in os.listdir(folder) if f.startswith("auto-rez-backup-") and f.endswith(".json"))
        for f in old[:-7]:
            try:
                os.remove(os.path.join(folder, f))
            except OSError:
                pass
    return name


def backup_auto():
    """After the lists changed: the day's copy, refreshed at most every 10 minutes."""
    if time.time() - _backup_last["t"] < 600 or not library.dir:
        return
    _backup_last["t"] = time.time()
    try:
        backup_make(auto=True)
    except Exception as e:
        log_error("backup: %s" % e)


def backup_list():
    folder = backup_dir()
    out = []
    if os.path.isdir(folder):
        for f in os.listdir(folder):
            if not f.lower().endswith(".json"):
                continue
            d = read_json(os.path.join(folder, f), {})
            if d.get("app") != "rez" or d.get("kind") != "backup":
                continue
            ls = d.get("lists") or {}
            out.append({"name": f, "created": d.get("created") or 0, "from": d.get("from", ""), "auto": f.startswith("auto-"),
                        "favorites": len(ls.get("favorites") or []), "playlists": len(ls.get("playlists") or []),
                        "plays": len(ls.get("plays") or {})})
    out.sort(key=lambda x: -x["created"])
    return out


def backup_restore(name):
    name = os.path.basename(name or "")
    data = read_json(os.path.join(backup_dir(), name), {})
    if data.get("app") != "rez" or data.get("kind") != "backup":
        return {"ok": False, "error": "הקובץ הזה הוא לא גיבוי של Rez"}
    src, bsongs = data.get("lists") or {}, data.get("songs") or {}
    with library.lock:
        local = list(library.songs.values())
    have = {x["id"] for x in local}
    by_vid = {x["videoId"]: x["id"] for x in local if x.get("videoId")}
    by_key = {norm(x.get("artist", "")) + "|" + norm(x.get("title", "")): x["id"] for x in local}
    by_file = {x["file"].lower(): x["id"] for x in local if x.get("file")}

    def local_id(i):
        """The same song on this device, even if its id here is different (another phone, a new install)."""
        if i in have:
            return i
        b = bsongs.get(i) or {}
        return (by_vid.get(b.get("videoId")) or by_key.get(norm(b.get("artist", "")) + "|" + norm(b.get("title", "")))
                or by_file.get((b.get("file") or "").lower()) or i)

    counts = {"favorites": 0, "playlists": 0}

    def f(d):
        for i in src.get("favorites") or []:
            m = local_id(i)
            if m not in d["favorites"]:
                d["favorites"].append(m)
                counts["favorites"] += 1
        for pl in src.get("playlists") or []:
            ids = []
            for i in pl.get("songs") or []:
                m = local_id(i)
                if m not in ids:
                    ids.append(m)
            mine = next((x for x in d["playlists"] if x["name"] == pl.get("name")), None)
            if mine:
                mine["songs"] += [i for i in ids if i not in mine["songs"]]
            else:
                d["playlists"].append({"id": "p" + secrets.token_hex(4), "name": str(pl.get("name") or "פלייליסט")[:60],
                                       "songs": ids, "created": pl.get("created") or now_ms()})
                counts["playlists"] += 1
        for i, pc in (src.get("plays") or {}).items():
            cur = d["plays"].setdefault(local_id(i), {"count": 0, "last": 0})
            cur["count"] = max(cur["count"], int(pc.get("count") or 0))
            cur["last"] = max(cur["last"], int(pc.get("last") or 0))
        for ym, mm in (src.get("months") or {}).items():
            dm = d.setdefault("months", {}).setdefault(ym, {})
            for i, n in mm.items():
                k = local_id(i)
                dm[k] = max(dm.get(k, 0), int(n or 0))
        for ym, secs in (src.get("listen") or {}).items():
            dl = d.setdefault("listen", {})
            dl[ym] = max(dl.get(ym, 0), int(secs or 0))
        mine = {p[0] for p in d["artistMerge"]}
        for p in src.get("artistMerge") or []:
            if isinstance(p, list) and len(p) == 2 and p[0] not in mine:
                d["artistMerge"].append([str(p[0])[:120], str(p[1])[:120]])
    lists.change(f)
    return dict(ok=True, prefs=data.get("prefs") or {}, **counts)


# ---------------------------------------------------------------- synced lyrics (LRCLIB)

def _parse_lrc(text):
    out = []
    for line in (text or "").splitlines():
        stamps = re.findall(r"\[(\d+):(\d+(?:\.\d+)?)\]", line)
        words = re.sub(r"\[[^\]]*\]", "", line).strip()
        for m, sec in stamps:
            out.append([round(int(m) * 60 + float(sec), 2), words])
    return sorted(out)


def get_lyrics(sid, duration=0):
    """Lyrics for a song, synced when available. Cached in .niggun/lyrics so they work offline."""
    s = library.songs.get(sid)
    if not s:
        return {"ok": False}
    folder = os.path.join(library.data_dir, "lyrics")
    cache = os.path.join(folder, re.sub(r"[^\w-]", "_", sid) + ".json")
    hit = read_json(cache, None)
    if hit and (hit.get("synced") or hit.get("plain") or now_ms() - hit.get("checked", 0) < 7 * 86400000):
        return hit
    artist, title = s.get("artist", ""), base_title(s.get("title", ""))
    res = {"ok": True, "synced": [], "plain": "", "instrumental": False, "checked": now_ms()}
    best = None
    try:
        params = {"artist_name": artist, "track_name": title}
        if duration:
            params["duration"] = int(round(duration))
        try:
            best = http_json("https://lrclib.net/api/get?" + urllib.parse.urlencode(params), "lrc", 0.3)
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
        if not best or not (best.get("syncedLyrics") or best.get("plainLyrics")):
            found = http_json("https://lrclib.net/api/search?" + urllib.parse.urlencode(
                {"track_name": title, "artist_name": artist} if artist else {"q": title}), "lrc", 0.3) or []
            scored = []
            for r in found:
                sc = similar(r.get("trackName"), title) * 2 + (similar(r.get("artistName"), artist) if artist else 0.5)
                if duration and r.get("duration"):
                    sc += 1 if abs(r["duration"] - duration) <= 4 else 0.3 if abs(r["duration"] - duration) <= 12 else -1
                if r.get("syncedLyrics"):
                    sc += 0.3
                scored.append((sc, r))
            scored.sort(key=lambda x: -x[0])
            best = scored[0][1] if scored and scored[0][0] >= 1.8 else None
    except Exception as e:
        log_error("lyrics %s: %s" % (title, e))
        return {"ok": False, "error": "אין חיבור לשרת המילים"}
    if best:
        res["synced"] = _parse_lrc(best.get("syncedLyrics"))
        res["plain"] = best.get("plainLyrics") or ""
        res["instrumental"] = bool(best.get("instrumental"))
    os.makedirs(folder, exist_ok=True)
    write_json(cache, res)
    return res


# ---------------------------------------------------------------- downloads

class Downloader:
    def __init__(self):
        self.items = []
        self.lock = threading.RLock()
        self.next_id = 1
        self.running = False
        self.stop_flag = False
        self.proc = None
        self.current = None
        self.session = {}
        self.wake = threading.Event()
        self.meta_q = queue.Queue()
        threading.Thread(target=self._worker, daemon=True).start()
        threading.Thread(target=self._resolver, daemon=True).start()
        threading.Thread(target=self._meta_worker, daemon=True).start()

    def public(self):
        with self.lock:
            return [{k: v for k, v in it.items() if k != "log"} for it in self.items]

    def add(self, entries):
        added = []
        with self.lock:
            have = {it.get("videoId") for it in self.items} | {(it.get("query") or "").lower() for it in self.items}
            for e in entries:
                vid, q = e.get("videoId"), (e.get("query") or "").strip()
                if (vid and vid in have) or (q and q.lower() in have):
                    continue
                it = {"id": self.next_id, "videoId": vid or None, "query": q or None,
                      "title": e.get("title", ""), "channel": e.get("channel", ""), "duration": e.get("duration"),
                      "status": "pending" if vid else "resolving", "progress": 0, "stage": "", "error": "",
                      "file": "", "kind": settings["kind"], "exists": False, "force": False, "log": "", "lowQuality": False,
                      "match": e.get("match")}
                self.next_id += 1
                self.items.append(it)
                added.append(it)
                if vid and not it["title"]:
                    self.meta_q.put(it)
        self.refresh_exists()
        self.wake.set()
        return len(added)

    def refresh_exists(self):
        with self.lock:
            for it in self.items:
                if it["status"] in ("pending", "cancelled") and it.get("videoId"):
                    it["exists"] = bool(library.find_video(settings["kind"], it["videoId"]))

    def item_action(self, iid, action):
        with self.lock:
            it = next((x for x in self.items if x["id"] == iid), None)
            if not it:
                return
            if action == "remove" and it["status"] != "running":
                self.items.remove(it)
            elif action in ("retry", "force"):
                it["force"] = action == "force"
                it["status"] = "pending" if it.get("videoId") else "resolving"
                it["error"] = ""
                self.wake.set()

    def retry_failed(self):
        with self.lock:
            n = 0
            for it in self.items:
                if it["status"] == "failed":
                    it.update({"status": "pending" if it.get("videoId") else "resolving", "error": "", "force": False})
                    n += 1
        if n:
            self.start()
        return n

    def clear(self, what):
        with self.lock:
            if what == "done":
                self.items = [x for x in self.items if x["status"] not in ("done", "skipped")]
            elif not self.running:
                self.items = []

    def start(self):
        with self.lock:
            if self.running:
                return
            for it in self.items:
                if it["status"] == "cancelled":
                    it["status"] = "pending"
            self.running = True
            self.stop_flag = False
            self.session = {"done": 0, "skipped": 0, "failed": 0, "started": now_ms()}
        wake_lock(True)
        self.wake.set()

    def stop(self):
        with self.lock:
            if not self.running:
                return
            self.stop_flag = True
            if self.current:
                self.current["status"] = "cancelled"
                self.current["stage"] = ""
                self.current["progress"] = 0
            proc = self.proc
        kill_tree(proc)

    # -- background threads
    def _meta_worker(self):
        while True:
            it = self.meta_q.get()
            if it.get("title"):
                continue
            try:
                url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote("https://www.youtube.com/watch?v=" + it["videoId"])
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=10) as r:
                    o = json.loads(r.read().decode("utf-8"))
                it["title"] = it["title"] or o.get("title", "")
                it["channel"] = it["channel"] or o.get("author_name", "")
            except urllib.error.HTTPError as e:
                if e.code in (400, 404):
                    it["warn"] = "ייתכן שהסרטון הוסר או שהוא פרטי"
            except Exception:
                pass

    def _resolver(self):
        while True:
            time.sleep(0.4)
            with self.lock:
                it = next((x for x in self.items if x["status"] == "resolving" and not x.get("_resolving")), None)
                if it:
                    it["_resolving"] = True
            if not it:
                continue
            try:
                m = it.get("match") or {}
                p = subprocess.run([YTDLP, "--no-update", "--encoding", "utf-8", "--flat-playlist", "--print",
                                    "%(id)s|%(title)s|%(channel)s|%(duration)s", ("ytsearch6:" if m else "ytsearch1:") + it["query"]],
                                   capture_output=True, timeout=120, creationflags=NOWIN)
                rows = [l.split("|") for l in p.stdout.decode("utf-8", "replace").splitlines() if l.strip()]
                parts = rows[0] if rows else []
                if m and rows:
                    cands = [{"id": r[0], "title": r[1], "channel": r[2] if len(r) > 2 else "",
                              "duration": float(r[3]) if len(r) > 3 and re.match(r"^[\d.]+$", r[3]) else 0}
                             for r in rows if len(r) >= 2 and re.match(r"^[A-Za-z0-9_-]{11}$", r[0])]
                    best = pick_youtube(cands, m.get("artist", ""), m.get("track", ""), m.get("duration") or 0)
                    if best:
                        parts = [best["id"], best["title"], best["channel"], str(best["duration"] or "")]
                with self.lock:
                    if it not in self.items:
                        continue
                    if p.returncode == 0 and len(parts) >= 2 and re.match(r"^[A-Za-z0-9_-]{11}$", parts[0]):
                        if any(x is not it and x.get("videoId") == parts[0] for x in self.items):
                            self.items.remove(it)
                            continue
                        it.update({"videoId": parts[0], "title": parts[1], "channel": parts[2] if len(parts) > 2 else "",
                                   "duration": float(parts[3]) if len(parts) > 3 and re.match(r"^[\d.]+$", parts[3]) else None,
                                   "status": "pending"})
                        it["exists"] = bool(library.find_video(settings["kind"], it["videoId"]))
                    else:
                        it.update({"status": "failed", "error": "לא נמצא שיר מתאים בחיפוש",
                                   "log": (p.stdout + p.stderr).decode("utf-8", "replace")})
            except Exception as e:
                it.update({"status": "failed", "error": "החיפוש נכשל", "log": str(e)})
            finally:
                it.pop("_resolving", None)
            self.wake.set()

    def _worker(self):
        while True:
            self.wake.wait(1.0)
            self.wake.clear()
            while True:
                with self.lock:
                    if not self.running:
                        break
                    if self.stop_flag:
                        self.running = False
                        wake_lock(False)
                        break
                    it = next((x for x in self.items if x["status"] == "pending"), None)
                    if not it:
                        if any(x["status"] == "resolving" for x in self.items):
                            break
                        self.running = False
                        self.session["ended"] = now_ms()
                        wake_lock(False)
                        break
                    it["kind"] = settings["kind"]
                    existing = library.find_video(it["kind"], it["videoId"]) if settings["skipExisting"] and not it["force"] else None
                    if existing:
                        it.update({"status": "skipped", "file": library.path(existing)})
                        self.session["skipped"] += 1
                        continue
                    self.current = it
                try:
                    self._download(it)
                except Exception as e:
                    log_error("download: %s" % e)
                    it.update({"status": "failed", "error": "שגיאה פנימית: %s" % e})
                with self.lock:
                    self.current = None
                    self.proc = None

    def _cmd(self, it, job, opts):
        out = settings["outDir"]
        a = [YTDLP, "--no-update", "--newline", "--color", "never", "--encoding", "utf-8", "--no-playlist", "--no-mtime",
             "--progress-template", "download:[[P]]%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
             "--ffmpeg-location", BIN_DIR, "-P", out, "-P", "temp:" + os.path.join(job, "tmp"),
             "-o", "%(title).150B.%(ext)s" if settings["cleanNames"] else "%(title).150B [%(id)s].%(ext)s",
             "-o", "thumbnail:" + os.path.join(out, ".niggun", "covers", "%(id)s.%(ext)s")]
        if settings["cleanNames"]:
            a += ["--replace-in-metadata", "title", CLEAN_TITLE_RE, "",
                  "--replace-in-metadata", "title", r"\s{2,}", " ",
                  "--replace-in-metadata", "title", r"^\s+|\s+$", ""]
        if settings["embedMeta"]:
            a += ["--parse-metadata", "title:(?P<artist>.+?)\\s+[-–—]\\s+(?P<track>.+)",
                  "--embed-metadata", "--embed-thumbnail"]
        a += ["--write-thumbnail", "--convert-thumbnails", "jpg"]
        if it.get("force"):
            a.append("--force-overwrites")
        a += ["--print-to-file", "after_move:%(id)s|%(filepath)s|%(title)s|%(channel)s|%(duration)s|%(upload_date)s",
              os.path.join(job, "result.txt")]
        if it["kind"] == "mp4":
            h = settings["mp4Quality"]
            if h == "max":
                a += ["-f", "bv*+ba/b", "--merge-output-format", "mp4"]
            else:
                lim = "[height<=%s]" % h
                a += ["-f", "bv*{0}[vcodec^=avc1]+ba[ext=m4a]/bv*{0}[ext=mp4]+ba[ext=m4a]/b{0}[ext=mp4]/bv*{0}+ba/b{0}/b".format(lim),
                      "--merge-output-format", "mp4"]
        else:
            a += ["-x", "--audio-format", "mp3", "--audio-quality", settings["mp3Quality"]]
        if opts.get("compat"):
            a += ["--extractor-args", "youtube:player_client=android,web"]
        elif NODE and modern_engine():
            a += ["--js-runtimes", "node:" + NODE]
        if opts.get("cookies"):
            a += ["--cookies", COOKIES]
        a.append("https://www.youtube.com/watch?v=" + it["videoId"])
        return a

    def _download(self, it):
        os.makedirs(os.path.join(settings["outDir"], ".niggun", "covers"), exist_ok=True)
        set_hidden(os.path.join(settings["outDir"], ".niggun"))
        opts = {"compat": False, "cookies": False, "switched": False}
        prev = ""
        while True:
            job = os.path.join(LOCAL, "jobs", "%d_%d" % (it["id"], now_ms()))
            os.makedirs(os.path.join(job, "tmp"), exist_ok=True)
            args = self._cmd(it, job, opts)
            it.update({"status": "running", "progress": 0, "stage": "מנסה שוב בדרך אחרת…" if prev else "מתחבר ליוטיוב…", "error": ""})
            with self.lock:
                if self.stop_flag:
                    return
                self.proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, creationflags=NOWIN,
                                             start_new_session=not IS_WIN)
            lines, parts = [], 0
            header = prev + "> " + subprocess.list2cmdline(args) + "\n\n"
            for raw in self.proc.stdout:
                line = raw.decode("utf-8", "replace").rstrip()
                if line.startswith("[[P]]"):
                    f = (line[5:].split("|") + ["", "", ""])[:3]
                    try:
                        pct = float(f[0].strip().rstrip("%"))
                    except ValueError:
                        pct = 0.0
                    txt = "%d%%" % pct
                    if f[1].strip() and "Unknown" not in f[1] and "N/A" not in f[1]:
                        txt += " · " + f[1].strip().replace("iB", "B")
                    if f[2].strip() and "Unknown" not in f[2] and "N/A" not in f[2]:
                        txt += " · נותרו " + f[2].strip()
                    if it["kind"] == "mp4":
                        it["progress"], it["stage"] = (85 + pct * .1, "מוריד שמע · " + txt) if parts >= 2 else (pct * .85, "מוריד וידאו · " + txt)
                    else:
                        it["progress"], it["stage"] = pct * .9, "מוריד · " + txt
                    continue
                lines.append(line)
                if line.startswith("[download] Destination:"):
                    parts += 1
                for tag, pct, txt in (("[ExtractAudio]", 92, "ממיר ל-MP3…"), ("[Merger]", 95, "מחבר וידאו ושמע…"),
                                      ("[Metadata]", 96, "מוסיף פרטי שיר…"), ("[EmbedThumbnail]", 97, "מוסיף תמונת עטיפה…"),
                                      ("[MoveFiles]", 99, "שומר בתיקייה…")):
                    if line.startswith(tag):
                        it["progress"], it["stage"] = pct, txt
                if line.startswith("[youtube]") and it["progress"] < 1:
                    it["stage"] = "מאתר את הסרטון…"
                it["log"] = header + "\n".join(lines[-400:])
            code = self.proc.wait()
            log = "\n".join(lines)
            it["log"] = header + "\n".join(lines[-400:])
            res = os.path.join(job, "result.txt")
            result = ""
            if os.path.exists(res):
                rl = [l for l in open(res, encoding="utf-8", errors="replace").read().splitlines() if l.strip()]
                result = rl[-1] if rl else ""
            shutil.rmtree(job, ignore_errors=True)
            if self.stop_flag or it["status"] == "cancelled":
                it["status"] = "cancelled"
                return
            if code == 0 and result:
                p = result.split("|")
                path = p[1]
                up = p[5] if len(p) > 5 else ""
                it.update({"status": "done", "progress": 100, "stage": "", "file": path, "exists": False,
                           "lowQuality": bool(opts["compat"]), "force": False})
                self.session["done"] += 1
                try:
                    dur = float(p[4]) if len(p) > 4 and re.match(r"^[\d.]+$", p[4]) else None
                    library.add_download({"videoId": p[0], "file": path, "title": p[2], "channel": p[3], "duration": dur,
                                          "uploadDate": up, "kind": it["kind"], "lowQuality": bool(opts["compat"])})
                except Exception as e:
                    log_error("library add: %s" % e)
                return
            blocked = re.search(r"HTTP Error 403|Requested format is not available|No video formats found|nsig extraction failed|Signature extraction failed", log)
            if blocked and not opts["switched"]:
                prev = it["log"] + "\n\n========== ניסיון חוזר " + ("במצב רגיל" if opts["compat"] else "במצב תואם (איכות מופחתת)") + " ==========\n\n"
                opts = {"compat": not opts["compat"], "cookies": opts["cookies"], "switched": True}
                continue
            if not opts["cookies"] and os.path.exists(COOKIES) and re.search(r"(?i)sign in|login required|private video|members-only|confirm your age|age-restricted", log):
                prev = it["log"] + "\n\n========== ניסיון חוזר עם cookies.txt ==========\n\n"
                opts = dict(opts, cookies=True)
                continue
            it.update({"status": "failed", "stage": "", "force": False,
                       "error": "יוטיוב חוסם את השיר הזה בגרסת המנוע הנוכחית – עדכן את המנוע בהגדרות" if blocked else friendly_error(log, code)})
            self.session["failed"] += 1
            return


def friendly_error(t, code):
    checks = [
        (r"getaddrinfo|Failed to resolve|Network is unreachable|timed out|Connection (reset|refused|aborted)", "אין חיבור לאינטרנט, או שהחיבור נקטע"),
        (r"cookies are no longer valid", "קובץ cookies.txt פג תוקף"),
        (r"not a bot", "יוטיוב ביקש אימות (בדיקת בוט). נסה שוב מאוחר יותר"),
        (r"confirm your age|age-restricted|inappropriate for some users", "סרטון מוגבל גיל – נדרש cookies.txt תקף"),
        (r"Private video", "הסרטון פרטי"),
        (r"members-only|Join this channel", "הסרטון זמין לחברי ערוץ בלבד"),
        (r"Video unavailable|This video is not available|has been removed|terminated", "הסרטון לא זמין (הוסר או חסום)"),
        (r"No space left|Errno 28", "אין מקום פנוי בדיסק"),
        (r"Permission denied|Errno 13", "אין הרשאת כתיבה לתיקיית השמירה"),
    ]
    for rx, msg in checks:
        if re.search(rx, t, re.I):
            return msg
    m = re.findall(r"ERROR:\s*(.+)", t)
    return ("שגיאה: " + m[-1][:140]) if m else "ההורדה נכשלה (קוד %s)" % code


downloader = None


# ---------------------------------------------------------------- suggestions (YouTube Mixes)

class Suggestions:
    def __init__(self):
        self.lock = threading.Lock()
        self.state = {"running": False, "done": 0, "total": 0, "label": "", "years": 0}
        self.results = {}
        self.stop_flag = False

    def start(self, seeds, label):
        with self.lock:
            if self.state["running"]:
                return False
            self.results = {}
            self.stop_flag = False
            self.state = {"running": True, "done": 0, "total": len(seeds), "label": label, "years": 0, "phase": "mixes"}
        threading.Thread(target=self._work, args=(seeds,), daemon=True).start()
        return True

    def _work(self, seeds):
        have_ids = {s.get("videoId") for s in library.list()} | {it.get("videoId") for it in downloader.items}
        have_keys = library.norm_keys()
        seen_keys = {}
        try:
            for seed in seeds:
                if self.stop_flag:
                    break
                vid = seed["videoId"]
                try:
                    p = subprocess.run([YTDLP, "--no-update", "--encoding", "utf-8", "--flat-playlist", "--playlist-end", "40",
                                        "--print", "%(id)s|%(title)s|%(channel)s|%(duration)s",
                                        "https://www.youtube.com/watch?v=%s&list=RD%s" % (vid, vid)],
                                       capture_output=True, timeout=120, creationflags=NOWIN)
                    for line in p.stdout.decode("utf-8", "replace").splitlines():
                        parts = line.split("|")
                        if len(parts) < 4 or not re.match(r"^[A-Za-z0-9_-]{11}$", parts[0]) or parts[0] in have_ids:
                            continue
                        try:
                            dur = float(parts[3])
                        except ValueError:
                            dur = 0
                        if dur and (dur < 70 or dur > 900):
                            continue
                        title = PY_CLEAN_RE.sub("", parts[1]).strip()
                        artist, track = split_title(title)
                        key = norm(artist) + "|" + norm(track)
                        if key in have_keys or norm(track) in have_keys or norm(title) in have_keys:
                            continue
                        with self.lock:
                            rid = seen_keys.get(key, parts[0])
                            r = self.results.get(rid)
                            if not r:
                                r = {"videoId": parts[0], "title": title, "artist": artist, "track": track,
                                     "channel": parts[2], "duration": dur, "count": 0, "seeds": [], "year": None, "genre": ""}
                                self.results[rid] = r
                                seen_keys[key] = rid
                            if seed["title"] not in r["seeds"]:
                                r["count"] += 1
                                r["seeds"].append(seed["title"])
                except Exception as e:
                    log_error("mix %s: %s" % (vid, e))
                with self.lock:
                    self.state["done"] += 1
                time.sleep(0.7)
            # identify the year of the strongest suggestions (rate limited)
            with self.lock:
                self.state["phase"] = "years"
                top = sorted(self.results.values(), key=lambda r: -r["count"])[:60]
            for r in top:
                if self.stop_flag:
                    break
                try:
                    info = lookup_song(r["track"], r["artist"], r["channel"])
                    r["year"], r["genre"] = info["year"], info["genre"]
                    if info["matched"]:
                        r["artist"], r["track"] = info["artist"], info["track"]
                except Exception:
                    pass
                with self.lock:
                    self.state["years"] += 1
        finally:
            with self.lock:
                self.state["running"] = False
                self.state["phase"] = "done"

    def public(self):
        with self.lock:
            res = sorted(self.results.values(), key=lambda r: (-r["count"], r["title"]))
            out = []
            for r in res:
                d = dict(r)
                d["decade"] = decade_of(r.get("year"))
                out.append(d)
            return {"state": dict(self.state), "results": out}


suggestions = Suggestions()


# ---------------------------------------------------------------- copy to a USB stick / another folder

export_state = {"running": False, "done": 0, "total": 0, "copied": 0, "skipped": 0, "failed": 0, "bytes": 0, "totalBytes": 0,
                "current": "", "error": "", "dest": "", "finished": False, "stop": False}


def list_drives():
    """Drives to copy to: USB sticks / memory cards first, then other disks (Windows)."""
    out = []
    if not IS_WIN:
        return out
    k32 = ctypes.windll.kernel32
    mask = k32.GetLogicalDrives()
    system = os.environ.get("SystemDrive", "C:").upper()[:1]
    for i in range(26):
        if not mask & (1 << i):
            continue
        letter = chr(65 + i)
        root = letter + ":\\"
        kind = k32.GetDriveTypeW(ctypes.c_wchar_p(root))
        if kind not in (2, 3) or letter == system:  # 2 = removable, 3 = fixed disk
            continue
        name = ctypes.create_unicode_buffer(261)
        try:
            k32.GetVolumeInformationW(ctypes.c_wchar_p(root), name, 261, None, None, None, None, 0)
            usage = shutil.disk_usage(root)
        except OSError:
            continue
        out.append({"path": root, "letter": letter, "label": name.value or "", "removable": kind == 2,
                    "free": usage.free, "total": usage.total})
    out.sort(key=lambda d: (not d["removable"], d["letter"]))
    return out


def _safe_part(name):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", str(name)).strip().rstrip(". ")
    return re.sub(r"\s+", " ", name)[:80] or "שירים"


def export_start(items, dest):
    if export_state["running"]:
        return {"ok": False, "error": "כבר מעתיק – חכה שיסתיים"}
    if not dest or not os.path.isdir(dest):
        return {"ok": False, "error": "התיקייה או הכונן לא נמצאו – בדוק שהדיסק און קי מחובר"}
    jobs, total = [], 0
    with library.lock:
        for it in items:
            s = library.songs.get(it.get("id"))
            if not s:
                continue
            src = library.path(s)
            if not os.path.isfile(src):
                continue
            parts = [_safe_part(p) for p in str(it.get("folder") or "").split("/") if p.strip()]
            dst = os.path.join(dest, *parts, s["file"])
            jobs.append((src, dst, s.get("title") or s["file"]))
            total += os.path.getsize(src)
    if not jobs:
        return {"ok": False, "error": "לא נבחרו שירים"}
    try:
        free = shutil.disk_usage(dest).free
    except OSError:
        free = 0
    if total > free:
        return {"ok": False, "error": "אין מספיק מקום: צריך %s ופנויים רק %s" % (fmt_size(total), fmt_size(free))}
    export_state.update(running=True, done=0, total=len(jobs), copied=0, skipped=0, failed=0, bytes=0, totalBytes=total,
                        current="", error="", dest=dest, finished=False, stop=False)
    threading.Thread(target=_export_run, args=(jobs,), daemon=True).start()
    return {"ok": True}


def fmt_size(n):
    return "%.1fGB" % (n / 1073741824) if n >= 1073741824 else "%dMB" % round(n / 1048576)


def _export_run(jobs):
    try:
        for src, dst, title in jobs:
            if export_state["stop"]:
                break
            export_state["current"] = title
            size = os.path.getsize(src)
            try:
                if os.path.isfile(dst) and os.path.getsize(dst) == size:
                    export_state["skipped"] += 1  # already there from an earlier copy
                else:
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    with open(src, "rb") as fi, open(dst + ".part", "wb") as fo:
                        while True:
                            if export_state["stop"]:
                                break
                            chunk = fi.read(1 << 20)
                            if not chunk:
                                break
                            fo.write(chunk)
                            export_state["bytes"] += len(chunk)
                    if export_state["stop"]:
                        os.remove(dst + ".part")
                        break
                    os.replace(dst + ".part", dst)
                    export_state["copied"] += 1
                    continue
            except OSError as e:
                export_state["failed"] += 1
                export_state["error"] = str(e)
                log_error("export: %s" % e)
            export_state["bytes"] += size
        export_state["done"] = export_state["copied"] + export_state["skipped"] + export_state["failed"]
    finally:
        export_state.update(running=False, finished=True, current="")


# ---------------------------------------------------------------- folder picker / shell

def pick_folder(initial, title="בחר את התיקייה לשמירת השירים"):
    if not IS_WIN:
        return None
    ps = os.path.join(APP_DIR, "app", "pick_folder.ps1")
    try:
        p = subprocess.run(["powershell.exe", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", ps,
                            "-Initial", initial or "", "-Title", title],
                           capture_output=True, timeout=600, creationflags=NOWIN)
        out = p.stdout.decode("utf-8", "replace").strip().splitlines()
        path = out[-1].strip() if out else ""
        return path if path and os.path.isdir(path) else None
    except Exception as e:
        log_error("pick: %s" % e)
        return None


def open_in_explorer(path, select=False):
    if not IS_WIN:
        return
    if select and os.path.exists(path):
        subprocess.Popen(["explorer.exe", "/select,", path])
    else:
        os.makedirs(path, exist_ok=True)
        os.startfile(path)


# ---------------------------------------------------------------- HTTP

def _load_token():
    """On Android the home-screen icon opens the app without the token, so it
    must survive restarts; on Windows every launch gets a fresh one."""
    if IS_WIN:  # (after an update the new server keeps the open window's key)
        return os.environ.pop("REZ_KEEP_TOKEN", "") or secrets.token_urlsafe(24)
    path = os.path.join(LOCAL, "token.txt")
    try:
        with open(path, encoding="utf-8") as f:
            t = f.read().strip()
        if len(t) >= 20:
            return t
    except OSError:
        pass
    t = secrets.token_urlsafe(24)
    os.makedirs(LOCAL, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(t)
    return t


TOKEN = _load_token()
PORT = 0


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    # helpers
    def _authed(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        if host not in ("127.0.0.1", "localhost"):
            return False
        c = http.cookies.SimpleCookie(self.headers.get("Cookie") or "")
        if "niggun" in c and secrets.compare_digest(c["niggun"].value, TOKEN):
            return True
        # the Android app's own requests (e.g. album art for the notification) carry the app key
        t = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("t", [""])[0]
        return key_ok(t)

    def _send(self, code, body=b"", ctype="application/json; charset=utf-8", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"))

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        try:
            return json.loads(self.rfile.read(n).decode("utf-8")) if n else {}
        except Exception:
            return {}

    def _file(self, path, ctype=None):
        size = os.path.getsize(path)
        ctype = ctype or mimetypes.guess_type(path)[0] or "application/octet-stream"
        rng = self.headers.get("Range")
        start, end = 0, size - 1
        if rng:
            m = re.match(r"bytes=(\d*)-(\d*)", rng)
            if m:
                if m.group(1):
                    start = int(m.group(1))
                    if m.group(2):
                        end = min(int(m.group(2)), size - 1)
                elif m.group(2):
                    start = max(0, size - int(m.group(2)))
        length = end - start + 1
        self.send_response(206 if rng else 200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if rng:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        if self.command == "HEAD":
            return
        with open(path, "rb") as f:
            f.seek(start)
            left = length
            try:
                while left > 0:
                    chunk = f.read(min(65536, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
            except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                pass

    # routing
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        global last_seen
        u = urllib.parse.urlparse(self.path)
        path = u.path
        qs = urllib.parse.parse_qs(u.query)
        if path == "/health":
            return self._json({"ok": True, "app": "niggun", "version": APP_INFO["app"], "paired": key_ok(qs.get("t", [""])[0])})
        if path == "/update/apk":
            apk = os.path.join(LOCAL, "niggun.apk")
            if key_ok(qs.get("t", [""])[0]) and os.path.isfile(apk):
                return self._file(apk, "application/vnd.android.package-archive")
            return self._send(404)
        if path in ("/", "/index.html"):
            extra = {}
            t = qs.get("t", [""])[0]
            if t == TOKEN or key_ok(t):
                extra["Set-Cookie"] = "niggun=%s; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict" % TOKEN
            elif not self._authed():
                return self._send(403, "פתח את Rez דרך קובץ ההפעלה".encode("utf-8"), "text/plain; charset=utf-8")
            with open(os.path.join(WEB_DIR, "index.html"), "rb") as f:
                return self._send(200, f.read(), "text/html; charset=utf-8", extra)
        if path in ("/sw.js", "/manifest.webmanifest"):
            f = os.path.join(WEB_DIR, path[1:])
            with open(f, "rb") as fh:
                return self._send(200, fh.read(), "text/javascript; charset=utf-8" if path == "/sw.js" else "application/manifest+json; charset=utf-8")
        if path.startswith("/web/"):
            p = os.path.normpath(os.path.join(WEB_DIR, urllib.parse.unquote(path[5:])))
            if p.startswith(WEB_DIR) and os.path.isfile(p):
                ctype = mimetypes.guess_type(p)[0] or "application/octet-stream"
                if ctype.startswith("text/") or ctype.endswith("javascript"):
                    ctype += "; charset=utf-8"
                with open(p, "rb") as f:
                    return self._send(200, f.read(), ctype)
            return self._send(404)
        if not self._authed():
            return self._send(403)
        last_seen = time.time()
        if path == "/api/state":
            return self._json(state_payload())
        if path == "/api/queue/log":
            iid = int(qs.get("id", ["0"])[0])
            it = next((x for x in downloader.items if x["id"] == iid), None)
            return self._json({"log": (it or {}).get("log", "") or engine.get("lastLog", "")})
        if path == "/api/library":
            return self._json({"songs": library.list(), "genres": GENRES, "dir": library.dir, "version": library.version})
        if path == "/api/lists":
            return self._json(dict(lists.get(), version=lists.version))
        if path.startswith("/api/lyrics/"):
            try:
                d = float(qs.get("d", ["0"])[0] or 0)
            except ValueError:
                d = 0
            return self._json(get_lyrics(urllib.parse.unquote(path[12:]), d))
        if path == "/api/artist-new":
            d = artist_new_public()
            if not d["running"] and time.time() - d["ts"] > 86400 and library.songs:
                threading.Thread(target=artist_new_refresh, daemon=True).start()
                d["running"] = True
            return self._json(d)
        if path == "/api/find":
            try:
                return self._json(find_search(qs.get("q", [""])[0]))
            except Exception as e:
                return self._json({"ok": False, "error": "החיפוש נכשל – בדוק את החיבור לאינטרנט", "results": []})
        if path == "/api/pc/library":
            return self._json(pc_library())
        if path.startswith("/api/pc/cover/"):
            try:
                with urllib.request.urlopen(_pc_url("/niggun/cover", id=urllib.parse.unquote(path[14:])), timeout=10) as r:
                    return self._send(200, r.read(), "image/jpeg", {"Cache-Control": "max-age=86400"})
            except Exception:
                return self._send(404)
        if path == "/api/library/duplicates":
            return self._json({"groups": library.duplicates()})
        if path == "/api/suggest":
            return self._json(suggestions.public())
        if path.startswith("/cover/"):
            sid = urllib.parse.unquote(path[7:])
            s = library.songs.get(sid)
            vid = (s or {}).get("videoId") or sid
            p = os.path.join(library.data_dir, "covers", vid + ".jpg")
            if os.path.isfile(p):
                return self._file(p, "image/jpeg")
            if s and s["file"].lower().endswith(".mp3"):
                pic = read_id3(library.path(s), want_picture=True).get("picture")
                if pic and len(pic[1]) > 500:
                    try:
                        with open(p, "wb") as f:
                            f.write(pic[1])
                    except OSError:
                        pass
                    return self._send(200, pic[1], pic[0])
            return self._send(404)
        if path.startswith("/media/"):
            s = library.songs.get(urllib.parse.unquote(path[7:]))
            if s and os.path.isfile(library.path(s)):
                return self._file(library.path(s), "audio/mpeg" if s["file"].lower().endswith(".mp3") else "video/mp4")
            return self._send(404)
        return self._send(404)

    def do_POST(self):
        global last_seen
        if not self._authed():
            return self._send(403)
        last_seen = time.time()
        path = urllib.parse.urlparse(self.path).path
        b = self._body()
        r = {"ok": True}
        if path == "/api/settings":
            changed_dir = False
            with settings_lock:
                for k, v in b.items():
                    if k in DEFAULTS and type(v) == type(DEFAULTS[k]):
                        if k == "outDir" and v != settings["outDir"]:
                            changed_dir = True
                        settings[k] = v
                save_settings()
            if changed_dir:
                library.open(settings["outDir"])
            if "byDecade" in b or "byGenre" in b or "smartNames" in b:
                library.organize_soon()
            downloader.refresh_exists()
            if "phoneUpdates" in b:
                apply_update_service()
        elif path == "/api/queue/add":
            r["added"] = downloader.add(b.get("entries", []))
        elif path == "/api/queue/start":
            downloader.start()
        elif path == "/api/queue/stop":
            downloader.stop()
        elif path == "/api/queue/item":
            downloader.item_action(int(b.get("id", 0)), b.get("action", ""))
        elif path == "/api/queue/retry-failed":
            r["n"] = downloader.retry_failed()
        elif path == "/api/queue/clear":
            downloader.clear(b.get("what", "done"))
        elif path == "/api/pick-folder":
            r["path"] = pick_folder(settings["outDir"])
        elif path == "/api/devices/set":  # PC: approve / block / allow sending / forget a phone
            with settings_lock:
                devs = settings.setdefault("devices", {})
                d = devs.get(b.get("id", ""))
                if d:
                    if b.get("remove"):
                        devs.pop(b["id"], None)
                    else:
                        if b.get("status") in ("ok", "blocked", "pending"):
                            d["status"] = b["status"]
                        if "send" in b:
                            d["send"] = bool(b["send"])
                    save_settings()
        elif path == "/api/send/now":  # phone: send my downloads to the PC now
            threading.Thread(target=send_to_pc, daemon=True).start()
        elif path == "/api/artist-new/refresh":
            threading.Thread(target=artist_new_refresh, daemon=True).start()
        elif path == "/api/export/drives":
            r["drives"] = list_drives()
        elif path == "/api/export/pick":
            r["path"] = pick_folder(b.get("initial", ""), "בחר לאן להעתיק את השירים")
        elif path == "/api/export/start":
            r.update(export_start(b.get("items") or [], b.get("dest", "")))
        elif path == "/api/export/stop":
            export_state["stop"] = True
        elif path == "/api/export/open":
            if export_state.get("dest") and os.path.isdir(export_state["dest"]):
                open_in_explorer(export_state["dest"])
        elif path == "/api/open":
            target = b.get("path") or settings["outDir"]
            if b.get("songId") and b["songId"] in library.songs:
                target = library.path(library.songs[b["songId"]])
            open_in_explorer(target, bool(b.get("select") or b.get("songId")))
        elif path == "/api/engine/update":
            r["ok"] = engine_update()
        elif path == "/api/library/edit":
            r["song"] = library.edit(b.get("id"), b)
        elif path == "/api/library/delete":
            r["ok"] = library.delete(b.get("id"))
        elif path == "/api/library/classify":
            library.queue_classify(b.get("ids"), force=bool(b.get("ids")))
        elif path == "/api/library/organize":
            r.update(library.organize())
        elif path == "/api/library/rescan":
            library.scan()
            library.queue_classify()
        elif path == "/api/suggest/start":
            seeds = [s for s in library.list() if s.get("videoId") and (not b.get("ids") or s["id"] in b["ids"])]
            random.shuffle(seeds)
            seeds = seeds[: int(b.get("limit") or 40)]
            r["ok"] = suggestions.start([{"videoId": s["videoId"], "title": (s.get("artist", "") + " - " + s["title"]).strip(" -")} for s in seeds],
                                        b.get("label", ""))
        elif path == "/api/suggest/stop":
            suggestions.stop_flag = True
        elif path == "/api/update/check":
            if b.get("code"):
                settings["pcCode"] = str(b["code"]).strip()
                save_settings()
            r.update(update_check(b.get("addr", "")))
        elif path == "/api/sync/start":
            if not sync_state["running"]:
                pls = b.get("playlists") or None
                ids = b.get("ids") or ([] if pls else None)  # only making playlists: copy nothing else
                threading.Thread(target=sync_from_pc, args=(ids, pls), daemon=True).start()
        elif path == "/api/sync/stop":
            sync_state["stop"] = True
        elif path == "/api/trash/empty":
            d = os.path.join(library.dir, ".niggun", "trash")
            shutil.rmtree(d, ignore_errors=True)  # the user confirmed this in the app
        elif path == "/api/update/apply":
            r.update(update_apply())
        elif path == "/api/lists/fav":
            lists.favorite(b.get("id"), bool(b.get("on")))
        elif path == "/api/lists/create":
            r["id"] = lists.create(b.get("name"), b.get("ids"))
        elif path == "/api/lists/artist-merge":
            r["ok"] = lists.artist_merge(b.get("from"), b.get("to"), bool(b.get("on")))
        elif path == "/api/lists/update":
            r["ok"] = lists.update(b.get("pid"), b.get("action"), b)
        elif path == "/api/played":
            lists.played(b.get("id"), b.get("secs") or 0)
        elif path == "/api/prefs":
            prefs = {k: str(v)[:40] for k, v in (b.get("prefs") or {}).items() if k in UI_PREFS}
            if prefs != settings.get("uiPrefs"):
                settings["uiPrefs"] = prefs
                save_settings()
        elif path == "/api/backup/list":
            r["backups"] = backup_list()
            r["folder"] = backup_dir()
        elif path == "/api/backup/make":
            name = backup_make()
            if not name:
                return self._json({"ok": False, "error": "עוד אין מה לגבות – אין מועדפים, פלייליסטים או האזנות"})
            r["name"] = name
        elif path == "/api/backup/restore":
            return self._json(backup_restore(b.get("name")))
        elif path == "/api/backup/open":
            open_in_explorer(backup_dir())
        elif path == "/api/ping":
            pass
        else:
            return self._send(404)
        return self._json(r)


def state_payload():
    upd = {"on": bool(update_state["server"]), "code": settings.get("phoneCode", ""), "ips": lan_ips() if update_state["server"] else [],
           "error": update_state["error"],
           "devices": [dict(d, id=k) for k, d in settings.get("devices", {}).items()],
           "selfUpdate": SELF_UPDATE, "available": update_state.get("available", "")} if IS_WIN else \
          {"pcAddr": settings.get("pcAddr", ""), "hasCode": bool(settings.get("pcCode")), "apkReady": os.path.isfile(os.path.join(LOCAL, "niggun.apk")),
           "sync": {k: v for k, v in sync_state.items() if k != "stop"}, "trash": trash_info(),
           "available": update_state.get("available", ""),
           "pair": pair_state["status"], "send": send_state, "deviceName": device_name()}
    return {
        "app": APP_INFO, "updates": upd,
        "settings": settings, "engine": engine,
        "queue": downloader.public(), "running": downloader.running, "session": downloader.session,
        "lists": lists.version,
        "library": {"count": len(library.songs), "version": library.version, "classify": library.classify, "dir": library.dir},
        "suggest": dict(suggestions.state, count=len(suggestions.results)),
        "hasCookies": os.path.exists(COOKIES), "hasNode": bool(NODE), "platform": "windows" if IS_WIN else "android",
        "export": {k: v for k, v in export_state.items() if k != "stop"},
    }



# ---------------------------------------------------------------- updates (PC -> phone over Wi-Fi)

UPDATE_PORT, DISCOVERY_PORT = 8771, 8772
VERSION_PATH = os.path.join(APP_DIR, "app", "version.json")
APP_INFO = read_json(VERSION_PATH, {"app": "1.0.0", "apk": 0})
try:
    with open(os.path.join(APP_DIR, "app", "app_secret.txt"), encoding="utf-8") as _f:
        APP_SECRET = _f.read().strip()
except OSError:
    APP_SECRET = ""
update_state = {"server": None, "udp": None, "error": "", "available": "", "source": "", "bundle": ""}
_ips_cache = {"t": 0, "ips": []}


def _keys_path():
    return os.path.join(LOCAL, "app_keys.txt")


def app_keys():
    """Keys of the Android app installs on this device. Each install makes its own
    random key and hands it over through Termux (only apps the user allowed to run
    Termux commands can do that). The old shared key is still honoured on devices
    that have it, so existing installs keep working."""
    keys = {APP_SECRET} if APP_SECRET else set()
    try:
        with open(_keys_path(), encoding="utf-8") as f:
            keys |= {l.strip() for l in f if len(l.strip()) >= 20}
    except OSError:
        pass
    return keys


def key_ok(t):
    return bool(t) and any(secrets.compare_digest(t, k) for k in app_keys())


def add_app_key(k):
    k = (k or "").strip()
    if len(k) >= 20 and re.match(r"^[\w-]+$", k) and k not in app_keys():
        os.makedirs(LOCAL, exist_ok=True)
        with open(_keys_path(), "a", encoding="utf-8") as f:
            f.write(k + "\n")


def vtuple(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:3])


def lan_ips():
    if time.time() - _ips_cache["t"] < 30:
        return _ips_cache["ips"]
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ips.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    _ips_cache.update(t=time.time(), ips=ips)
    return ips


def bundle_bytes():
    """The current app (server + UI + version + APK) as one tar.gz."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        files = ["app/server.py", "app/version.json"] + \
                ["app/web/" + f for f in sorted(os.listdir(WEB_DIR)) if not f.endswith(".ico")]
        for rel in files:
            path = os.path.join(APP_DIR, *rel.split("/"))
            if os.path.isfile(path):
                tar.add(path, arcname=rel)
        apk = os.path.join(APP_DIR, "app", "android", "build", "niggun.apk")
        if os.path.isfile(apk):
            tar.add(apk, arcname="niggun.apk")
    return buf.getvalue()


INSTALL_PAGE = """<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>התקנת Rez</title>
<style>
body{margin:0;font-family:system-ui,"Segoe UI",sans-serif;background:#f4f5f9;color:#171b29}
@media (prefers-color-scheme:dark){body{background:#0f0e17;color:#ecebf5}.card{background:#1a1826!important;border-color:#2b2839!important}.muted{color:#a6a3bb!important}textarea{background:#241f42;color:#ecebf5;border-color:#3a3270}}
.wrap{max-width:520px;margin:0 auto;padding:22px 16px 40px}
.head{display:flex;align-items:center;gap:14px;margin-bottom:18px}.head svg{width:64px;height:64px;flex:none}
h1{margin:0;font-size:26px}.muted{color:#6b7286}
.card{background:#fff;border:1px solid #e6e8ef;border-radius:16px;padding:16px;margin-bottom:14px}
.n{display:inline-flex;width:28px;height:28px;border-radius:14px;background:#6a4cff;color:#fff;font-weight:800;align-items:center;justify-content:center;margin-left:8px}
h2{font-size:18px;margin:0 0 8px;display:flex;align-items:center}
p{margin:6px 0;line-height:1.7}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;height:50px;border-radius:13px;background:#6a4cff;color:#fff;font-weight:700;font-size:16px;text-decoration:none;border:0;width:100%;margin-top:10px}
.btn.alt{background:#2b2452}
textarea{width:100%;box-sizing:border-box;direction:ltr;text-align:left;font:13px/1.5 monospace;border-radius:10px;border:1px solid #cfc4ff;padding:10px;height:84px;background:#f6f3ff;color:#171b29}
.code{font-size:30px;font-weight:800;letter-spacing:6px;direction:ltr;text-align:center;margin:6px 0}
</style></head><body><div class="wrap">
<div class="head"><svg viewBox="0 0 512 512"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1640"/><stop offset="1" stop-color="#3a1f63"/></linearGradient><linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient></defs><rect width="512" height="512" rx="116" fill="url(#b)"/><g fill="url(#f)"><rect x="226" y="92" width="60" height="34" rx="17"/><rect x="196" y="140" width="120" height="34" rx="17"/><rect x="166" y="188" width="180" height="34" rx="17"/><rect x="140" y="236" width="232" height="34" rx="17"/><rect x="112" y="284" width="288" height="34" rx="17"/><rect x="86" y="332" width="340" height="34" rx="17"/></g><rect x="236" y="380" width="40" height="52" rx="12" fill="#ff7ab0"/></svg>
<div><h1>התקנת Rez 🎵</h1><div class="muted">שלושה שלבים, ואת מוכנה</div></div></div>
<div class="card"><h2><span class="n">1</span>Termux</h2>
<p>אם עוד לא התקנת: מתקינים את <b>Termux</b> מתוך החנות F-Droid (ולא מ-Play Store).</p>
<a class="btn alt" href="https://f-droid.org/packages/com.termux/">פתיחת Termux ב-F-Droid</a></div>
<div class="card"><h2><span class="n">2</span>המנוע</h2>
<p>מעתיקים את הפקודה, פותחים את <b>Termux</b>, לוחצים לחיצה ארוכה על המסך השחור, בוחרים <b>Paste</b> ולוחצים <b>Enter</b>. אם קופץ חלון הרשאה לקבצים – <b>מאשרים</b>. זה לוקח כמה דקות.</p>
<textarea id="cmd" readonly>@@CMD@@</textarea>
<button class="btn" id="copy">📋 העתקת הפקודה</button></div>
<div class="card"><h2><span class="n">3</span>האפליקציה</h2>
<p>מורידים, פותחים את הקובץ ומתקינים (<b>Package installer</b> ← <b>התקן</b>).</p>
<a class="btn" href="@@APK@@">⬇️ הורדת Rez</a></div>
<div class="card"><h2>🎉 ומשם</h2>
<p>פותחים את <b>Rez</b>, מאשרים את ההרשאות, ובספרייה לוחצים <b>"העתק את השירים מהמחשב"</b>. הקוד:</p>
<div class="code">@@CODE@@</div></div>
</div><script>
document.getElementById("copy").onclick=function(){var t=document.getElementById("cmd");t.focus();t.select();t.setSelectionRange(0,9999);
var ok=false;try{ok=document.execCommand("copy")}catch(e){}
if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(t.value);ok=true}
this.textContent=ok?"✅ הועתק! עכשיו ל-Termux":"סמני את הטקסט והעתיקי ידנית"};
</script></body></html>"""


class UpdateHandler(BaseHTTPRequestHandler):
    """Runs on the PC (home network only): tells phones the latest version and hands out the bundle."""
    def log_message(self, *a):
        pass

    def _out(self, code, body, ctype="application/json", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/niggun/version":
            info = read_json(VERSION_PATH, APP_INFO)
            return self._out(200, json.dumps({"app": "niggun", "version": info["app"], "apk": info["apk"]}).encode())
        if u.path == "/niggun/bundle":
            code = urllib.parse.parse_qs(u.query).get("code", [""])[0]
            if not settings.get("phoneCode") or not secrets.compare_digest(code, settings["phoneCode"]):
                time.sleep(1)
                return self._out(403, b'{"error":"bad code"}')
            data = bundle_bytes()
            sig = hmac.new(code.encode(), data, hashlib.sha256).hexdigest()
            return self._out(200, data, "application/gzip", {"X-Niggun-Sig": sig})
        if u.path in ("/rez", "/rez-install", "/rez.apk"):
            code = urllib.parse.parse_qs(u.query).get("code", [""])[0]
            if not settings.get("phoneCode") or not secrets.compare_digest(code, settings["phoneCode"]):
                time.sleep(1)
                return self._out(403, "<meta charset=utf-8><h2 dir=rtl>הקוד בקישור שגוי</h2>".encode("utf-8"), "text/html; charset=utf-8")
            host = self.headers.get("Host") or "%s:%d" % ((lan_ips() or ["127.0.0.1"])[0], UPDATE_PORT)
            if u.path == "/rez.apk":
                apk = os.path.join(APP_DIR, "app", "android", "build", "niggun.apk")
                if not os.path.isfile(apk):
                    return self._out(404, b"{}")
                with open(apk, "rb") as f:
                    data = f.read()
                return self._out(200, data, "application/vnd.android.package-archive",
                                 {"Content-Disposition": 'attachment; filename="Rez.apk"'})
            if u.path == "/rez-install":
                sys.path.insert(0, os.path.join(APP_DIR, "app"))
                import build_phone_installer
                return self._out(200, build_phone_installer.build_script().encode("utf-8"), "text/plain; charset=utf-8")
            page = INSTALL_PAGE.replace("@@CMD@@", 'curl -fsSL "http://%s/rez-install?code=%s" -o rez-install.sh && bash rez-install.sh' % (host, code))
            page = page.replace("@@APK@@", "/rez.apk?code=" + code).replace("@@CODE@@", code)
            return self._out(200, page.encode("utf-8"), "text/html; charset=utf-8")
        if u.path == "/niggun/can-send":
            why = pc_device_refusal(urllib.parse.parse_qs(u.query), need_send=True)
            return self._out(403 if why else 200, json.dumps({"error": why} if why else {"ok": True}).encode())
        if u.path in ("/niggun/library", "/niggun/song", "/niggun/cover"):
            qs = urllib.parse.parse_qs(u.query)
            why = pc_device_refusal(qs)
            if why:
                return self._out(403, json.dumps({"error": why}).encode())
            if u.path == "/niggun/library":
                songs = [{k: s.get(k) for k in ("id", "videoId", "file", "title", "artist", "year", "genre", "kind", "size")}
                         for s in library.list()]
                have = {x["id"] for x in songs}
                pls = [{"name": pl["name"], "songs": [i for i in pl["songs"] if i in have]} for pl in lists.get()["playlists"]]
                return self._out(200, json.dumps({"songs": songs, "playlists": [pl for pl in pls if pl["songs"]]},
                                                 ensure_ascii=False).encode("utf-8"))
            s = library.songs.get(qs.get("id", [""])[0])
            if not s:
                return self._out(404, b"{}")
            path = library.path(s) if u.path == "/niggun/song" else \
                os.path.join(library.data_dir, "covers", (s.get("videoId") or s["id"]) + ".jpg")
            if not os.path.isfile(path):
                return self._out(404, b"{}")
            size = os.path.getsize(path)
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(size))
            self.end_headers()
            with open(path, "rb") as f:
                try:
                    shutil.copyfileobj(f, self.wfile, 256 * 1024)
                except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                    pass
            return
        self._out(404, b"{}")

    def do_POST(self):
        """A phone sends a song it downloaded (only phones approved for sending)."""
        u = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(u.query)
        length = int(self.headers.get("Content-Length") or 0)
        if u.path not in ("/niggun/upload", "/niggun/upload-cover") or length <= 0 or length > 300 * 1048576:
            return self._out(400, b"{}")
        why = pc_device_refusal(qs, need_send=True)
        if why:
            left = length  # read what was sent, so the phone gets the answer instead of a dropped connection
            while left > 0:
                chunk = self.rfile.read(min(left, 256 * 1024))
                if not chunk:
                    break
                left -= len(chunk)
            return self._out(403, json.dumps({"error": why}).encode())
        if u.path == "/niggun/upload":
            name = os.path.basename(qs.get("file", [""])[0].replace("\\", "/"))
            if not name.lower().endswith(MEDIA_EXT) or name.startswith("."):
                return self._out(400, b"{}")
            dest = os.path.join(library.dir, name)
        else:
            vid = qs.get("vid", [""])[0]
            if not re.match(r"^[A-Za-z0-9_-]{11}$", vid):
                return self._out(400, b"{}")
            dest = os.path.join(library.data_dir, "covers", vid + ".jpg")
        if os.path.exists(dest):
            self.rfile.read(length)
            return self._out(200, b'{"ok":true,"skipped":true}')
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        left = length
        with open(dest + ".part", "wb") as f:
            while left > 0:
                chunk = self.rfile.read(min(left, 256 * 1024))
                if not chunk:
                    break
                f.write(chunk)
                left -= len(chunk)
        if left:
            os.remove(dest + ".part")
            return self._out(400, b"{}")
        os.replace(dest + ".part", dest)
        if u.path == "/niggun/upload":
            _rescan_soon()
        return self._out(200, b'{"ok":true}')


def pc_device_refusal(qs, need_send=False):
    """PC: None when this phone may use the library, else the refusal reason.
    A phone needs the code AND the owner's approval on this PC; sending songs here needs a second permission."""
    code = qs.get("code", [""])[0]
    if not settings.get("phoneCode") or not secrets.compare_digest(code, settings["phoneCode"]):
        time.sleep(1)
        return "bad code"
    dev, name = qs.get("dev", [""])[0], qs.get("name", [""])[0].strip()[:40]
    if not re.match(r"^[\w-]{16,64}$", dev):
        return "update"  # an old Rez on the phone, from before approvals
    devices = settings.setdefault("devices", {})
    d = devices.get(dev)
    if not d:
        devices[dev] = {"name": name or "טלפון", "status": "pending", "send": False, "seen": int(time.time())}
        save_settings()
        return "pending"
    d["seen"] = int(time.time())
    if name and name != d.get("name"):
        d["name"] = name
        save_settings()
    if d.get("status") != "ok":
        return d.get("status") or "pending"
    if need_send and not d.get("send"):
        return "nosend"
    return None


_rescan_timer = [None]


def _rescan_soon():
    """PC: new songs arrived from a phone – add them to the library once the batch settles."""
    if _rescan_timer[0]:
        _rescan_timer[0].cancel()
    def go():
        library.scan()
        library.queue_classify()
    _rescan_timer[0] = threading.Timer(4, go)
    _rescan_timer[0].daemon = True
    _rescan_timer[0].start()


def _discovery_loop(sock):
    while True:
        try:
            data, addr = sock.recvfrom(256)
        except OSError:
            return
        if data.startswith(b"NIGGUN_DISCOVER"):
            try:
                sock.sendto(b"NIGGUN_HERE %d" % UPDATE_PORT, addr)
            except OSError:
                pass


def apply_update_service():
    """Start/stop the PC's update service according to the "phoneUpdates" setting."""
    want = IS_WIN and settings.get("phoneUpdates")
    if want and not update_state["server"]:
        if not settings.get("phoneCode"):
            settings["phoneCode"] = "%06d" % secrets.randbelow(10 ** 6)
            save_settings()
        try:
            srv = ThreadingHTTPServer(("0.0.0.0", UPDATE_PORT), UpdateHandler)
            srv.daemon_threads = True
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            udp.bind(("0.0.0.0", DISCOVERY_PORT))
            threading.Thread(target=_discovery_loop, args=(udp,), daemon=True).start()
            update_state.update(server=srv, udp=udp, error="")
        except OSError as e:
            update_state["error"] = "לא הצלחתי לפתוח את שירות העדכונים (%s)" % e
    elif not want and update_state["server"]:
        update_state["server"].shutdown()
        update_state["server"].server_close()
        if update_state["udp"]:
            update_state["udp"].close()
        update_state.update(server=None, udp=None)


def discover_pc(timeout=2.5):
    """Phone side: find the PC on the home network with a UDP broadcast."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    s.settimeout(timeout)
    try:
        s.sendto(b"NIGGUN_DISCOVER", ("255.255.255.255", DISCOVERY_PORT))
        data, addr = s.recvfrom(256)
        m = re.match(rb"NIGGUN_HERE (\d+)", data)
        return "%s:%s" % (addr[0], m.group(1).decode()) if m else ""
    except OSError:
        return ""
    finally:
        s.close()


UPDATE_REPO = "ErezC12/rez"


def github_latest():
    """Latest public Rez release: {"version", "bundle"} or None."""
    try:
        req = urllib.request.Request("https://api.github.com/repos/%s/releases/latest" % UPDATE_REPO,
                                     headers={"User-Agent": UA, "Accept": "application/vnd.github+json"})
        with urllib.request.urlopen(req, timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        assets = {a["name"]: a["browser_download_url"] for a in d.get("assets", [])}
        if "rez-bundle.tar.gz" not in assets:
            return None
        return {"version": d.get("tag_name", "").lstrip("v"), "bundle": assets["rez-bundle.tar.gz"]}
    except Exception:
        return None


def update_check(addr_hint=""):
    """Look for a newer Rez on the home PC (Wi-Fi) and on GitHub; take the newest."""
    pc = {"ok": False} if IS_WIN else pc_check(addr_hint)
    gh = github_latest()
    cur = APP_INFO["app"]
    if gh and (not pc.get("ok") or vtuple(gh["version"]) > vtuple(pc["latest"])):
        update_state.update(source="github", bundle=gh["bundle"])
        return {"ok": True, "source": "github", "latest": gh["version"], "latestApk": 0, "current": cur,
                "newer": vtuple(gh["version"]) > vtuple(cur)}
    if pc.get("ok"):
        update_state.update(source="pc", bundle="")
        return pc
    return {"ok": False, "error": "לא הצלחתי לבדוק עדכונים – אין חיבור לאינטרנט ולא נמצא מחשב בבית."}


def pc_check(addr_hint=""):
    tried = []
    for a in [addr_hint.strip(), discover_pc(), settings.get("pcAddr", "")]:
        if not a or a in tried:
            continue
        tried.append(a)
        if ":" not in a:
            a += ":%d" % UPDATE_PORT
        try:
            with urllib.request.urlopen("http://%s/niggun/version" % a, timeout=4) as r:
                info = json.loads(r.read().decode("utf-8"))
            settings["pcAddr"] = a
            save_settings()
            return {"ok": True, "addr": a, "latest": info["version"], "latestApk": info["apk"],
                    "current": APP_INFO["app"], "newer": vtuple(info["version"]) > vtuple(APP_INFO["app"])}
        except Exception:
            continue
    return {"ok": False, "error": "המחשב לא נמצא. ודא שהטלפון והמחשב באותה רשת, ש-Rez פתוח במחשב ושהעדכונים לטלפון מופעלים בהגדרות שלו."}


def update_apply():
    if update_state.get("source") == "github" and update_state.get("bundle"):
        try:  # HTTPS from GitHub: the connection itself vouches for the file
            req = urllib.request.Request(update_state["bundle"], headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
        except Exception as e:
            return {"ok": False, "error": "הורדת העדכון נכשלה: %s" % e}
        return _install_bundle(data)
    a, code = settings.get("pcAddr"), settings.get("pcCode", "")
    if not a or not code:
        return {"ok": False, "error": "חסר קוד העדכון מהמחשב"}
    try:
        with urllib.request.urlopen("http://%s/niggun/bundle?code=%s" % (a, urllib.parse.quote(code)), timeout=60) as r:
            data, sig = r.read(), r.headers.get("X-Niggun-Sig", "")
    except urllib.error.HTTPError as e:
        return {"ok": False, "error": "הקוד שגוי – העתק אותו שוב מההגדרות במחשב" if e.code == 403 else "שגיאה %d" % e.code}
    except Exception as e:
        return {"ok": False, "error": "ההורדה מהמחשב נכשלה: %s" % e}
    if not hmac.compare_digest(sig, hmac.new(code.encode(), data, hashlib.sha256).hexdigest()):
        return {"ok": False, "error": "העדכון לא אומת – לא הותקן"}
    return _install_bundle(data)


def _install_bundle(data):
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        for m in tar.getmembers():
            name = m.name.replace("\\", "/")
            if not m.isfile() or ".." in name.split("/"):
                continue
            if name.startswith("app/"):
                dest = os.path.join(APP_DIR, *name.split("/"))
            elif name == "niggun.apk":
                dest = os.path.join(LOCAL, "niggun.apk")
            else:
                continue
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with tar.extractfile(m) as src, open(dest + ".new", "wb") as out:
                shutil.copyfileobj(src, out)
            os.replace(dest + ".new", dest)
    threading.Timer(1.5, restart_self).start()
    return {"ok": True}


sync_state = {"running": False, "done": 0, "total": 0, "copied": 0, "bytes": 0, "totalBytes": 0, "current": "",
              "error": "", "pcCount": None, "stop": False, "playlists": 0}


def device_id():
    if not settings.get("deviceId"):
        settings["deviceId"] = secrets.token_urlsafe(18)
        save_settings()
    return settings["deviceId"]


def device_name():
    if settings.get("deviceName"):
        return settings["deviceName"]
    try:
        model = subprocess.run(["getprop", "ro.product.model"], capture_output=True, text=True, timeout=3).stdout.strip()
    except Exception:
        model = ""
    return model or "טלפון"


def _pc_url(path, **params):
    params.update(code=settings.get("pcCode", ""), dev=device_id(), name=device_name()[:40])
    return "http://%s%s?%s" % (settings.get("pcAddr", ""), path, urllib.parse.urlencode(params))


pair_state = {"status": "", "checked": 0}  # phone: what the PC said about this phone


def pc_error(e):
    """Phone: a refusal from the PC as a sentence for the user."""
    reason = ""
    try:
        reason = json.loads(e.read().decode("utf-8")).get("error", "")
    except Exception:
        pass
    if e.code != 403:
        return "שגיאה %d" % e.code
    pair_state.update(status=reason or "bad code", checked=int(time.time()))
    return {
        "pending": "ממתין לאישור: פתח את Rez במחשב ואשר את הטלפון הזה, ואז נסה שוב.",
        "blocked": "המחשב לא אישר את הטלפון הזה.",
        "nosend": "המחשב לא מקבל שירים מהטלפון הזה (אפשר לשנות בהגדרות של Rez במחשב).",
        "update": "צריך לעדכן את Rez במחשב או בטלפון.",
    }.get(reason, "קוד העדכון שגוי – הזן אותו שוב בהגדרות")


def pc_library():
    """Phone side: the PC's library, each song marked if the phone already has it."""
    if not settings.get("pcAddr") or not settings.get("pcCode"):
        check = update_check()
        if not check.get("ok"):
            return {"ok": False, "error": check.get("error")}
    try:
        with urllib.request.urlopen(_pc_url("/niggun/library"), timeout=20) as r:
            got = json.loads(r.read().decode("utf-8"))
        songs = got["songs"]
        pair_state.update(status="ok", checked=int(time.time()))
    except urllib.error.HTTPError as e:
        return {"ok": False, "error": pc_error(e)}
    except Exception:
        return {"ok": False, "error": "המחשב לא נמצא. ודא שהטלפון בוויי-פיי הביתי וש-Rez פתוח במחשב."}
    have = _phone_has()
    for x in songs:
        x["have"] = have(x)
        x["decade"] = decade_of(x.get("year"))
    return {"ok": True, "songs": songs, "playlists": got.get("playlists") or []}


def _phone_has():
    have_vid = {(s.get("videoId"), s.get("kind")) for s in library.list() if s.get("videoId")}
    have_key = library.norm_keys()
    have_file = {s["file"].lower() for s in library.list()}
    return lambda s: bool((s.get("videoId"), s.get("kind")) in have_vid
                          or (norm(s.get("artist", "")) + "|" + norm(s.get("title", ""))) in have_key
                          or s["file"].lower() in have_file)


def sync_from_pc(ids=None, playlists=None):
    """Phone side: copy songs the PC has and the phone doesn't (same file, tags and cover).
    ids: only these songs (chosen in the app); None: everything missing.
    playlists: [{name, songs: PC ids}] to make here too, from the songs the phone has afterwards."""
    st = sync_state
    st.update(running=True, done=0, total=0, copied=0, bytes=0, totalBytes=0, current="", error="", stop=False, playlists=0)
    try:
        if not settings.get("pcAddr") or not settings.get("pcCode"):
            check = update_check()
            if not check.get("ok"):
                raise RuntimeError(check.get("error"))
        try:
            with urllib.request.urlopen(_pc_url("/niggun/library"), timeout=20) as r:
                pc_songs = json.loads(r.read().decode("utf-8"))["songs"]
        except urllib.error.HTTPError as e:
            raise RuntimeError(pc_error(e))
        st["pcCount"] = len(pc_songs)
        has = _phone_has()
        wanted = set(ids) if ids is not None else None
        todo = [s for s in pc_songs if not has(s) and (wanted is None or s["id"] in wanted)]
        st.update(total=len(todo), totalBytes=sum(s.get("size") or 0 for s in todo))
        os.makedirs(os.path.join(library.dir, ".niggun", "covers"), exist_ok=True)
        for s in todo:
            if st["stop"]:
                break
            st["current"] = (s.get("artist") + " - " if s.get("artist") else "") + (s.get("title") or s["file"])
            dest = os.path.join(library.dir, s["file"])
            try:
                with urllib.request.urlopen(_pc_url("/niggun/song", id=s["id"]), timeout=60) as r, open(dest + ".part", "wb") as out:
                    while True:
                        chunk = r.read(256 * 1024)
                        if not chunk:
                            break
                        out.write(chunk)
                        st["bytes"] += len(chunk)
                        if st["stop"]:
                            break
                if st["stop"]:
                    os.remove(dest + ".part")
                    break
                os.replace(dest + ".part", dest)
                st["copied"] += 1
                if s.get("videoId"):
                    try:
                        with urllib.request.urlopen(_pc_url("/niggun/cover", id=s["id"]), timeout=20) as r:
                            data = r.read()
                        with open(os.path.join(library.dir, ".niggun", "covers", s["videoId"] + ".jpg"), "wb") as f:
                            f.write(data)
                    except Exception:
                        pass
            except Exception as e:
                log_error("sync %s: %s" % (s["file"], e))
                try:
                    os.remove(dest + ".part")
                except OSError:
                    pass
            st["done"] += 1
            if st["done"] % 10 == 0:
                library.scan()
    except Exception as e:
        st["error"] = str(e) or "הסנכרון נכשל"
    finally:
        library.scan()
        library.queue_classify()
        try:
            if playlists and not st["error"]:
                st["playlists"] = make_pc_playlists(pc_songs, playlists)
        except Exception as e:
            log_error("pc playlists: %s" % e)
        st.update(running=False, current="")


def make_pc_playlists(pc_songs, playlists):
    """The PC's playlists, made on the phone from the songs it now has (an existing one with the same name gets the new songs)."""
    with library.lock:
        local = list(library.songs.values())
    by_vid = {(x.get("videoId"), x.get("kind")): x["id"] for x in local if x.get("videoId")}
    by_key = {norm(x.get("artist", "")) + "|" + norm(x.get("title", "")): x["id"] for x in local}
    by_file = {x["file"].lower(): x["id"] for x in local}
    pc = {x["id"]: x for x in pc_songs}
    made = 0

    def f(d):
        nonlocal made
        for pl in playlists:
            ids = []
            for i in pl.get("songs") or []:
                x = pc.get(i)
                if not x:
                    continue
                m = (by_vid.get((x.get("videoId"), x.get("kind"))) or by_key.get(norm(x.get("artist", "")) + "|" + norm(x.get("title", "")))
                     or by_file.get((x.get("file") or "").lower()))
                if m and m not in ids:
                    ids.append(m)
            if not ids:
                continue
            name = str(pl.get("name") or "פלייליסט")[:60]
            mine = next((p for p in d["playlists"] if p["name"] == name), None)
            if mine:
                mine["songs"] += [i for i in ids if i not in mine["songs"]]
            else:
                d["playlists"].append({"id": "p" + secrets.token_hex(4), "name": name, "songs": ids, "created": now_ms()})
            made += 1
    lists.change(f)
    return made


send_state = {"running": False, "sent": 0, "error": "", "last": 0, "current": ""}


def send_to_pc():
    """Phone: copy songs downloaded on the phone to the PC – only to a PC that approved this phone
    for receiving. Nothing is ever taken from the PC this way, and nothing is deleted."""
    if send_state["running"] or not settings.get("sendToPc") or not settings.get("pcAddr") or not settings.get("pcCode"):
        return
    send_state.update(running=True, error="", current="")
    try:
        try:
            with urllib.request.urlopen(_pc_url("/niggun/library"), timeout=8) as r:
                pc_songs = json.loads(r.read().decode("utf-8"))["songs"]
            pair_state.update(status="ok", checked=int(time.time()))
        except urllib.error.HTTPError as e:
            send_state["error"] = pc_error(e)
            return
        except Exception:
            return  # not on the home network right now: try again later
        try:
            urllib.request.urlopen(_pc_url("/niggun/can-send"), timeout=8).read()
        except urllib.error.HTTPError as e:
            send_state["error"] = pc_error(e)
            return
        pc_vid = {s.get("videoId") for s in pc_songs if s.get("videoId")}
        pc_key = {norm(s.get("artist", "")) + "|" + norm(s.get("title", "")) for s in pc_songs}
        pc_file = {s["file"].lower() for s in pc_songs}
        todo = [s for s in library.list() if s.get("kind") == "mp3" and not (
            (s.get("videoId") and s["videoId"] in pc_vid) or (norm(s.get("artist", "")) + "|" + norm(s.get("title", ""))) in pc_key
            or s["file"].lower() in pc_file)]
        for s in todo:
            send_state["current"] = s.get("title") or s["file"]
            path = library.path(s)
            if not os.path.isfile(path):
                continue
            with open(path, "rb") as f:
                data = f.read()
            req = urllib.request.Request(_pc_url("/niggun/upload", file=s["file"]), data=data, method="POST",
                                         headers={"Content-Type": "application/octet-stream"})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    r.read()
            except urllib.error.HTTPError as e:
                send_state["error"] = pc_error(e)
                return
            cover = os.path.join(library.data_dir, "covers", (s.get("videoId") or "") + ".jpg")
            if s.get("videoId") and os.path.isfile(cover):
                with open(cover, "rb") as f:
                    creq = urllib.request.Request(_pc_url("/niggun/upload-cover", vid=s["videoId"]), data=f.read(), method="POST")
                try:
                    urllib.request.urlopen(creq, timeout=30).read()
                except Exception:
                    pass
            send_state["sent"] += 1
        send_state["last"] = int(time.time())
    except Exception as e:
        send_state["error"] = "השליחה למחשב נכשלה: %s" % e
        log_error("send_to_pc: %s" % e)
    finally:
        send_state.update(running=False, current="")


def send_loop():
    time.sleep(60)
    while True:
        try:
            send_to_pc()
        except Exception:
            pass
        time.sleep(300)


def trash_info():
    d = os.path.join(library.dir, ".niggun", "trash")
    files = [os.path.join(d, f) for f in os.listdir(d)] if os.path.isdir(d) else []
    return {"count": len(files), "size": sum(os.path.getsize(f) for f in files if os.path.isfile(f))}


def phone_update_watch():
    """Phone: see whether a newer Rez was released (home PC every 30 minutes, GitHub every ~3 hours)."""
    time.sleep(15)
    rounds, gh_best = 0, ""
    while True:
        best = ""
        a = settings.get("pcAddr")
        if a:
            try:
                with urllib.request.urlopen("http://%s/niggun/version" % a, timeout=4) as r:
                    best = json.loads(r.read().decode("utf-8"))["version"]
            except Exception:
                pass
        if rounds % 6 == 0:  # GitHub every ~3 hours
            gh = github_latest()
            if gh:
                gh_best = gh["version"]
        if gh_best and (not best or vtuple(gh_best) > vtuple(best)):
            best = gh_best
        update_state["available"] = best if best and vtuple(best) > vtuple(APP_INFO["app"]) else ""
        rounds += 1
        time.sleep(1800)


def restart_self():
    """Replace this process with the freshly installed version."""
    try:
        downloader.stop()
    except Exception:
        pass
    if IS_WIN:  # a new server takes over the same address; the open window just reloads
        subprocess.Popen([sys.executable, os.path.join(APP_DIR, "app", "server.py")] + sys.argv[1:] + ["--restart"],
                         cwd=APP_DIR, creationflags=NOWIN, env=dict(os.environ, REZ_KEEP_TOKEN=TOKEN))
        os._exit(0)
    os.execv(sys.executable, [sys.executable, os.path.join(APP_DIR, "app", "server.py"), "--no-open"])


# ---------------------------------------------------------------- startup

def find_edge():
    for base in (os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", ""), os.environ.get("LOCALAPPDATA", "")):
        p = os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe")
        if base and os.path.isfile(p):
            return p
    return ""


def open_window(url):
    edge = find_edge()
    if not edge:
        import webbrowser
        webbrowser.open(url)
        return None
    return subprocess.Popen([edge, "--app=" + url, "--user-data-dir=" + os.path.join(LOCAL, "window"),
                             "--window-size=1280,840", "--no-first-run", "--no-default-browser-check",
                             "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
                             "--disable-backgrounding-occluded-windows",
                             "--disable-features=msEdgeSidebarV2,msUndersideButton,TranslateUI"])


def niggun_window_open():
    """True while an app window titled "...Rez ♪" exists (the page title always ends with the app name)."""
    found = []
    user32 = ctypes.windll.user32
    proto = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def cb(hwnd, _):
        n = user32.GetWindowTextLengthW(hwnd)
        if n:
            buf = ctypes.create_unicode_buffer(n + 1)
            user32.GetWindowTextW(hwnd, buf, n + 1)
            if "Rez ♪" in buf.value:
                found.append(hwnd)
                return False
        return True
    user32.EnumWindows(proto(cb), 0)
    return bool(found)


def phone_open(url):
    """Open the app in the phone's browser (Termux)."""
    for cmd in (["termux-open-url", url], ["xdg-open", url]):
        if shutil.which(cmd[0]):
            subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return


def wake_lock(on):
    """Keep Android from suspending Termux while songs download."""
    cmd = "termux-wake-lock" if on else "termux-wake-unlock"
    if not IS_WIN and shutil.which(cmd):
        subprocess.Popen([cmd], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def port_alive(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1):
            return True
    except OSError:
        return False


def main():
    global ARGS, SETTINGS_PATH, PORT, downloader
    ap = argparse.ArgumentParser()
    ap.add_argument("--dev", action="store_true")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--music-dir", default="")
    ap.add_argument("--settings", default="")
    ap.add_argument("--no-open", action="store_true", help="don't open the browser (the Android app shows the UI)")
    ap.add_argument("--app-key", default="", help="register the Android app's own key (sent by the app through Termux)")
    ap.add_argument("--restart", action="store_true", help="Windows: taking over after an update")
    ARGS = ap.parse_args()
    if ARGS.restart:  # wait until the old server has let go of its address
        for _ in range(40):
            if not port_alive(ARGS.port or 8769):
                break
            time.sleep(0.5)
    if ARGS.settings:
        SETTINGS_PATH = ARGS.settings
    os.makedirs(LOCAL, exist_ok=True)

    inst_path = os.path.join(LOCAL, "instance.json")
    if ARGS.app_key:
        add_app_key(ARGS.app_key)
    if not IS_WIN and not ARGS.port:
        ARGS.port = 8770  # fixed address for the phone's home-screen icon
    if not IS_WIN and port_alive(ARGS.port):
        if not ARGS.no_open:
            phone_open("http://localhost:%d/?t=%s" % (ARGS.port, TOKEN))
        return
    if IS_WIN and not ARGS.dev and not ARGS.restart:
        inst = read_json(inst_path, {})
        if inst.get("port") and port_alive(inst["port"]):
            open_window("http://127.0.0.1:%d/?t=%s" % (inst["port"], inst["token"]))
            return

    load_settings()
    apply_update_service()
    downloader = Downloader()
    shutil.rmtree(os.path.join(LOCAL, "jobs"), ignore_errors=True)
    threading.Thread(target=engine_version, daemon=True).start()
    threading.Thread(target=engine_auto_loop, daemon=True).start()
    if not IS_WIN or SELF_UPDATE:
        threading.Thread(target=phone_update_watch, daemon=True).start()
    if not IS_WIN:
        threading.Thread(target=send_loop, daemon=True).start()
    library.open(settings["outDir"])
    library.queue_classify()

    # A fixed address on the PC too: the window keeps its own settings (dark mode, view, tab…)
    # per address, so a new random port every launch made it forget them.
    server = None
    if IS_WIN and not ARGS.port and not ARGS.dev:
        try:
            server = ThreadingHTTPServer(("127.0.0.1", 8769), Handler)
        except OSError:
            server = None
    if server is None:
        server = ThreadingHTTPServer(("127.0.0.1", ARGS.port), Handler)
    server.daemon_threads = True
    PORT = server.server_address[1]
    url = "http://127.0.0.1:%d/?t=%s" % (PORT, TOKEN)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    if not IS_WIN and not ARGS.dev:
        url = "http://localhost:%d/?t=%s" % (PORT, TOKEN)
        print("\n  Niggun is running:\n  " + url + "\n  (keep Termux open in the background)\n", flush=True)
        if not ARGS.no_open:
            phone_open(url)
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            downloader.stop()
        return

    if ARGS.dev:
        print(url, flush=True)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass
        return

    write_json(inst_path, {"port": PORT, "token": TOKEN, "pid": os.getpid()})
    if not ARGS.restart:
        open_window(url)
    # Stay alive while the app window exists (minimised or hidden windows
    # count as open). When it has been gone for ~10 s, stop and exit.
    started, seen, misses = time.time(), False, 0
    while True:
        time.sleep(3)
        if niggun_window_open():
            seen, misses = True, 0
        else:
            misses += 1
        if seen and misses >= 3:
            break
        if not seen and time.time() - started > 90 and time.time() - last_seen > 90:
            break  # the window never appeared
    downloader.stop()
    try:
        os.remove(inst_path)
    except OSError:
        pass
    server.shutdown()


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        log_error("fatal: %s" % e)
        raise
