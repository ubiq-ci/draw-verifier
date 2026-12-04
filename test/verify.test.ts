import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalize, type DrawRecord } from '../src/canonical.js';
import { verifyLedger, type SignedEntry, type PublicKeys } from '../src/verify.js';
import {
  DEPLOYMENTS,
  keyFingerprint,
  deploymentForRegistry,
  checkPinnedKeys,
  type Deployment,
} from '../src/pinned-keys.js';

test('canonical encoding matches the engine golden vector', () => {
  const record: DrawRecord = {
    version: '2.0',
    seqNo: 0,
    drawId: 'draw-1',
    eventId: 'evt-1',
    drawName: 'Evening draw',
    scheduledAt: '2026-01-01T20:00:00Z',
    closingDate: '2026-01-01T19:45:00Z',
    gameSpec: {
      gameId: 'g1',
      draws: [
        { label: 'winning', pool: { min: 1, max: 90 }, count: 5, withReplacement: false, ordered: false },
        { label: 'machine', pool: { min: 1, max: 90 }, count: 5, withReplacement: false, ordered: false },
      ],
      distinctAcross: [['winning', 'machine']],
    },
    result: { winning: [1, 2, 3, 4, 5], machine: [6, 7, 8, 9, 10] },
    generatedAt: '2026-01-01T00:00:00Z',
    nonce: 'nonce123',
    prevHash: 'sha256:abc',
  };
  const expected = '{"closingDate":"2026-01-01T19:45:00Z","drawId":"draw-1","drawName":"Evening draw","eventId":"evt-1","gameSpec":{"distinctAcross":[["winning","machine"]],"draws":[{"count":5,"label":"winning","ordered":false,"pool":{"max":90,"min":1},"withReplacement":false},{"count":5,"label":"machine","ordered":false,"pool":{"max":90,"min":1},"withReplacement":false}],"gameId":"g1"},"generatedAt":"2026-01-01T00:00:00Z","nonce":"nonce123","prevHash":"sha256:abc","result":{"machine":[6,7,8,9,10],"winning":[1,2,3,4,5]},"scheduledAt":"2026-01-01T20:00:00Z","seqNo":0,"version":"2.0"}';
  assert.equal(canonicalize(record), expected);
});

function loadFixtures(): { entries: SignedEntry[]; keys: PublicKeys } {
  const entries = readFileSync(new URL('../../test/fixtures/ledger.jsonl', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as SignedEntry);
  const keys = JSON.parse(readFileSync(new URL('../../test/fixtures/keys.json', import.meta.url), 'utf8')) as PublicKeys;
  return { entries, keys };
}

test('verifies a valid signed ledger', async () => {
  const { entries, keys } = loadFixtures();
  const result = await verifyLedger(entries, keys);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.count, 3);
});

test('rejects a tampered number', async () => {
  const { entries, keys } = loadFixtures();
  const n = entries[0].record.result.winning[0];
  entries[0].record.result.winning[0] = (n % 90) + 1;
  const result = await verifyLedger(entries, keys);
  assert.equal(result.ok, false);
});

test('rejects a broken chain', async () => {
  const { entries, keys } = loadFixtures();
  entries[1].record.prevHash = 'sha256:' + '0'.repeat(64);
  const result = await verifyLedger(entries, keys);
  assert.equal(result.ok, false);
});

test('rejects an unknown key', async () => {
  const { entries } = loadFixtures();
  const result = await verifyLedger(entries, {});
  assert.equal(result.ok, false);
});

test('VERSION matches package.json', async () => {
  const { VERSION } = await import('../src/version.js');
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
  assert.equal(VERSION, pkg.version);
});

function deploymentPinning(keys: { keyId: string; sha256: string }[]): Deployment {
  return {
    id: 'fixture',
    name: 'Fixture',
    environment: 'test',
    registries: ['https://registry.example'],
    keys: keys.map((k) => ({ ...k, since: '2026-12-04' })),
  };
}

