# NeuroCanvas

**NeuroCanvas** is an open-source, offline-first scientific workbench for exploring, transforming, visualizing and teaching neurophysiological and peripheral physiological signals. It combines a downloadable, self-contained local desktop application (bundled **Python, MNE-Python, NeuroKit2 and SciPy**) with an installable React/TypeScript PWA for browser-only demonstrations. The complete interactive interface is the analysis workspace in both modes.

The project is general-purpose and independent of any single experiment or research programme.

## Download NeuroCanvas Desktop (Python included, no setup)

**The recommended way for scientists and laboratories to use every local
analysis tool** is the all-in-one desktop archive from
[GitHub Releases](https://github.com/lucper01/NeuroCanvas/releases).
NeuroCanvas Desktop includes the Python interpreter, MNE-Python,
NeuroKit2, SciPy, NumPy, pandas, bioread and the complete interactive UI.

Download the archive for Windows x64, macOS Apple Silicon, macOS Intel or
Linux x64; extract it fully and double-click the NeuroCanvas executable
(or `NeuroCanvas.app` on macOS). The included engine starts on
`127.0.0.1` and the interface opens automatically in the default browser.
**No manual folder linking, Python installation or command line is needed.**
All scientific controls, visualizations and exports remain inside NeuroCanvas.

No external account or cloud processing service is involved. Researchers can
keep experimental acquisitions on their own computer and work offline after
downloading. Large recordings are still subject to documented memory and
import-size limits; the desktop package does not imply unlimited streaming.

See [Desktop downloads, first launch and supported operating systems](docs/DESKTOP_PACKAGE.md).

## Modules

| Module | Scope |
| --- | --- |
| Overview | Active recording, duration, sampling rate, channel count, recent signals and quick actions |
| Batch Inventory | Inspect up to 150 EDF/BDF, BrainVision or CSV/TSV headers offline; review durations, channels, Fs, markers and companion files; export privacy-aware inventory CSV/JSON and open files for analysis |
| Sync & Integrity Lab | Check sampling metadata, physical units, event timing, sample arrays, filter cutoff/preview integrity; align independent acquisition clocks with robust offset/drift models, visual residuals, manual anchor review and non-destructive corrected-event exports |
| Signal Explorer | Channel selection, synchronized temporal traces, zoom/scroll, event annotations and unprocessed/processed comparison |
| Signal Processing | High/low/band-pass, notch, baseline mean removal, linear detrending, rectification, EEG average referencing and a non-destructive operation history |
| Frequency Lab | Single-sided FFT amplitude spectrum, Welch PSD, spectrograms and numerical integration of canonical EEG frequency bands |
| Neurophysiology Lab | Event-aligned averages with SEM; dedicated ECG, EDA, respiration, EMG, PPG and EOG signal processing using NeuroKit2 |
| Advanced Analysis | Channel QC, magnitude-squared coherence, MNE multichannel PSD and epochs, 10–20 montage preview, exploratory ICA and NeuroKit2 HRV |
| Artifact Review | Non-destructive bad-channel/interval review; multichannel temporal QC heatmap, explicit relative amplitude/flat flags, all-window CSV audit and optional exclusion of marked epochs |
| Trigger & Epoch Studio | Detect integer-coded TTL/status pulses; define code meanings and pooled experimental conditions; extract epochs, inspect paginated trials, review individual trials with reasons, view condition-average waveforms and trial heatmaps, and export scientific measurements |
| Internationalization | Automatic French/English interface by browser language, manual overrides and compact/standard display personalization |
| Learning Studio | Seeded synthetic EEG, ECG, EDA, respiration, EMG and trigger-code demonstrations with adjustable oscillation frequency and signal noise |
| Export & Reproducibility | Raw/processed CSV, provenance JSON, locally restorable browser sessions, reusable preprocessing recipe JSON, FR/EN self-contained printable HTML/JSON audit reports, trial decisions, trigger codebooks, epoch CSV/NPZ, synchronization/alignment reports, conservative BIDS-oriented event/channel sidecars and PNG/SVG figures |

**Browser mode** can open CSV/TSV, EDF, BioSemi BDF, BrainVision VHDR/EEG/VMRK companion files, and load/save local JSON sessions.

**No cloud engine is required** for the offline workflows described below. GitHub Pages only distributes the PWA; browser-based analyses execute on the user's device. MNE-Python and NeuroKit2 remain optional, locally installed alternatives for specialized scientific analyses and unsupported file formats. Shared hosting is not part of the default workflow.
 It can generate demonstrations, identify coded trigger pulses, group trial events and run fast exploratory analysis without a server. **Python mode** enables additional file formats and specialized biomedical algorithms. Python analysis runs **on the user's own computer**, not on GitHub Pages.

## Visual interface

The default interface uses **Neural Night**, a dark, instrument-style neuroscience dashboard with a conceptual luminous brain illustration, live-session waveform previews and PSD-derived frequency-band visualizations. The spectral graphics represent actual available data, not cognitive-state diagnoses. The brain graphic is illustrative rather than a measured MRI or source reconstruction.

Choose **Personalization → Appearance → Dark / Light** to switch between the dark immersive interface and the lighter **Research Light** view. Theme, French/English interface language and standard/compact density preferences are stored locally on the current device. Scientific values and acquisition metadata are not transformed by UI preferences.

On-screen Plotly figures follow the active theme. PNG/SVG scientific plot exports use white-background presentation for reports and manuscripts.

See [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) for the color system, accessibility considerations and visuals' scientific scope.

## Data support

| File | Browser | Python |
| --- | --- | --- |
| CSV / TSV, numeric columns | Yes | Yes |
| JSON exported local session | Yes | Not required |
| BioSemi BDF / EDF | Yes (continuous, uniform-Fs channels, physical calibration and TTL/status) | MNE |
| FIF | No | MNE |
| BrainVision VHDR + associated files | Yes (.vhdr + .eeg + .vmrk, common multiplexed/vectorized binary variants) | MNE |
| EEGLAB SET | No | MNE |
| Biopac ACQ | No | bioread |
| ZIP containing supported files | No | Yes (import selection; accompanied files retained) |

### Import recorded electrophysiology files in the PWA

Choose **Import** in NeuroCanvas, then select your EDF or BDF file directly: no Python service is needed. For BrainVision, select the three companion files (`.vhdr`, `.eeg`, `.vmrk`) in the same file dialog, using Ctrl-click / multiple file selection.

The browser reads the **original recorded file locally**, without uploading it to GitHub Pages or a remote service. When the local Python service is actually available, NeuroCanvas tries the full Python EDF/BDF import first, falling back to the browser preview if Python cannot load the file; the fallback is signaled as a warning. Physical calibrations from EDF/BDF and channel resolutions/units from BrainVision are applied; BDF Status 24-bit values are retained so their lower trigger bits can be extracted using the **0xFFFF** mask in Trigger & Epoch Studio. EDF+ annotations and BrainVision markers are retained when available.

Import safeguards are intentional:

- **Memory:** EDF, BDF and BrainVision readers use file-range reads, so even large acquisition files need not be loaded entirely into RAM. At most **6 million channel × sample values** are decoded into the active browser session; longer files yield a clearly marked **initial preview** with an explicit truncation warning. The original file is never edited. The local Python service remains recommended when the complete acquisition is needed.
- **Timing:** EDF+/BDF+ discontinuous segments and multiple channel sample rates are rejected instead of silently shifting time or resampling. Use MNE-Python for these cases.
- **Scope:** raw FIF, EEGLAB SET, Biopac ACQ and ZIP bundles still require the local Python engine. Browser mode supports continuous EDF/BDF and the specified BrainVision binary variants only.
- **Scientific quality:** verify original sample rate, hardware trigger latency, trigger codes, gain, units and annotations before interpreting results. Browser calculations are exploratory; use a validated pipeline for research publications.


For CSV/TSV, use a header row and one signal per column. Optional **time_s** should contain equally spaced time coordinates in seconds. Without it, specify the **sampling frequency in Hz** before import. Never assume a default sampling frequency for real data. An example:

```csv
time_s,Fz,Cz,ECG
0,0.000001,0.000002,0.2
0.004,0.000002,0.000001,0.3
0.008,0.000001,-0.000001,0.4
```

For a quick trigger demonstration, open Learning Studio and load the synthetic recording: it includes a **TRIGGER TTL** channel with codes 11, 12, 21 and 22 and preconfigured Visual/Auditory conditions. In Trigger & Epoch Studio, preview and confirm pulses, modify condition groupings, compute epochs aligned to each trigger, examine single trials and trial heatmaps, and save a reusable analysis protocol that contains no raw signal samples. Do not infer hardware trigger timing from these synthetic signals.

No automatic calibration or guessing of unit scaling is applied to generic CSV data. Assign sensor types and units explicitly, verifying that the **underlying numerical values already match the declared units**. EEG analyzed by MNE is internally represented in volts.

## Extended offline scientific workflows

NeuroCanvas 0.6 adds **Batch Inventory**, **multichannel QC matrix**, **Processing Recipe Studio** and **reproducible scientific audit exports**. These features are implemented in the browser, require no hosted Python service and do not upload acquisitions.

- **Batch Inventory:** select multiple EDF/BDF/BrainVision/CSV/TSV files. Only metadata-bearing headers are scanned, avoiding full acquisition reads. EDF+/BDF+ discontinuity and mixed sample rates are signaled. The interface does not invent sampling rates for CSV. Results may be exported to CSV/JSON, with filenames redacted by default.
- **All-channel artifact screening:** review relative high-amplitude periods, flat signal periods and previously marked intervals on a time-by-channel heatmap. Colors are screening aids, not diagnostic labels. Click the channel's Inspect control to navigate to a specific interval. CSV exports retain every window, even if the visualization aggregates adjacent bins.
- **Processing recipes:** export or import pipelines using a versioned JSON schema. Imported recipes are previewed and never executed automatically. Unsupported methods, missing channels, invalid cutoff frequencies, Nyquist violations and attempts to filter trigger/status channels are explicitly rejected. Sampling and unit mismatches are disclosed.
- **Scientific reports:** export a standalone, bilingual HTML report that can be printed to PDF using the browser, plus a structured JSON report. Reports contain metadata, channel units, processing steps, events, manually marked exclusions, descriptive multichannel QC counts and scientific limitations. They contain no raw or processed signal arrays, and source filenames are hidden by default. **Filename masking alone is not anonymization**: event labels, notes and metadata may still identify a recording.

See [OFFLINE_WORKFLOWS.md](docs/OFFLINE_WORKFLOWS.md) for interpretation and reproducibility.

## Multimodal synchronization and acquisition integrity (v0.7)

The new **Sync & Integrity Lab** operates offline and works with current
recording metadata. It examines nominal Fs, sample/recording length, channel
names and units, event timelines, processing cutoffs, and a bounded sample
inspection when raw arrays are available in the browser.

For independent acquisition systems, import matched timestamp pairs
(`reference_s,device_s,label,included`) and optionally a secondary event log
(`device_s,label,code,duration_s`). NeuroCanvas estimates a robust offset and
affine clock drift, displays per-pair millisecond residuals, and lets the user
reversibly exclude suspected mismatches. JSON and TSV exports retain original
paired times, model settings and explicit warnings about extrapolation and
hardware latency. **The algorithm does not shift original signal samples.**

The export page now also prepares **BIDS-oriented sidecar metadata**
(`events.tsv`, `channels.tsv`, JSON context, README). These files by
themselves are **not a valid BIDS dataset**, and no raw data are silently
included. Event labels are anonymized by default; review channel labels and
timestamps for possible identifiers before sharing.

See [Synchronization, Integrity & Interoperability](docs/SYNCHRONIZATION_AND_INTEGRITY.md)
for mathematical assumptions, examples, validation scope and known limitations.

## Run the browser app

Requires Node.js 22 or a compatible current LTS.

```bash
cd frontend
npm install
npm run dev
```

Open **http://127.0.0.1:5173**.

For a production build:

```bash
cd frontend
npm run build
npm run preview
```

The web UI can be installed as a progressive web app on browsers that support installation. Offline use covers cached frontend assets and browser-side processing after the app has been installed or loaded at least once.

## Run the optional scientific Python engine

**Developer/source use only:** the published Desktop packages already contain Python 3.11 and all necessary dependencies. No Python commands or manually linked engine folder are required for ordinary researchers.

For developers who want to run the engine from source, Python 3.11 in a virtual environment is recommended.

On Linux/macOS:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

On Windows PowerShell:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

The API responds at **http://127.0.0.1:8000/api/health** and the automatically generated interactive API documentation at **http://127.0.0.1:8000/docs**. Select **Vérifier la connexion** in the web app. When the engine is running, newly imported recordings are processed by Python.

The standalone launcher operates **only on loopback** and serves its visual interface and API from the same origin. The local package rejects foreign origins and host headers. The shared-server code remains available to institutions with approved infrastructure, but no public Python hosting platform is used or required by the official NeuroCanvas Desktop distribution. Never upload identifiable human-subject data to an unapproved remote engine.

## Deploy the PWA on GitHub Pages

The repository includes a workflow at `.github/workflows/pages.yml`. Enable **Settings → Pages → Build and deployment → GitHub Actions** on the repository, and push to `main` (or trigger the workflow manually). When publishing is configured successfully, the frontend should be available at:

https://lucper01.github.io/NeuroCanvas/

GitHub Pages distributes the **browser-only PWA**, not a cloud-hosted scientific Python engine. The download link on the main dashboard leads to the complete local desktop releases. Local Desktop includes both UI and scientific Python, starts automatically and never requires a cloud service. The optional institutional HTTPS connection is for explicitly approved lab deployments, not the public default.

## Processing and scientific validity

- Raw data and processed data remain separate; the processing pipeline is recalculated from original samples.
- Browser filters are a **pedagogical preview** and are not a validated replacement for SciPy second-order-section zero-phase filters.
- Welch PSD and FFT amplitude spectra are **different estimators with different units** and should not be conflated.
- Event-locked averages and basic peak detection are **not quality-controlled EEG/ECG pipelines** by themselves.
- The ICA functionality is **exploratory**; no automatic ICA component exclusion or clinical interpretation is performed.
- HRV frequency-domain and nonlinear metrics require sufficient recording length, proper peak verification and appropriate assumptions.
- Standard 10–20 electrode positions are approximate templates, not measured electrode coordinates.
- The project is **not medical software** and must not be used to diagnose or treat patients.

See [VALIDATION.md](docs/VALIDATION.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md), [TRIGGERS.md](docs/TRIGGERS.md), [INTERNATIONALIZATION.md](docs/INTERNATIONALIZATION.md) and [ROADMAP.md](docs/ROADMAP.md).

## Testing

```bash
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest -q tests
```

The GitHub Actions workflows provide a Python test job and a React production build/deployment. Passing tests demonstrate basic computational expectations, **not scientific validation on real recordings**.

## References

- Gramfort, A. et al. (2013). MEG and EEG data analysis with MNE-Python. *Frontiers in Neuroscience*, 7, 267. https://doi.org/10.3389/fnins.2013.00267
- Makowski, D. et al. (2021). NeuroKit2: A Python toolbox for neurophysiological signal processing. *Behavior Research Methods*, 53, 1689–1696. https://doi.org/10.3758/s13428-020-01516-y
- Virtanen, P. et al. (2020). SciPy 1.0: Fundamental algorithms for scientific computing in Python. *Nature Methods*, 17, 261–272. https://doi.org/10.1038/s41592-019-0686-2

## License

MIT. See [LICENSE](LICENSE).
