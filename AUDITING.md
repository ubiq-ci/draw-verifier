# Auditing the draws

This guide explains how to independently verify the published lottery draws,
without trusting the operator. The verifier is open source (MIT) and runs
entirely on your side.

## What is published

For the deployment you are auditing, the operator publishes a stable, read-only
URL with three files:

- `ledger.jsonl`: the signed draws, one JSON object per line, in order.
- `keys.json`: the public keys, a map of key id to base64 public key.
- `status.json`: a short summary, `{ ok, count, headHash, lastRunAt }`.

Ask the operator for the URL of the deployment you are auditing.

## What you are verifying

Each draw in the ledger is a signed, chained record. Verification confirms three
things:

1. Authenticity. Each draw is signed with ECDSA P-256. The signature checks out
   against the published public key for its key id, and only the holder of the
   matching private key (kept in an HSM or KMS) could have produced it.
2. Integrity. Each draw is hashed with SHA-256 and linked to the previous one
   (`prevHash`). Altering, inserting, removing or reordering any draw breaks the
   chain, and the verifier reports exactly where.
3. Completeness and order. Sequence numbers are contiguous from zero; a gap or a
   duplicate is flagged.
4. The keys themselves. Authenticity only holds if the published keys are the
   operator's real signing keys. Their fingerprints are pinned in
   [KEYS.md](KEYS.md), in this public repository, before they sign anything.
   For a registry listed there, a key that is not pinned is a FAIL.

Each draw is also self-describing: it carries `drawId`, `eventId`, `drawName`,
`scheduledAt` (the scheduled draw time) and `closingDate` (the betting cutoff),
so it can be matched against the announced schedule.

What verification does not assert on its own: that the values fed in were honest
(for example the correct closing time). That is established by reconciliation
(below) and by the immutability of the record (further below).

## How to verify

Pick whichever you prefer. All three run the same checks, entirely on your side.

### Option 1: in your browser, no install

The fastest way is one link: open the verifier page with the published location
as a parameter, and it fetches and verifies on its own.

    https://ubiq-ci.github.io/draw-verifier/?base=<published-url>

You get PASS, with the number of draws verified, or FAIL, with the exact
problems. It shows progress while it works, so a ledger with many draws is fine.
Everything runs in your browser; nothing is uploaded anywhere.

You can also do it by hand: open https://ubiq-ci.github.io/draw-verifier/, paste
the published URL into "Verify a published ledger" and click Verify. Or, if your
browser blocks the cross-site fetch, download `ledger.jsonl` and `keys.json` from
the published URL and upload (or paste) both files instead.

### Option 2: command line

    curl -O <published-url>/ledger.jsonl
    curl -O <published-url>/keys.json
    npx @ubiq-ci/draw-verifier ledger.jsonl keys.json --deployment <id>

`<id>` is the deployment id from [KEYS.md](KEYS.md); without `--deployment` the
keys are not required to be pinned. Output is `PASS: N entries verified
(signatures, hashes, chain, keys pinned for <id>).` with exit code 0, or `FAIL:`
with one line per problem and a non-zero exit code. Both list each key with its
fingerprint and the deployments that pin it.

### Option 3: as a library

    import { verifyLedger } from '@ubiq-ci/draw-verifier';
    const result = await verifyLedger(entries, keys); // { ok, count, errors }

## Reading the result

- `ok` with an empty error list: every signature is valid, the hash chain is
  intact, the sequence is complete and, for a registry listed in KEYS.md, every
  key is pinned. A registry with no draw yet passes with zero entries once its
  key is published.
- Each error names the entry and the problem (signature does not verify, broken
  chain, sequence gap, or unknown key).
- `status.json` carries `headHash`, the hash of the latest draw. Record it over
  time: an append-only ledger only ever extends, so the hash of a past entry must
  never change.

## Checking the signing keys

The signatures prove that the draws were signed with the keys in `keys.json`.
To trust that those keys belong to the operator's draw software, compare them
with a record the operator cannot rewrite quietly: [KEYS.md](KEYS.md) in this
repository. Its git history dates each key, and a new key must be pinned
before it signs its first draw.

The verifier does this comparison for the registries listed in KEYS.md. To do
it by hand, compute each key's fingerprint and look it up:

    jq -r '.["<key id>"]' keys.json | openssl base64 -d -A | openssl dgst -sha256

Keys can change (rotation, disaster recovery). Old keys are never removed, since
the draws they signed still need them. A key in `keys.json` that is not pinned,
or a pinned key that was added after the draws it signed, is worth raising.

## Reconciling with the schedule

Verification proves the draws are authentic and untampered. To also confirm they
correspond to the real, announced events, compare the self-describing fields of
each signed draw (`eventId`, `drawName`, `scheduledAt`, `closingDate`) against
the operator's pre-published draw schedule: there should be exactly one signed
draw per scheduled event, with matching times. A missing draw, an extra draw, or
a time that does not match the schedule is worth raising.

## Immutability of the record

Beyond the signature and the chain, each draw is also stored as a write-once
object with a retention lock, so it cannot be altered or deleted during the
retention period. To check this at the storage level, ask the operator for read
access to the immutable store.

In addition, the head of the chain is anchored to an independent RFC 3161
Time-Stamping Authority: the operator publishes the TSA's signed token (under
`anchors/`), which proves the published head existed at the TSA's recorded time. A
rewrite of past history would change the head and so contradict that third-party
timestamp, which the operator cannot forge or backdate.

You can verify an anchor yourself with standard tools. Each token file is named for
the head it covers; put that head hash in a file and verify, using the TSA's own CA
and certificate (obtained from the TSA, not the operator):

    printf '%s' "<headHash>" > head.txt
    openssl ts -verify -data head.txt -in <token>.tsr -CAfile <tsa-ca>.pem -untrusted <tsa>.crt

`Verification: OK` means the timestamp covers exactly that head and is signed by the
TSA; any other head fails with a message-imprint mismatch. Cross-check that the
anchored head equals the `entryHash` of the matching entry in the ledger.

## Why you can trust the verifier and not the operator

The verifier is an independent, open-source implementation in TypeScript using
the Web Crypto API. It recomputes the canonical form of each record and checks
the signatures and hashes itself, so it relies on neither the operator's software
nor their servers. You can read the source, rebuild it, or write your own from
the format described in the README.
