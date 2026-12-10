<# :
@echo off
title Rez Setup
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText('%~f0'))"
exit /b
#>
# Rez for Windows - one-file installer. Double-click Rez-Setup.cmd, or run
#   powershell -ExecutionPolicy Bypass -c "irm https://github.com/ErezC12/rez/releases/latest/download/rez-setup.ps1 | iex"
# It installs (or repairs / updates) Rez for this Windows user only: no admin rights needed.
#   - Python 3 (winget, or the official python.org installer) if it is not there yet
#   - Rez itself, from the latest release on GitHub
#   - its tools, each from its own official source: yt-dlp, ffmpeg, Node.js
#   - a "Rez" shortcut on the desktop and in the Start menu; songs are saved in Music\Rez
# Running it again is safe: it keeps the songs, the settings and the playlists.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'ErezC12/rez'
$Dir = if ($env:REZ_DIR) { $env:REZ_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\Rez' }
$Bin = Join-Path $Dir 'bin'
$Tmp = Join-Path $env:TEMP ('rez-setup-' + [guid]::NewGuid().ToString('N').Substring(0, 8))

function Step($n, $text) { Write-Host ''; Write-Host "[$n/6] $text" -ForegroundColor Cyan }
function Say($text) { Write-Host "      $text" }
function Get-File($url, $out) {
    # curl.exe (part of Windows 10/11) is many times faster than Invoke-WebRequest
    # (into a .part file first, so a broken download never looks like an installed tool)
    $part = $out + '.part'
    Remove-Item $part -ErrorAction SilentlyContinue
    $curl = Join-Path $env:SystemRoot 'System32\curl.exe'
    $ok = $false
    if (Test-Path $curl) {
        & $curl -sS -L --fail --retry 3 -A 'Rez-Setup' -o $part $url
        $ok = $LASTEXITCODE -eq 0
    }
    if (-not $ok) {
        $wc = New-Object Net.WebClient
        $wc.Headers.Add('User-Agent', 'Rez-Setup')
        $wc.DownloadFile($url, $part)
    }
    Move-Item -Force $part $out
}

function Find-Python {
    $tries = @(@('py', '-3'), @('python'))
    foreach ($t in $tries) {
        try {
            $a = @($t | Select-Object -Skip 1) + @('-c', 'import sys; print(sys.executable if sys.version_info >= (3, 9) else "")')
            $exe = & $t[0] @a 2>$null
            if ($LASTEXITCODE -eq 0 -and $exe -and (Test-Path ($exe.Trim()))) { return $exe.Trim() }
        } catch { }
    }
    $found = Get-ChildItem -Path "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { return $found.FullName }
    return $null
}

# small helpers in Python, so archives and file names in any language are handled the same way everywhere
$Helper = @'
import json, os, sys, tarfile, zipfile
cmd = sys.argv[1]
if cmd == "bundle":  # the app/ files from the release bundle
    with tarfile.open(sys.argv[2]) as t:
        for m in t.getmembers():
            n = m.name.replace("\\", "/")
            if m.isfile() and n.startswith("app/") and ".." not in n.split("/"):
                dest = os.path.join(sys.argv[3], *n.split("/"))
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with t.extractfile(m) as src, open(dest, "wb") as out:
                    out.write(src.read())
elif cmd == "unzip":  # the files of one folder in a zip (ffmpeg's bin/, node.exe), flat into the target
    want = sys.argv[4].split(",")
    with zipfile.ZipFile(sys.argv[2]) as z:
        for n in z.namelist():
            base = n.rsplit("/", 1)[-1]
            if base and any(base == w or (w.startswith("*") and base.endswith(w[1:])) for w in want):
                with open(os.path.join(sys.argv[3], base), "wb") as out:
                    out.write(z.read(n))
elif cmd == "settings":  # first install: songs go to Music\Rez
    path, music = sys.argv[2], sys.argv[3]
    if not os.path.exists(path):
        os.makedirs(music, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"outDir": music}, f, ensure_ascii=False)
'@

