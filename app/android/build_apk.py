"""Builds and signs the Niggun Android app without Gradle:
aapt2 (resources) -> javac -> d8 (dex) -> zipalign -> apksigner.

    python app\\android\\build_apk.py

Needs: Android build-tools + platform 34 in %LOCALAPPDATA%\\Niggun\\android-sdk
and a JDK (IntelliJ's bundled JetBrains Runtime is used if present).
The signing key lives next to this script (niggun-release.keystore): keep it,
updates can only install over the app when they are signed with the same key.
"""
import glob
import json
import os
import secrets
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)                      # ...\app
ROOT = os.path.dirname(APP)                      # ...\YouTube Downloader
SDK = os.path.join(os.environ["LOCALAPPDATA"], "Niggun", "android-sdk")
BUILD = os.path.join(HERE, "build")
KEYSTORE = os.path.join(HERE, "niggun-release.keystore")
KEYPASS_FILE = os.path.join(HERE, "keystore-password.txt")


def find_jdk():
    for pat in (os.path.join(os.environ.get("JAVA_HOME", ""), "bin"),
                r"C:\Program Files\JetBrains\*\jbr\bin", r"C:\Program Files\Java\jdk*\bin",
                r"C:\Program Files\Eclipse Adoptium\*\bin", r"C:\Program Files\Android\Android Studio\jbr\bin"):
        for d in sorted(glob.glob(pat), reverse=True):
            if os.path.isfile(os.path.join(d, "javac.exe")):
                return d
    sys.exit("No JDK (javac) found")


def run(cmd, env=None):
    p = subprocess.run(cmd, capture_output=True, text=True, env=env, shell=cmd[0].endswith(".bat"))
    if p.returncode != 0:
        print(p.stdout, p.stderr)
        sys.exit("FAILED: " + " ".join(os.path.basename(c) for c in cmd[:2]))
    return p.stdout


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    ver = json.load(open(os.path.join(APP, "version.json"), encoding="utf-8"))
    code, name = int(ver["apk"]), "%s (%d)" % (ver["app"], ver["apk"])

    bt = sorted(glob.glob(os.path.join(SDK, "build-tools", "*")))[-1]
    android_jar = os.path.join(SDK, "platforms", "android-34", "android.jar")
    jdk = find_jdk()
    env = dict(os.environ, JAVA_HOME=os.path.dirname(jdk), PATH=jdk + os.pathsep + os.environ["PATH"])

    shutil.rmtree(BUILD, ignore_errors=True)
    os.makedirs(os.path.join(BUILD, "classes"))
    os.makedirs(os.path.join(BUILD, "dex"))

    # manifest + source with the version filled in
    man = open(os.path.join(HERE, "AndroidManifest.xml"), encoding="utf-8").read()
    man = man.replace("@@VERSION_CODE@@", str(code)).replace("@@VERSION_NAME@@", name)
    open(os.path.join(BUILD, "AndroidManifest.xml"), "w", encoding="utf-8").write(man)
    src_dir = os.path.join(BUILD, "src", "com", "niggun", "app")
    os.makedirs(src_dir)
    sources = []
    for f in sorted(glob.glob(os.path.join(HERE, "src", "com", "niggun", "app", "*.java"))):
        java = open(f, encoding="utf-8").read().replace("@@VERSION_CODE@@", str(code))
        out_java = os.path.join(src_dir, os.path.basename(f))
        open(out_java, "w", encoding="utf-8").write(java)
        sources.append(out_java)

    # resources
    aapt2 = os.path.join(bt, "aapt2.exe")
    run([aapt2, "compile", "--dir", os.path.join(HERE, "res"), "-o", os.path.join(BUILD, "res.zip")])
    unsigned = os.path.join(BUILD, "unsigned.apk")
    run([aapt2, "link", "-o", unsigned, "-I", android_jar, "--manifest", os.path.join(BUILD, "AndroidManifest.xml"),
         "-R", os.path.join(BUILD, "res.zip"), "--auto-add-overlay", "--java", os.path.join(BUILD, "gen")])
    sources += glob.glob(os.path.join(BUILD, "gen", "**", "*.java"), recursive=True)  # R.java (widget layout ids)

    # code
    run([os.path.join(jdk, "javac.exe"), "-encoding", "UTF-8", "-source", "8", "-target", "8", "-nowarn",
         "-Xlint:-options", "-bootclasspath", android_jar + os.pathsep + os.path.join(bt, "core-lambda-stubs.jar"), "-d", os.path.join(BUILD, "classes"),
        ] + sources, env)
    classes = glob.glob(os.path.join(BUILD, "classes", "**", "*.class"), recursive=True)
    run([os.path.join(bt, "d8.bat"), "--release", "--min-api", "24", "--lib", android_jar,
         "--output", os.path.join(BUILD, "dex")] + classes, env)
    with zipfile.ZipFile(unsigned, "a", zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(BUILD, "dex", "classes.dex"), "classes.dex")

    aligned = os.path.join(BUILD, "aligned.apk")
    run([os.path.join(bt, "zipalign.exe"), "-p", "-f", "4", unsigned, aligned])

    # signing key (created once)
    if not os.path.exists(KEYSTORE):
        pw = secrets.token_urlsafe(18)
        open(KEYPASS_FILE, "w", encoding="utf-8").write(pw)
        run([os.path.join(jdk, "keytool.exe"), "-genkeypair", "-keystore", KEYSTORE, "-alias", "niggun", "-keyalg", "RSA",
             "-keysize", "2048", "-validity", "10000", "-storepass", pw, "-keypass", pw, "-dname", "CN=Niggun, O=Home"], env)
    pw = open(KEYPASS_FILE, encoding="utf-8").read().strip()
    out = os.path.join(BUILD, "niggun.apk")
    run([os.path.join(bt, "apksigner.bat"), "sign", "--ks", KEYSTORE, "--ks-pass", "pass:" + pw, "--key-pass", "pass:" + pw,
         "--out", out, aligned], env)
    print(run([os.path.join(bt, "apksigner.bat"), "verify", "--print-certs", out], env).splitlines()[0])

    phone = os.path.join(ROOT, "טלפון")
    os.makedirs(phone, exist_ok=True)
    shutil.copy(out, os.path.join(phone, "Rez.apk"))
    if os.path.exists(os.path.join(phone, "niggun.apk")):
        os.remove(os.path.join(phone, "niggun.apk"))
    print("built", out, os.path.getsize(out), "bytes, version", name)


if __name__ == "__main__":
    main()
