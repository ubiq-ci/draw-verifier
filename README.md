# draw-verifier

An independent verifier for signed lottery draw ledgers. It checks, for a
published ledger, that every draw is authentic and that the sequence has not
been altered:

- each entry's signature verifies against the published public key (ECDSA P-256),
- each stored hash matches the recomputed canonical hash of the record,
- the entries form an unbroken hash chain (linked `prevHash`, contiguous
  `seqNo`, no repeated draw id).
- for a known deployment, every published key is one pinned in
  [KEYS.md](KEYS.md).

It has no cryptographic dependencies: it uses the Web Crypto API, so the core
runs both in Node and in the browser.

Auditors: see [AUDITING.md](AUDITING.md) for a step-by-step guide to verifying a
published ledger (browser, command line, or library).

The hosted page is https://ubiq-ci.github.io/draw-verifier/. Changes between
versions are listed in [CHANGELOG.md](CHANGELOG.md); each version has a tag and a
[GitHub release](https://github.com/ubiq-ci/draw-verifier/releases).

## Install

```
npm install
npm run build
```

## Use as a CLI

```
node dist/src/cli.js <ledger.jsonl> <keys.json> [--deployment <id>]
```

- `ledger.jsonl`: one published entry per line.
- `keys.json`: a map of key id to base64 public key (X.509 SubjectPublicKeyInfo).

With `--deployment <id>` (an id from [KEYS.md](KEYS.md)), every key must also be
pinned for that deployment. The output lists each key's fingerprint and the
deployments that pin it.

Exit code 0 and `PASS` if everything verifies, 1 and a list of problems otherwise.
`node dist/src/cli.js --version` prints the verifier version.

## Use as a library

```ts
import { verifyLedger } from '@ubiq-ci/draw-verifier';

const result = await verifyLedger(entries, keys);
if (!result.ok) console.error(result.errors);
```

## Verify in the browser

```
npm run build:web
```

This bundles the verifier into `web/draw-verifier.js`. Serve the `web/` folder on
any static host (or locally, for example `npx serve web`) and open the page. It
verifies entirely in the browser, with nothing sent to a server.

Three ways to feed it a ledger:

- Open the page with the published location as a parameter and it fetches and
  verifies on its own: `index.html?base=<published-url>`.
- Paste that URL into "Verify a published ledger" and click Verify.
- Upload or paste `ledger.jsonl` and `keys.json` directly.

When fetching from a URL it reads `keys.json` plus either a single `ledger.jsonl`
or a paginated `manifest.json` and its `pages/` (so it scales to large ledgers),
and shows progress while it works. Cross-origin fetches need the published host
to send CORS headers; if it does not, download the files and use the upload form
or the CLI.

The result names the address the ledger and keys were read from, and each key
with its fingerprint. When that address is a registry listed in
[KEYS.md](KEYS.md), the keys must be the ones pinned there, or the result is
FAIL. For any other address the page shows whether each key is pinned: a look-alike
registry signed with another key shows its keys as not pinned. A registry with no draw yet (`manifest.json` with a count of 0)
passes with zero entries.
The page footer shows the verifier version.

## Published format

Each entry:

```json
{
  "record": { "version": "2.0", "seqNo": 0, "drawId": "...", "eventId": "...", "drawName": "...", "scheduledAt": "...", "closingDate": "...", "gameSpec": { }, "result": { }, "generatedAt": "...", "nonce": "...", "prevHash": "sha256:..." },
  "entryHash": "sha256:...",
  "keyId": "...",
  "signature": "<base64 DER ECDSA>"
}
```

`drawId` identifies the draw; `eventId`, `drawName`, `scheduledAt` (the scheduled
draw time) and `closingDate` (the betting cutoff) describe the event, so a signed
entry is self-describing. `generatedAt` is when the entry was produced.

The record is canonicalized with the JSON Canonicalization Scheme (RFC 8785)
before hashing and signing; the verifier recomputes that canonical form itself,
so it checks the actual draw numbers rather than trusting the published bytes.

## Test

```
npm test
```
