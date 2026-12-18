"""Package tested PyInstaller binaries and a bilingual quick-start guide."""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
import shutil
import subprocess
import tarfile
import zipfile


START_HERE = """NEUROCANVAS DESKTOP · OFFLINE SCIENTIFIC WORKBENCH

FRANÇAIS
1. Extraire entièrement l'archive dans un dossier de votre choix.
2. Windows : double-cliquer sur NeuroCanvas.exe.
   macOS : ouvrir NeuroCanvas.app. Le système peut demander une validation
           d'exécution d'une application non signée.
   Linux : lancer ./NeuroCanvas (ou le raccourci .desktop s'il est disponible).
3. L'interface s'ouvre automatiquement dans votre navigateur.
4. Importer les acquisitions puis utiliser les modules dans NeuroCanvas.
5. Pour arrêter le moteur, utiliser le bouton dans Personnalisation ou le
   panneau de lancement local.

Aucun Python, terminal, connexion distante ou sélection de dossier moteur
n'est nécessaire pour l'utilisation standard après extraction.
Les données sont traitées uniquement sur cet ordinateur.

ENGLISH
1. Extract the entire archive into a folder.
2. Windows: double-click NeuroCanvas.exe.
   macOS: open NeuroCanvas.app (the unsigned app may require OS approval).
   Linux: launch ./NeuroCanvas or use the provided desktop shortcut.
3. NeuroCanvas opens automatically in your default web browser.
4. Import recordings and use all scientific modules through the interface.
5. Stop the local engine from Personalization or the small launcher window.

No separate Python installation, command-line workflow, remote service or
manual link to an engine folder is needed after extraction.
All acquisitions remain on this computer.

SUPPORTED FILES / FORMATS
CSV, TSV, EDF, BDF, BrainVision (.vhdr + .eeg + .vmrk),
MNE FIF, EEGLAB SET, Biopac ACQ and supported archives.

SCIENTIFIC LIMITS
The local importer has resource limits; very large recordings may require
an optimized memory strategy. Verify units, sampling frequency and trigger
delays for each physical acquisition. NeuroCanvas is not a clinical device.

Source and licensing: https://github.com/lucper01/NeuroCanvas
"""


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--platform", required=True, choices=["windows", "linux", "mac"])
    p.add_argument("--archive", required=True)
    args = p.parse_args()
    base = Path.cwd()
    output_dir = base / "release"
    output_dir.mkdir(parents=True, exist_ok=True)
    output = output_dir / args.archive
    staging = base / "dist" / "NeuroCanvas"
    if args.platform == "mac":
        source = base / "dist" / "NeuroCanvas.app"
        if not source.is_dir():
            raise FileNotFoundError("macOS .app missing from PyInstaller output")
        dest = base / "release" / "NeuroCanvas-macOS"
        dest.mkdir(exist_ok=True)
        app_target = dest / "NeuroCanvas.app"
        if app_target.exists():
            shutil.rmtree(app_target)
        shutil.copytree(source, app_target, symlinks=True)
    else:
        if not staging.is_dir():
            raise FileNotFoundError("PyInstaller directory missing")
        dest = staging
        executable = staging / ("NeuroCanvas.exe" if args.platform == "windows" else "NeuroCanvas")
        if not executable.is_file():
            raise FileNotFoundError("Standalone executable missing")

    (dest / "START_HERE.txt").write_text(START_HERE, encoding="utf-8")
    shutil.copyfile(base / "LICENSE", dest / "LICENSE")

    if args.platform == "linux":
        shortcut = """[Desktop Entry]
Type=Application
Name=NeuroCanvas
Comment=Local neuroscience signal research workbench
Exec=NeuroCanvas
Terminal=false
Categories=Science;Education;
"""
        (dest / "NeuroCanvas.desktop").write_text(shortcut, encoding="utf-8")
        with tarfile.open(output, "w:gz") as archive:
            archive.add(dest, arcname="NeuroCanvas", recursive=True)
    elif args.platform == "windows":
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED,
                             compresslevel=6) as archive:
            for file in dest.rglob("*"):
                if file.is_file():
                    archive.write(file, arcname=str(Path("NeuroCanvas") / file.relative_to(dest)))
    else:
        # macOS ditto preserves .app symlinks, executable permissions and
        # resource forks, unlike a naive Python ZIP.
        subprocess.run(["ditto", "-c", "-k", "--sequesterRsrc", "--keepParent",
                        str(dest), str(output)], check=True)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    (output_dir / (args.archive + ".sha256")).write_text(
        f"{digest}  {args.archive}\n", encoding="utf-8")
    print(f"Packaged: {output} ({output.stat().st_size} bytes)")
    print(f"SHA256: {digest}")


if __name__ == "__main__":
    main()
