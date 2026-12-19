"""Run before publishing: gives this build a new version number, so phones fetch every file afresh."""
import datetime
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
version = datetime.datetime.now().strftime('%Y.%m.%d.%H%M')


def stamp(name, pattern, repl):
    path = ROOT / name
    text = path.read_bytes().decode('utf-8')
    text, count = re.subn(pattern, repl, text)
    assert count, f'nothing to stamp in {name}'
    path.write_bytes(text.encode('utf-8'))


stamp('index.html', r'(name="version" content=")[^"]*', rf'\g<1>{version}')
stamp('index.html', r'(\.js\?v=)[\w.]+', rf'\g<1>{version}')
stamp('sw.js', r'(\.js\?v=)[\w.]+', rf'\g<1>{version}')
stamp('sw.js', r"(jordies-adventure-)[\w.]+'", rf"\g<1>{version}'")
(ROOT / 'version.json').write_text('{"version": "%s"}\n' % version, encoding='utf-8')
print('version', version)
