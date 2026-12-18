# NeuroCanvas Desktop 0.8 · Complete offline scientific workbench

> **Development status:** packaging and publication are paused. The following
> download instructions describe the intended distribution, not confirmation
> that the listed installers have been built or published. For current local
> work, use the source-development commands near the end of this document.

NeuroCanvas is a cross-platform, locally operated neuroscience and biosignal
analysis environment. Download one OS-specific archive, extract it, and
double-click the application. **No Python installation, terminal, hosted engine,
cloud account, connection to an engine folder or command-line analysis is
required for ordinary use.** The visual NeuroCanvas interface remains the sole
workspace for importing, inspecting, preprocessing, synchronizing and exporting
signals.

## Français · Téléchargements

La version Desktop contient **Python, FastAPI, SciPy, NumPy, pandas,
MNE-Python, NeuroKit2, bioread** et les fichiers de l'interface NeuroCanvas.
L'application démarre le moteur automatiquement sur une adresse locale
`127.0.0.1` avec le port 8765 si disponible (sinon un port libre), ouvre l'interface dans le navigateur par
défaut et s'y connecte. Les fichiers d'acquisition restent sur l'ordinateur.

Une fois les archives validées et publiées, choisir celle correspondant à son ordinateur dans
[GitHub Releases](https://github.com/lucper01/NeuroCanvas/releases) :

| Système | Archive |
| --- | --- |
| Windows 10/11, 64 bits | `NeuroCanvas-Windows-x64.zip` |
| macOS Intel | `NeuroCanvas-macOS-Intel.zip` |
| macOS Apple Silicon (M1/M2/M3/M4 et versions ultérieures) | `NeuroCanvas-macOS-AppleSilicon.zip` |
| Linux 64 bits | `NeuroCanvas-Linux-x64.tar.gz` |

1. Décompresser **entièrement** l'archive dans un dossier accessible en
   écriture et conserver le contenu `_internal` à côté du lanceur.
2. Sur Windows, double-cliquer sur `NeuroCanvas.exe`. Sur macOS, ouvrir
   `NeuroCanvas.app`. Sur Linux, exécuter `NeuroCanvas` depuis le gestionnaire
   de fichiers (selon les paramètres d'exécution de la distribution).
3. Un petit panneau de contrôle local apparaît et l'interface s'ouvre dans
   le navigateur. Les acquisitions et les visualisations sont manipulées
   **uniquement dans l'interface NeuroCanvas**.
4. Importer une acquisition. Choisir les canaux, conditions, analyses, filtres,
   seuils, epochages et exports depuis l'interface.
5. Pour arrêter, utiliser **Personnalisation → Arrêter NeuroCanvas sur cet
   ordinateur** ou fermer le panneau local. Sauvegarder les exports avant :
   les sessions Python en mémoire ne sont pas conservées au redémarrage.

Les applications distribuées peuvent être **non signées**. Les avertissements
Windows SmartScreen ou macOS Gatekeeper peuvent demander une validation.
Télécharger uniquement depuis la page GitHub officielle et vérifier le fichier
`.sha256` publié à côté de l'archive. Ne pas désactiver la sécurité du système.

**Configuration minimale pratique :** ordinateur 64 bits avec plusieurs Go de
RAM libre, une version récente du système et un navigateur moderne.
Windows 7 n'est pas une cible testée/supportée par cette distribution : une
ancienne configuration de laboratoire peut nécessiter un environnement Python
dédié et un build spécifique. macOS et les distributions Linux diffèrent dans
leurs politiques d'exécution et bibliothèques système ; le code source reste
disponible si le package ne démarre pas.

## English · All-in-one download

The download includes the complete Python scientific engine and all required
interface assets. Extract the archive, launch the executable or macOS app and
work exclusively through the visual NeuroCanvas interface. The application
connects automatically to its own bundled engine on a preferred **loopback port (8765)** with a free-port fallback; no external Python service or engine folder is necessary.

The small launcher window only opens/stops the engine; it does not contain
any scientific controls. Those remain in the browser UI.

The application handles local CSV/TSV, EDF/BDF, BrainVision companions, FIF,
EEGLAB SET, Biopac ACQ and supported archives using the available browser or
Python readers. Access to features depends on actual loaded data and on file
format. Visualization, event/grouping, filtering, ERP, spectral analysis,
quality reviews, ICA previews, MNE/NeuroKit2 methods, clock alignment and
scientific exports remain exposed in NeuroCanvas.

**Privacy:** the full Desktop app does not require remote upload. The API
listens only on `127.0.0.1`, serves the frontend on the **same origin**,
rejects foreign browser origins/hosts and keeps active Python sessions
in memory only. Explicit institutional-server mode remains an advanced
opt-in in the web interface; selecting it changes the privacy model.

**Scientific validation:** loading a file does not establish acquisition
integrity, calibration, precise stimulus latency or physiological validity.
Check event codes, sensor units, montage, sampling rate, preprocessing
and exclusions. The standalone package is not a diagnostic device.

## What is and is not included

Included:
- Python interpreter and scientific dependencies (MNE, NeuroKit2, SciPy,
  NumPy, pandas, bioread, FastAPI).
- Frontend interface compiled as static assets and served locally.
- Downloadable app for Windows x64, macOS Apple Silicon/Intel, Linux x64.
- Browser-based signal inspection and full local Python-backed analyses.
- Browser/engine auto-connection, local lifecycle controls and source
  transparency.
- Per-archive SHA256 integrity checksums.

Not included:
- Proprietary hardware firmware, drivers or licenses.
- Data from study participants or example identifiable recordings.
- A public Python server, cloud storage, shared research accounts or
  multiuser remote collaboration.
- Independent validation of all EEG/physiological algorithms and formats.
- Guaranteed handling of arbitrarily long recordings in RAM.
- Operating-system code signing / Apple notarization at this stage.

## Runtime boundaries and reproducibility

The local backend currently applies an input-size limit of approximately
150 MiB and a maximum data matrix of 20 million channel×sample values.
The browser's EDF/BDF and BrainVision modes can provide explicitly marked
bounded previews if appropriate. This release intentionally does not promise
arbitrarily large continuous acquisitions: larger recordings need a future
disk-backed or chunked analysis backend.

Browser session exports and the scientific report/provenance functions remain
available; **Python sessions in memory are temporary**. Export data and
recipes before closing the app.

The executable launches a local HTTP server bound to
`http://127.0.0.1:<available-port>`, not a remote network interface.
The launcher prefers port 8765 so browser-local language, theme and display preferences can persist across normal restarts. An occupied port is left untouched; the launcher falls back to a free port, which has a different browser storage origin. The UI detects the port automatically. Do not
open arbitrary external sites with a manually enabled permissive local API.

## For developers

The source is available under the project's MIT license.

### Local source workflow

Install Python 3.11 (recommended) or 3.12 and Node.js 22 LTS (or a compatible
version). From the root of the source checkout, run:

```bash
python scripts/local_workspace.py setup
python scripts/local_workspace.py check
python scripts/local_workspace.py start
```

On Windows, replace `python` with `py -3.11` if necessary. Setup downloads
dependencies into an isolated `.venv` and builds the React interface locally.
Neither the check nor start command deploys or publishes anything. Check
runs the real local API and verifies synthetic data, the viewport, a 10 Hz
EEG Welch PSD peak and the compiled HTML.

For SSH or terminal-only work, use
`python scripts/local_workspace.py start --no-browser`. Copy the printed
loopback address into a browser on the same machine, or use Ctrl+C to stop.
If Tk is installed but cannot open a display, the normal launcher also
keeps the engine running and displays the URL in the terminal.

The setup process is not a binary installer and the initial dependency
installation requires internet access. No remote service or separate engine
folder is needed after setup.

To build a portable executable for the current host system:

```bash
python -m pip install "pyinstaller>=6.15,<7"
python -m PyInstaller --noconfirm --clean NeuroCanvas.spec
```

The PyInstaller output is in `dist/NeuroCanvas` or
`dist/NeuroCanvas.app` on macOS. The GitHub Actions workflow
`.github/workflows/desktop.yml` builds four architecture-specific packages,
executes a **real executable API+UI self-test**, verifies startup without
using Python installed by the end user, generates `.sha256` files and
contains the future release publication workflow. Do not trigger it during the current local-development phase.

A separate Python-engine folder is only needed for **source development**.
In a published desktop package, the application and its engine are bundled
together; their directories must remain intact when moving the extracted
package.
