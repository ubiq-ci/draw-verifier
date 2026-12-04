#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { verifyLedger, type SignedEntry, type PublicKeys } from './verify.js';
import { VERSION } from './version.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] === '--version' || args[0] === '-v') {
    console.log(`draw-verifier ${VERSION}`);
    process.exit(0);
  }
  const [ledgerPath, keysPath] = args;
  if (!ledgerPath || !keysPath) {
    console.error(`draw-verifier ${VERSION}\nusage: draw-verifier <ledger.jsonl> <keys.json>\n       draw-verifier --version`);
    process.exit(2);
  }

  const entries = readFileSync(ledgerPath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as SignedEntry);
  const keys = JSON.parse(readFileSync(keysPath, 'utf8')) as PublicKeys;

  const result = await verifyLedger(entries, keys);
  if (result.ok) {
    console.log(`PASS: ${result.count} entries verified (signatures, hashes, chain).`);
    process.exit(0);
  }
  console.error(`FAIL: ${result.errors.length} problem(s):`);
  for (const e of result.errors) console.error('  - ' + e);
  process.exit(1);
}

main();
