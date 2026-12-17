# Synchronization, integrity and BIDS-oriented interoperability (v0.7)

NeuroCanvas 0.7 adds a fully offline **Sync & Integrity Lab** and
interoperability exports. Both are designed for research audits, not
physiological diagnosis, clinical interpretation, or automatic artifact repair.

## 1. Acquisition integrity

Open an acquisition, then go to **Sync & Integrity Lab → Data integrity**.
NeuroCanvas audits:

- Nominal sampling frequency, sample count and recorded duration, considering
  the difference between `N/Fs` and `(N−1)/Fs`.
- Presence and uniqueness of channel labels; physical unit declarations and
  named bad channels that are no longer in the acquisition.
- Event onset, duration, chronological ordering, collisions and whether events
  fit the recorded time axis.
- Excluded segments and processing cutoffs relative to the Nyquist frequency.
- Metadata warnings that indicate a **truncated browser preview**.
- When the acquisition is held locally in the browser: dimensions, nonfinite
  amplitudes and exact constant values on a **bounded systematic sample** of
  approximately 2,048 points per channel.

No blanket "signal quality score" is assigned. These checks do **not** replace
inspection of raw signals, event timing verification, spectral artifact analysis
or reference comparisons.

When the acquisition is stored in the separate Python engine, the integrity
audit is explicitly **metadata-only**. The browser does not pretend to have
inspected arrays held by Python.

The JSON and TSV exports contain the issue list and aggregate statistics, not
raw signal arrays or original recording filenames. **Channel and event labels
must still be reviewed** before sharing, especially if names contain personal
information.

## 2. Two-clock timestamp alignment

Two independent acquisition devices may have both a start-time offset and
different clock speeds. The proposed correspondence is:

\[
t_\mathrm{reference}=a+b\,t_\mathrm{device}
\]

Here \(a\) is the relative timestamp offset, \(b\) a dimensionless scale, and
\((b-1)\times10^6\) is the estimated device-to-reference drift in ppm.

### Import format

For **explicit manually verified pairs**, import a CSV/TSV file with:

```csv
reference_s,device_s,label,included
1.247,1.010,S 11,true
6.247,6.010,S 12,true
11.248,11.010,S 11,true
```

Alternatively, import `reference_ms` and `device_ms` (or
`device_ms`/`onset_ms` for secondary events); these values are explicitly
converted from milliseconds to seconds. Semicolon-separated European CSVs may
use decimal commas. ISO timestamps or absolute epoch dates are not directly
accepted, to avoid timezone/clock-origin ambiguity.

All times are nonnegative seconds from the relevant device clock. A pair
is one physical event observed on **both** acquisition systems. The optional
`included` field excludes suspicious pairs without deleting their values.

For a **secondary event log**, import:

```csv
device_s,label,code,duration_s
1.010,S 11,11,0
6.010,S 12,12,0
11.010,S 11,11,0
```

If the active NeuroCanvas acquisition has corresponding markers, **Match active
recording triggers** pairs the *nth occurrence* of each code/label in time order.
This is a convenience preview and **not guaranteed matching**: missing triggers,
repeated markers or ordering changes may silently mismatch events. Review every
pair; prefer an explicit verified anchor table for critical scientific work.

### Fitting algorithm

**Offset-only:** the scale \(b\) is fixed to 1, and \(a\) equals the median of
the paired clock differences. One anchor suffices, but a single anchor cannot
support any drift estimate.

**Offset and drift:** at least three included anchor pairs are required.
The scale starts from a median of pairwise slopes (Theil–Sen-like robust
initialization), followed by an iterative Huber-weighted affine regression.
Samples with atypical residuals remain included unless manually excluded.
Residuals, RMSE, median absolute residual, maximum absolute residual, outlier
indicators and fitted parameters are exported. The UI also gives a descriptive
median, mean, MAD and RMSE of residuals **per original label/code** to help
identify uneven timestamp discrepancies. The active trigger codebook is
also used to **pool residuals across all trigger codes within a condition**,
without losing per-code results or treating conditions as independent when
they share codes. This grouping is descriptive; it does not by itself
identify a hardware transmission delay.

Clock-anchor pairs must be **unique and monotonically ordered on both
clocks**. Duplicated or crossed pairs are rejected to prevent a plausible but
incorrect fitted model. The lab also flags drift estimates based on a short
anchor span; drift estimation requires adequate observation time.