test('fingerprint is the SHA-256 of the DER key; the engine key id is its first 16 hex digits', async () => {
  const { keys } = loadFixtures();
  const [keyId, spki] = Object.entries(keys)[0];
  const fp = await keyFingerprint(spki);
  assert.match(fp, /^[0-9a-f]{64}$/);
  assert.equal(keyId, 'ec256-' + fp.slice(0, 16));
});

test('passes with keys pinned for the deployment', async () => {
  const { entries, keys } = loadFixtures();
  const [keyId, spki] = Object.entries(keys)[0];
  const deployment = deploymentPinning([{ keyId, sha256: await keyFingerprint(spki) }]);
  const result = await verifyLedger(entries, keys, { deployment });
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('fails when a published key is not pinned for the deployment', async () => {
  const { entries, keys } = loadFixtures();
  const deployment = deploymentPinning([{ keyId: 'ec256-0000000000000000', sha256: '0'.repeat(64) }]);
  const result = await verifyLedger(entries, keys, { deployment });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /is not pinned for Fixture \(test\)/);
});

test('fails when the key id is reused for another key', async () => {
  const { keys } = loadFixtures();
  const [keyId] = Object.keys(keys);
  const deployment = deploymentPinning([{ keyId, sha256: 'f'.repeat(64) }]);
  assert.equal((await checkPinnedKeys(keys, deployment)).length, 1);
});

test('an unpinned extra key fails even if no entry uses it', async () => {
  const { entries, keys } = loadFixtures();
  const [keyId, spki] = Object.entries(keys)[0];
  const deployment = deploymentPinning([{ keyId, sha256: await keyFingerprint(spki) }]);
  const extra = { ...keys, 'ec256-ffffffffffffffff': spki };
  const result = await verifyLedger(entries, extra, { deployment });
  assert.equal(result.ok, false);
});

test('an empty ledger passes when its keys are pinned', async () => {
  const { keys } = loadFixtures();
  const [keyId, spki] = Object.entries(keys)[0];
  const deployment = deploymentPinning([{ keyId, sha256: await keyFingerprint(spki) }]);
  const result = await verifyLedger([], keys, { deployment });
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.count, 0);
  assert.equal((await verifyLedger([], {}, { deployment })).ok, false);
});

test('finds a deployment from its registry address', () => {
  assert.equal(deploymentForRegistry('https://registry-lonaci.ubiq.ci')?.id, 'lonaci-loto-bonheur');
  assert.equal(deploymentForRegistry('https://Registry-Lonaci.ubiq.ci/')?.id, 'lonaci-loto-bonheur');
  assert.equal(deploymentForRegistry('https://registry-lonaci-test.ubiq.ci')?.id, 'lonaci-loto-bonheur-test');
  assert.equal(deploymentForRegistry('https://example.com'), undefined);
  assert.equal(deploymentForRegistry('not a url'), undefined);
});

test('pinned keys are well formed and listed in KEYS.md', () => {
  const keysMd = readFileSync(new URL('../../KEYS.md', import.meta.url), 'utf8');
  const ids = new Set<string>();
  for (const d of DEPLOYMENTS) {
    assert.ok(!ids.has(d.id), `duplicate deployment id ${d.id}`);
    ids.add(d.id);
    assert.ok(d.keys.length > 0, `${d.id} has no key`);
    for (const r of d.registries) {
      assert.match(r, /^https:\/\/[^/]+$/);
      assert.ok(keysMd.includes(r), `${r} missing from KEYS.md`);
    }
    for (const k of d.keys) {
      assert.match(k.sha256, /^[0-9a-f]{64}$/);
      assert.equal(k.keyId, 'ec256-' + k.sha256.slice(0, 16));
      assert.match(k.since, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(keysMd.includes(k.keyId) && keysMd.includes(k.sha256), `${k.keyId} missing from KEYS.md`);
    }
  }
});