try {
    Write-Host ''
    Write-Host '  Rez - music app setup' -ForegroundColor Magenta
    Write-Host '  ---------------------'
    New-Item -ItemType Directory -Force -Path $Dir, $Bin, $Tmp | Out-Null
    $helperPy = Join-Path $Tmp 'helper.py'
    [IO.File]::WriteAllText($helperPy, $Helper)

    Step 1 'Python'
    $py = Find-Python
    if ($py) { Say "found: $py" }
    else {
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Say 'installing Python 3.12 (winget)...'
            winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements | Out-Null
            $py = Find-Python
        }
        if (-not $py) {
            Say 'downloading Python 3.12 from python.org...'
            $inst = Join-Path $Tmp 'python-setup.exe'
            Get-File 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe' $inst
            Say 'installing Python 3.12...'
            Start-Process -Wait -FilePath $inst -ArgumentList '/quiet', 'InstallAllUsers=0', 'PrependPath=1', 'Include_launcher=1', 'Include_test=0'
            $py = Find-Python
        }
        if (-not $py) { throw 'Python could not be installed. Install it from https://www.python.org and run this setup again.' }
        Say "installed: $py"
    }
    $pyw = Join-Path (Split-Path $py) 'pythonw.exe'
    if (-not (Test-Path $pyw)) { $pyw = $py }

    Step 2 'Rez'
    $bundle = Join-Path $Tmp 'rez-bundle.tar.gz'
    if ($env:REZ_BUNDLE) { Copy-Item $env:REZ_BUNDLE $bundle } else { Get-File "https://github.com/$Repo/releases/latest/download/rez-bundle.tar.gz" $bundle }
    & $py $helperPy bundle $bundle $Dir
    if ($LASTEXITCODE -ne 0) { throw 'Rez could not be unpacked.' }
    $ver = (Get-Content (Join-Path $Dir 'app\version.json') -Raw | ConvertFrom-Json).app
    Say "Rez $ver"

    Step 3 'yt-dlp (downloads from YouTube)'
    $ytdlp = Join-Path $Bin 'yt-dlp.exe'
    if (Test-Path $ytdlp) { Say 'already here (Rez keeps it up to date)' }
    else { Get-File 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' $ytdlp; Say 'ok' }

    Step 4 'ffmpeg (makes the MP3 files) - about 90 MB, a few minutes'
    if (Test-Path (Join-Path $Bin 'ffmpeg.exe')) { Say 'already here' }
    else {
        $zip = Join-Path $Tmp 'ffmpeg.zip'
        Get-File 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl-shared.zip' $zip
        & $py $helperPy unzip $zip $Bin 'ffmpeg.exe,ffprobe.exe,*.dll'
        if (-not (Test-Path (Join-Path $Bin 'ffmpeg.exe'))) { throw 'ffmpeg could not be unpacked.' }
        Say 'ok'
    }

    Step 5 'Node.js (helps yt-dlp read YouTube)'
    $haveNode = (Test-Path (Join-Path $Bin 'node.exe')) -or (Get-Command node -ErrorAction SilentlyContinue) -or (Test-Path "$env:ProgramFiles\nodejs\node.exe")
    if ($haveNode) { Say 'already here' }
    else {
        $idx = Invoke-RestMethod -UseBasicParsing -Uri 'https://nodejs.org/dist/index.json'
        $v = ($idx | Where-Object { $_.lts -and ($_.files -contains 'win-x64-zip') } | Select-Object -First 1).version
        $zip = Join-Path $Tmp 'node.zip'
        Get-File "https://nodejs.org/dist/$v/node-$v-win-x64.zip" $zip
        & $py $helperPy unzip $zip $Bin 'node.exe'
        Say "Node.js $v"
    }

    Step 6 'shortcuts'
    $music = if ($env:REZ_MUSIC) { $env:REZ_MUSIC } else { Join-Path ([Environment]::GetFolderPath('MyMusic')) 'Rez' }
    & $py $helperPy settings (Join-Path $Dir 'settings.json') $music
    $server = Join-Path $Dir 'app\server.py'
    $icon = Join-Path $Dir 'app\web\rez.ico'
    if (-not $env:REZ_NO_SHORTCUTS) {
        $ws = New-Object -ComObject WScript.Shell
        foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
            $lnk = $ws.CreateShortcut((Join-Path $folder 'Rez.lnk'))
            $lnk.TargetPath = $pyw
            $lnk.Arguments = '"' + $server + '"'
            $lnk.WorkingDirectory = $Dir
            if (Test-Path $icon) { $lnk.IconLocation = $icon }
            $lnk.Description = 'Rez - music'
            $lnk.Save()
        }
        Say 'Rez is on the desktop and in the Start menu'
    }

    Write-Host ''
    Write-Host '  Rez is installed!  Songs are saved in:' -ForegroundColor Green
    Write-Host "  $music"
    if (-not $env:REZ_NO_LAUNCH) {
        Write-Host '  Opening Rez...'
        Start-Process -FilePath $pyw -ArgumentList ('"' + $server + '"') -WorkingDirectory $Dir
        Start-Sleep -Seconds 6
    }
} catch {
    Write-Host ''
    Write-Host ('  Setup stopped: ' + $_.Exception.Message) -ForegroundColor Red
    Write-Host '  Check the internet connection and run the setup again.'
    Read-Host '  Press Enter to close' | Out-Null
} finally {
    Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
