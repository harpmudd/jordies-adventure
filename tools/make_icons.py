"""Writes the home-screen icons (icon-180.png, icon-512.png) from tools/icon.html, which draws Jordie with the
game's own art. Needs Google Chrome; set CHROME to its path if it is not in the usual place.

    python tools/make_icons.py
"""
import os, pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'tools' / 'icon.html').as_uri()


def chrome():
    for p in (os.environ.get('CHROME'),
              r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
              shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('chrome')):
        if p and os.path.exists(p):
            return p
    sys.exit('Chrome not found: set CHROME to its path')


def write(size, exe, profile):
    out = ROOT / f'icon-{size}.png'
    subprocess.run([exe, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                    '--allow-file-access-from-files', f'--user-data-dir={profile}', f'--window-size={size},{size}',
                    '--virtual-time-budget=2000', f'--screenshot={out}', f'{PAGE}?n={size}&xmas=0'],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)
    print('wrote', out.name, out.stat().st_size, 'bytes')


exe = chrome()
with tempfile.TemporaryDirectory() as profile:
    for s in (180, 512):
        write(s, exe, profile)
