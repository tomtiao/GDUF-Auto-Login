"""Build the Manifest V3 ZIP for Microsoft Edge Add-ons."""

import json
from pathlib import Path
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile


def main():
    root = Path(__file__).resolve().parents[1]
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
    if manifest['manifest_version'] != 3:
        raise ValueError('The Edge Add-ons package requires Manifest V3')

    # Partner Center rejects the Firefox background entry, even when a worker is present.
    background = manifest['background']
    manifest['background'] = {
        'service_worker': background['service_worker'],
        'type': background['type'],
    }
    manifest.pop('browser_specific_settings', None)

    tracked_files = check_output(['git', 'ls-files', '-z'], cwd=root).decode().split('\0')
    runtime_suffixes = {'.js', '.html', '.css', '.png'}
    output = root / f"GDUF-Auto-Login-{manifest['version']}-Edge.zip"
    with ZipFile(output, 'w', ZIP_DEFLATED) as package:
        package.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=4) + '\n')
        for name in tracked_files:
            if name == 'LICENSE' or name.startswith('_locales/') or Path(name).suffix in runtime_suffixes:
                package.write(root / name, name)

    print(output)


if __name__ == '__main__':
    main()
