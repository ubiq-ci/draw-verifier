# Pinned signing keys

A ledger proves that each draw was signed by one of the keys published next to
it (`keys.json`). This file says which keys those must be. It is public and
versioned: its git history shows when each key was added, and a key cannot be
swapped without that change being visible here.

The verifier applies this list on its own. When it reads a ledger from a
registry listed below (web page with `?base=`, or the command line with
`--deployment <id>`), every key in that registry's `keys.json` must be pinned
here for that deployment, or the result is FAIL. For any other address it shows
each key's fingerprint and whether it is pinned, without failing.

The machine-readable copy of this list is [`src/pinned-keys.ts`](src/pinned-keys.ts);
a test keeps both in step.

## Deployments

### LONACI, Loto Bonheur (production)

- Id: `lonaci-loto-bonheur`
- Registries: `https://registry-lonaci.ubiq.ci`, `https://d7zr76u62zl87.cloudfront.net`

| Key id | SHA-256 of the public key (DER) | Pinned since |
|---|---|---|
| `ec256-06c3df02a2840045` | `06c3df02a28400458f066466d487c26b0a112eb259c057672136658a68ed4db3` | 2026-12-04 |

### LONACI, Loto Bonheur (test)

Test environment: its draws are not real draws.

- Id: `lonaci-loto-bonheur-test`
- Registries: `https://registry-lonaci-test.ubiq.ci`, `https://d3ismxx8xiy556.cloudfront.net`

| Key id | SHA-256 of the public key (DER) | Pinned since |
|---|---|---|
| `ec256-88c16a7cd74fadcf` | `88c16a7cd74fadcfdb2d47abc9370dadad9b58cb952dd4e5b5dc295e58380c67` | 2026-12-04 |

## Check a key yourself

The fingerprint is the SHA-256 of the key as stored in `keys.json` (base64 of
the DER SubjectPublicKeyInfo). The key id is `ec256-` followed by the first 16
hex digits of that fingerprint.

    jq -r '.["<key id>"]' keys.json | openssl base64 -d -A | openssl dgst -sha256

## When a key changes

Keys change: a scheduled rotation, a move of the signing service, or a
disaster-recovery site that signs with its own key. The rules:

1. A new key is added here, by a pull request on this repository, before it
   signs its first draw. For a disaster-recovery key, that is when the key is
   created, not when the recovery site is used.
2. A key is never removed. Draws signed with it stay in the ledger and still
   need it to verify.
3. The operator keeps every key that signed a draw in its `keys.json`.

A key that appears in a registry before it is pinned here makes that registry
FAIL until it is: that is the point. Moving the signing service without
changing the key material (for example a replica of the same key in another
region) keeps the same fingerprint and needs no change here.
