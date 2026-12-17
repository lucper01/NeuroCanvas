# Security & data privacy

NeuroCanvas is an offline-first research application, and personal or
participant-level physiological recordings may be sensitive.

## Browser mode

- The static GitHub Pages PWA can analyze supported formats entirely on the
  user's device and does not upload data to GitHub Pages.
- Browser session exports can include **raw physiological samples**. Do not
  upload or redistribute these files unless authorized.
- Processing recipes, scientific reports, sync metadata and BIDS-oriented
  sidecars may reveal sensor labels, events or experiment names. Review outputs
  before sharing. The integrity audit omits original filenames and raw samples.
- The Sync & Integrity Lab never mutates raw acquisition values. Time alignment
  produces a separately labeled corrected event timeline.

## Python engine modes

- The local FastAPI engine is intended for loopback use with `127.0.0.1`,
  not an unrestricted public network.
- The optional **shared** mode uses short-lived signed guest tokens, transient
  owner-scoped sessions, bounded uploads, rate limits and ephemeral data.
- A public demonstration service still needs a controlled hosting environment,
  application firewall / edge quotas, cost monitoring and appropriate
  institutional data protection agreements. Anonymous guest tokens are
  **not** authenticated research accounts.
- When switching to a remote Python engine, the UI requests explicit
  confirmation before transferring acquisition files.
- Session memory is not a permanent archive. Server restarts clear data.

## Security scope

- ZIP archives are checked for traversal and maximum extracted size.
- Importers reject unsupported file layouts instead of guessing sample times.
- BIDS-oriented exports deliberately do not invent source data, acquisition
  geometry or modal metadata.
- Formula-style text is escaped in newly generated tabular synchronization and
  BIDS sidecars to reduce spreadsheet injection risks.
- An institutional security audit and end-to-end privacy assessment are
  required before processing protected health information or identifiable
  participant data on any shared cloud engine.

See [PYTHON_ENGINE.md](PYTHON_ENGINE.md),
[SYNCHRONIZATION_AND_INTEGRITY.md](SYNCHRONIZATION_AND_INTEGRITY.md) and
[VALIDATION.md](VALIDATION.md).
