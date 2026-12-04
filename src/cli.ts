#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { verifyLedger, type SignedEntry, type PublicKeys } from './verify.js';
import { DEPLOYMENTS, deploymentById, describeKeys, type KeyReport } from './pinned-keys.js';
import { VERSION } from './version.js';

const USAGE = `draw-verifier ${VERSION}
usage: draw-verifier <ledger.jsonl> <keys.json> [--deployment <id>]
       draw-verifier --version

--deployment <id>  also require every key in keys.json to be pinned for that
                   deployment (KEYS.md): ${DEPLOYMENTS.map((d) => d.id).join(', ')}`;

function keyLine(r: KeyReport): string {
  const pinned = r.pinnedFor.length
    ? `pinned for ${r.pinnedFor.map((d) => `${d.id} (${d.name}, ${d.environment})`).join(', ')}`
    : 'not pinned in KEYS.md';
  return `  key ${r.keyId} SHA-256 ${r.sha256 || '(invalid key)'}: ${pinned}`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] === '--version' || args[0] === '-v') {
    console.log(`draw-verifier ${VERSION}`);
    process.exit(0);
  }

  let deploymentId: string | undefined;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--deployment') deploymentId = args[++i] ?? '';
    else files.push(args[i]);
  }
  const [ledgerPath, keysPath] = files;
  const deployment = deploymentId === undefined ? undefined : deploymentById(deploymentId);
  if (!ledgerPath || !keysPath || files.length > 2 || (deploymentId !== undefined && !deployment)) {
    console.error(USAGE);
    process.exit(2);
  }

  const entries = readFileSync(ledgerPath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as SignedEntry);
  const keys = JSON.parse(readFileSync(keysPath, 'utf8')) as PublicKeys;

  const result = await verifyLedger(entries, keys, { deployment });
  const keyLines = (await describeKeys(keys)).map(keyLine);
  if (result.ok) {
    const pinned = deployment ? `, keys pinned for ${deployment.id}` : '';
    console.log(`PASS: ${result.count} entries verified (signatures, hashes, chain${pinned}).`);
    for (const l of keyLines) console.log(l);
    process.exit(0);
  }
  console.error(`FAIL: ${result.errors.length} problem(s):`);
  for (const e of result.errors) console.error('  - ' + e);
  for (const l of keyLines) console.error(l);
  process.exit(1);
}

main();
