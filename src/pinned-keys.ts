import type { PublicKeys } from './verify.js';

/**
 * Signing keys pinned in this repository, per deployment.
 *
 * A ledger only proves it was signed by the keys published next to it. Pinning
 * ties those keys to a record the operator cannot rewrite quietly: this file is
 * public, and its git history dates every key. When a ledger is read from a
 * deployment's registry, every key it serves must be pinned here, or the
 * verification fails.
 *
 * Keys do change (rotation, a disaster-recovery key). A new key is added here,
 * by a pull request, before it signs its first draw. A key is never removed:
 * it is still needed to verify the draws it signed. KEYS.md lists the same keys
 * for humans; a test keeps the two in step.
 */

export interface PinnedKey {
  /** Key id as it appears in keys.json and in each signed entry. */
  keyId: string;
  /** SHA-256 of the DER SubjectPublicKeyInfo, lowercase hex. */
  sha256: string;
  /** Date the key was pinned (YYYY-MM-DD). */
  since: string;
}

export interface Deployment {
  /** Stable identifier, used by the command line (--deployment). */
  id: string;
  /** Operator and game, as shown in results. */
  name: string;
  environment: 'production' | 'test';
  /** Published registry addresses (no trailing slash). */
  registries: string[];
  keys: PinnedKey[];
}

export const DEPLOYMENTS: readonly Deployment[] = [
  {
    id: 'lonaci-loto-bonheur',
    name: 'LONACI, Loto Bonheur',
    environment: 'production',
    registries: ['https://registry-lonaci.ubiq.ci', 'https://d7zr76u62zl87.cloudfront.net'],
    keys: [
      {
        keyId: 'ec256-06c3df02a2840045',
        sha256: '06c3df02a28400458f066466d487c26b0a112eb259c057672136658a68ed4db3',
        since: '2026-12-04',
      },
    ],
  },
  {
    id: 'lonaci-loto-bonheur-test',
    name: 'LONACI, Loto Bonheur',
    environment: 'test',
    registries: ['https://registry-lonaci-test.ubiq.ci', 'https://d3ismxx8xiy556.cloudfront.net'],
    keys: [
      {
        keyId: 'ec256-88c16a7cd74fadcf',
        sha256: '88c16a7cd74fadcfdb2d47abc9370dadad9b58cb952dd4e5b5dc295e58380c67',
        since: '2026-12-04',
      },
    ],
  },
];

/** SHA-256 of a base64 SubjectPublicKeyInfo, lowercase hex. */
export async function keyFingerprint(spkiBase64: string): Promise<string> {
  const bin = atob(spkiBase64);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', der));
  let hex = '';
  for (const b of digest) hex += b.toString(16).padStart(2, '0');
  return hex;
}

function normalizeBase(url: string): string | null {
  try {
    const u = new URL(url.trim());
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return null;
  }
}

/** The deployment whose registry is at this address, if any. */
export function deploymentForRegistry(base: string): Deployment | undefined {
  const b = normalizeBase(base);
  if (!b) return undefined;
  return DEPLOYMENTS.find((d) => d.registries.some((r) => normalizeBase(r) === b));
}

export function deploymentById(id: string): Deployment | undefined {
  return DEPLOYMENTS.find((d) => d.id === id);
}

export interface KeyReport {
  keyId: string;
  sha256: string;
  /** Deployments that pin this key (same key id and fingerprint). */
  pinnedFor: Deployment[];
}

/** Fingerprint of each published key, and which deployments pin it. */
export async function describeKeys(keys: PublicKeys): Promise<KeyReport[]> {
  const out: KeyReport[] = [];
  for (const [keyId, spki] of Object.entries(keys)) {
    let sha256: string;
    try {
      sha256 = await keyFingerprint(spki);
    } catch {
      sha256 = '';
    }
    const pinnedFor = DEPLOYMENTS.filter((d) => d.keys.some((k) => k.keyId === keyId && k.sha256 === sha256));
    out.push({ keyId, sha256, pinnedFor });
  }
  return out;
}

/**
 * Problems with the published keys for a known deployment: every key served
 * must be pinned for it, and there must be at least one. Empty when all is well.
 */
export async function checkPinnedKeys(keys: PublicKeys, deployment: Deployment): Promise<string[]> {
  const label = `${deployment.name} (${deployment.environment})`;
  const entries = Object.entries(keys);
  if (entries.length === 0) return [`no public key published for ${label}`];
  const errors: string[] = [];
  for (const [keyId, spki] of entries) {
    let sha256: string;
    try {
      sha256 = await keyFingerprint(spki);
    } catch {
      errors.push(`key ${keyId} is not a valid base64 public key`);
      continue;
    }
    if (!deployment.keys.some((k) => k.keyId === keyId && k.sha256 === sha256)) {
      errors.push(`key ${keyId} (SHA-256 ${sha256}) is not pinned for ${label} in KEYS.md`);
    }
  }
  return errors;
}
