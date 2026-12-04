# Changelog

All notable changes to this project. Versions follow [Semantic Versioning](https://semver.org/).

## [0.3.0] - 2026-12-04

### Added
- Web page: verify a published ledger from its address. The page reads `keys.json` and either `ledger.jsonl` or a paginated `manifest.json` and its pages, and shows progress. Opening `index.html?base=<address>` verifies on its own. Pasting or uploading the files still works.
- Web page: the result names the address the ledger and keys were read from, and the key ids.
- The version is shown in the page footer and by `draw-verifier --version`.
- `verifyLedger` takes an optional `onProgress` callback.
- `AUDITING.md`: a step-by-step guide for an external auditor, including how to check an RFC 3161 timestamp of the chain head.
- This changelog.

### Changed
- Web page: a failed download says what to check (the address, or a server that does not allow the page to read it) instead of a bare browser error.

## [0.2.2] - 2026-12-03

### Fixed
- Web page: the PASS/FAIL box is readable in the dark theme.

## [0.2.1] - 2026-06-26

### Fixed
- `scheduledAt` was missing from the canonical encoding, so it was not covered by the hash and signature checks. It is now encoded between `result` and `seqNo`, as in the draw engine.

## [0.2.0] - 2026-06-26

### Changed
- Record format 2.0: adds `eventId`, `drawName`, `scheduledAt` and `closingDate`, and renames `timestamp` to `generatedAt`. Version 0.1.0 only verifies the 1.0 format.

## [0.1.0] - 2026-06-24

### Added
- Verification of a signed draw ledger: ECDSA P-256 signature of each entry, recomputed RFC 8785 canonical hash, and the chain (linked `prevHash`, contiguous `seqNo`, no repeated draw id). Web Crypto only, no cryptographic dependency.
- Command line `draw-verifier <ledger.jsonl> <keys.json>`.
- Web page that verifies a pasted or uploaded ledger in the browser, deployed to GitHub Pages.

[0.3.0]: https://github.com/ubiq-ci/draw-verifier/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/ubiq-ci/draw-verifier/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/ubiq-ci/draw-verifier/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ubiq-ci/draw-verifier/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ubiq-ci/draw-verifier/releases/tag/v0.1.0