For independent verification, apply a preplanned external reference fit in
Python/NumPy or SciPy to known-good anchor pairs; agreement should be evaluated
at the acquisition's timing resolution. **A model fit is not a hardware latency
calibration**, and a low residual cannot prove sample-level cross-device
synchronization. A relationship may be nonlinear if an acquisition clock
resets, drops samples or changes sampling frequency.

### Export and safeguards

- `neurocanvas_clock_alignment.json`: model, anchor data, outlier flags,
  summary measures, and stated assumptions.
- `neurocanvas_clock_anchors.tsv`: all original pairs, include decisions,
  fitted timestamps and residuals.
- `neurocanvas_aligned_events.tsv`: predicted reference onsets, corrected
  durations, event codes, original timestamps and extrapolation flags.
- `neurocanvas_residuals_by_label.tsv`: descriptive residual summaries
  for each original trigger label.
- `neurocanvas_residuals_by_condition.tsv`: descriptive summaries pooled
  by the active codebook's experimental condition assignments. Overlapping
  conditions can contain the same anchors; do not treat them as independent.

The corrected event list is **derived data**. Original acquisition samples,
timestamps and recording metadata remain intact. Events outside the anchor
range are flagged as extrapolations, because their timing uncertainty may
increase as extrapolation distance grows.

A small seeded demonstration is provided with a known offset, known clock
drift and an injected atypical residual. Synthetic data do not establish
validity on a physical acquisition.

## 3. BIDS-oriented interoperability

In **Export & Reproducibility**, prepare an event/channel metadata export.
Provide pseudonymous alphanumeric subject/task identifiers and choose whether
to include original event labels (off by default for privacy).

The interface prepares five files, available separately or together as a
single small, bounded ZIP archive (no additional network service):

- `sub-<ID>_task-<TASK>_events.tsv`: event onset, duration, trial type, numeric
  code and sample index.
- `sub-<ID>_task-<TASK>_channels.tsv`: channel names, sensor type,
  *as-declared* physical units, quality-review status; unknown/unreviewed channels are set to `n/a`, not presumed good.
- `sub-<ID>_task-<TASK>_metadata.json`: source format, sampling frequency,
  duration, sample count and export provenance.
- `sub-<ID>_task-<TASK>_README.txt`: scope and validation caveats.

These are deliberately called **BIDS-oriented sidecars**, not a complete BIDS
dataset. In particular:

1. No EEG/physio raw acquisition is generated or added.
2. The metadata JSON is an auxiliary NeuroCanvas document, not a fully
   specified modality-specific `*_eeg.json` or `*_physio.json`.
3. Additional dataset-level files, metadata such as coordinate systems,
   manufacturer, units and power-line frequency may be needed.
4. Any eventual BIDS project must be validated independently with an
   appropriate BIDS Validator and the latest specification.

The export never silently renames original sensors, converts numerical units
or claims that timestamp synchronization was performed.

## 4. Scientific checks and limits

A positive integrity audit is not proof of good EEG, ECG, EDA, respiratory
or EMG data. Marker detection does not prove a stimulator's physical onset.
Drift estimates require multiple accurate anchors spanning the acquisition
duration; outliers and missing markers require manual review.

For research projects involving human participants, use encrypted,
institution-approved storage, minimize personal identifiers, retain acquisition
metadata and work with the original raw recordings. NeuroCanvas's browser mode
keeps selected files on the local device; a separately selected hosted Python
engine would imply transfer to that server.

## 5. Automated regression

- `synchronization.test.ts`: known slope/offset fixtures, one outlier,
  explicit exclusions, output invariants, parsing errors, formula injection
  and event extrapolation.
- `integrity.test.ts`: invalid metadata, channels, nonfinite and flat
  signals, Nyquist and sample count warnings, sample-free exports.
- `bidsExport.test.ts`: file schema and pseudonym defaults, event-label
  opt-in, invalid IDs and incomplete acquisition warnings.
- `syncIntegrity.spec.ts`: Chromium desktop/mobile workflows for the user
  interface and actual file downloads.

For external publication, additional tests against independently clocked
laboratory devices and realistic event loss patterns remain necessary.
