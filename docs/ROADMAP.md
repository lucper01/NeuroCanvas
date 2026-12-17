# Product roadmap

This list distinguishes the existing code from **future scope**. Nothing in this document should be interpreted as already deployed or scientifically validated.

## Implemented code in the first repository iteration

- Responsive light-theme React PWA and interactive Plotly charts.
- Offline browser demo, CSV import, educational preprocessing, FFT/PSD/spectrogram, basic ERP.
- Source selection, time navigation, channel classification and annotation.
- Local FastAPI backend with MNE, NeuroKit2 and SciPy.
- EDF/BDF/FIF/BrainVision/EEGLAB/ACQ and zipped-recording import.
- Python filtering, interpolation warnings, provenance and data exports.
- QC, coherence, MNE EEG PSD/epochs/ICA preview/montage and NeuroKit2 HRV.
- Manual, reversible bad-segment and bad-channel review; opt-in exclusion when epoching.
- Digital status trigger detection (integer-coded transitions, minimum width/spacing, optional bit mask), trigger codebook, many-to-one experimental condition grouping, conditional epochs, event/epoch CSV exports.
- Browser-language FR/EN interface, persistent Personalization menu and standard/compact density.
- Per-trial reversible rejection decisions with justification, optionally respected by condition-locked epochs.
- Paged trials, event-aligned heatmaps, signed area and peak measurements, condition-level CSV and a validated reusable JSON analysis protocol.
- Basic simulation-based unit tests.
- Offline batch metadata inventory across EDF/BDF/BrainVision/CSV without loading raw signal arrays.
- All-channel temporal quality heatmap, per-channel flags and full QC window CSV.
- Portable preprocessing recipes with explicit confirmation, channel-type safeguards and Nyquist validation.
- Self-contained FR/EN HTML research audit reports and structured, sample-free JSON.
- Offline Sync & Integrity Lab with sample/metadata consistency checks, robust affine clock alignment, manually reviewable anchors, safe CSV/TSV imports, extrapolation warnings and source-preserving exports.
- Privacy-aware BIDS-oriented events/channels metadata sidecars (clearly not a complete BIDS dataset).

## Priority next (not yet implemented)

1. Regression tests against fixed known-good MNE, SciPy and NeuroKit2 outputs; continuous frontend browser tests.
2. Optional Tauri desktop distribution for the offline-first PWA, with clear local-only permissions and automatic updates.
3. True chunked/streaming and disk-backed handling of very large BDF/EDF/FIF datasets.
4. Per-modality acquisition setup wizard with explicit sensor-unit conversion, orientation and calibration validation.
5. Large-scale disk-backed trial annotations and shared collaborative reviewer agreements (rather than current local, single-user review).
6. EEG reference/interpolation workflows and sensor-space topographic maps with measured montage coordinates.
7. Rich ICA component visualization, user decisions and annotated reports.
8. NeuroKit2 event-related and interval-related EDA/RSP/ECG pipelines with publishable tables.
9. Validated time-frequency Morlet/multitaper pipelines and inferential tools.
10. User-configurable and testable export templates: BIDS derivatives, FIF, EDF-compatible derivatives when appropriate, HTML/PDF scientific reports.

## Later development

- Direct synchronization to independently verified hardware TTL/photodiode/respiratory events, clock-reset/discontinuity handling and residual uncertainty intervals.
- BioSemi 128 and Biopac channel presets without project-specific assumptions.
- Batch processing and reproducible YAML pipelines.
- Provenance hashing, anonymization helper, controlled sharing and secure research storage.
- Interactive montage visualization, connectivity graphs and source localization (when electrode geometry permits).
- Learning modules on sampling, filter phase, leakage, referencing, artifact biases and synthetic pathological cases.
- Independent validation and accessibility/usability audit.

Development should remain modular, version-controlled and conservative about automatic interpretation of physiological features.
