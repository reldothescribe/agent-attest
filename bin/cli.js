#!/usr/bin/env node
/**
 * agent-attest CLI
 * 
 * Usage:
 *   agent-attest create --agent "@MyAgent" --key 0x... > attestation.json
 *   agent-attest verify attestation.json
 *   agent-attest verify --json '{"version":"1.0",...}'
 */

import { createAttestation, verifyAttestation, verifyWithChecks, toCompact, fromCompact } from '../lib/index.js';
import { readFileSync, existsSync } from 'fs';

const args = process.argv.slice(2);
const command = args[0];

function getArg(name) {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 ? args[idx + 1] : null;
}

function hasFlag(name) {
  return args.includes(`--${name}`);
}

function printUsage() {
  console.log(`
agent-attest - Cryptographic wallet attestations for AI agents

USAGE:
  agent-attest create --agent <id> --key <private-key> [options]
  agent-attest verify <file.json | --json '...'>
  agent-attest help

CREATE OPTIONS:
  --agent <id>        Agent identifier (e.g., "@MyAgent", "agent.eth")
  --key <0x...>       Private key (or set PRIVATE_KEY env var)
  --statement <text>  Custom attestation statement
  --nonce <number>    Custom nonce for uniqueness

VERIFY OPTIONS:
  --expect-agent <id>     Verify agent ID matches
  --expect-wallet <addr>  Verify wallet matches
  --max-age <seconds>     Verify attestation is fresh

EXAMPLES:
  # Create attestation
  agent-attest create --agent "@ReldoTheScribe" --key $PRIVATE_KEY > attestation.json
  
  # Verify from file
  agent-attest verify attestation.json
  
  # Verify with checks
  agent-attest verify attestation.json --expect-agent "@ReldoTheScribe" --max-age 3600
  
  # Verify from JSON string
  agent-attest verify --json '{"version":"1.0",...}'
`);
}

async function main() {
  if (!command || command === 'help' || command === '--help') {
    printUsage();
    process.exit(0);
  }

  if (command === 'create') {
    const agentId = getArg('agent');
    const privateKey = getArg('key') || process.env.PRIVATE_KEY;
    const statement = getArg('statement');
    const nonce = getArg('nonce') ? parseInt(getArg('nonce')) : undefined;

    if (!agentId) {
      console.error('Error: --agent is required');
      process.exit(1);
    }
    if (!privateKey) {
      console.error('Error: --key or PRIVATE_KEY env var is required');
      process.exit(1);
    }

    try {
      const attestation = await createAttestation({
        privateKey,
        agentId,
        statement,
        nonce,
      });

      console.log(JSON.stringify(attestation, null, 2));
    } catch (error) {
      console.error('Error creating attestation:', error.message);
      process.exit(1);
    }
  } else if (command === 'verify') {
    let attestation;
    const jsonArg = getArg('json');
    const fileArg = args[1] && !args[1].startsWith('--') ? args[1] : null;

    if (jsonArg) {
      attestation = fromCompact(jsonArg);
    } else if (fileArg && existsSync(fileArg)) {
      attestation = JSON.parse(readFileSync(fileArg, 'utf-8'));
    } else {
      console.error('Error: Provide a file path or --json argument');
      process.exit(1);
    }

    const expected = {};
    const expectAgent = getArg('expect-agent');
    const expectWallet = getArg('expect-wallet');
    const maxAge = getArg('max-age');

    if (expectAgent) expected.agentId = expectAgent;
    if (expectWallet) expected.wallet = expectWallet;
    if (maxAge) expected.maxAgeSeconds = parseInt(maxAge);

    try {
      const result = Object.keys(expected).length > 0
        ? await verifyWithChecks(attestation, expected)
        : await verifyAttestation(attestation);

      if (result.valid) {
        console.log('✓ Attestation VALID');
        console.log(`  Agent: ${result.agentId}`);
        console.log(`  Wallet: ${result.claimedWallet}`);
        console.log(`  Signer: ${result.signer}`);
        console.log(`  Age: ${result.ageHuman}`);
        console.log(`  Statement: "${result.statement}"`);

        if (result.checks) {
          console.log('\nChecks:');
          for (const [check, passed] of Object.entries(result.checks)) {
            if (passed !== null) {
              console.log(`  ${passed ? '✓' : '✗'} ${check}`);
            }
          }
          console.log(`\nAll checks passed: ${result.allChecksPassed ? 'YES' : 'NO'}`);
        }

        process.exit(result.allChecksPassed === false ? 1 : 0);
      } else {
        console.log('✗ Attestation INVALID');
        console.log(`  Error: ${result.error}`);
        process.exit(1);
      }
    } catch (error) {
      console.error('Error verifying attestation:', error.message);
      process.exit(1);
    }
  } else {
    console.error(`Unknown command: ${command}`);
    printUsage();
    process.exit(1);
  }
}

main();
