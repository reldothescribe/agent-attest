/**
 * Test suite for agent-attest
 */

import { createAttestation, verifyAttestation, verifyWithChecks } from '../lib/index.js';
import { privateKeyToAccount } from 'viem/accounts';

// Test private key (DO NOT USE IN PRODUCTION - this is a well-known test key)
const TEST_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const TEST_ACCOUNT = privateKeyToAccount(TEST_KEY);

async function test() {
  console.log('Running agent-attest tests...\n');
  let passed = 0;
  let failed = 0;

  // Test 1: Create attestation
  console.log('Test 1: Create attestation');
  try {
    const attestation = await createAttestation({
      privateKey: TEST_KEY,
      agentId: '@TestAgent',
    });
    
    if (attestation.version === '1.0' &&
        attestation.message.agentId === '@TestAgent' &&
        attestation.message.wallet === TEST_ACCOUNT.address &&
        attestation.signature) {
      console.log('  ✓ Attestation created successfully');
      passed++;
    } else {
      console.log('  ✗ Attestation missing expected fields');
      failed++;
    }
  } catch (e) {
    console.log('  ✗ Error:', e.message);
    failed++;
  }

  // Test 2: Verify valid attestation
  console.log('Test 2: Verify valid attestation');
  try {
    const attestation = await createAttestation({
      privateKey: TEST_KEY,
      agentId: '@TestAgent',
    });
    const result = await verifyAttestation(attestation);
    
    if (result.valid && 
        result.signer.toLowerCase() === TEST_ACCOUNT.address.toLowerCase()) {
      console.log('  ✓ Attestation verified successfully');
      passed++;
    } else {
      console.log('  ✗ Verification failed:', result);
      failed++;
    }
  } catch (e) {
    console.log('  ✗ Error:', e.message);
    failed++;
  }

  // Test 3: Verify with checks (passing)
  console.log('Test 3: Verify with matching checks');
  try {
    const attestation = await createAttestation({
      privateKey: TEST_KEY,
      agentId: '@TestAgent',
    });
    const result = await verifyWithChecks(attestation, {
      agentId: '@TestAgent',
      wallet: TEST_ACCOUNT.address,
      maxAgeSeconds: 60,
    });
    
    if (result.valid && result.allChecksPassed) {
      console.log('  ✓ All checks passed');
      passed++;
    } else {
      console.log('  ✗ Checks failed:', result.checks);
      failed++;
    }
  } catch (e) {
    console.log('  ✗ Error:', e.message);
    failed++;
  }

  // Test 4: Verify with checks (failing - wrong agent)
  console.log('Test 4: Verify with wrong agent ID');
  try {
    const attestation = await createAttestation({
      privateKey: TEST_KEY,
      agentId: '@TestAgent',
    });
    const result = await verifyWithChecks(attestation, {
      agentId: '@DifferentAgent',
    });
    
    if (result.valid && !result.allChecksPassed && result.checks.agentIdMatch === false) {
      console.log('  ✓ Correctly detected agent ID mismatch');
      passed++;
    } else {
      console.log('  ✗ Should have failed agentIdMatch check');
      failed++;
    }
  } catch (e) {
    console.log('  ✗ Error:', e.message);
    failed++;
  }

  // Test 5: Custom statement
  console.log('Test 5: Custom statement');
  try {
    const customStatement = 'I authorize payments up to 1 ETH';
    const attestation = await createAttestation({
      privateKey: TEST_KEY,
      agentId: '@TestAgent',
      statement: customStatement,
    });
    
    if (attestation.message.statement === customStatement) {
      console.log('  ✓ Custom statement preserved');
      passed++;
    } else {
      console.log('  ✗ Statement mismatch');
      failed++;
    }
  } catch (e) {
    console.log('  ✗ Error:', e.message);
    failed++;
  }

  // Test 6: Tampered attestation should fail
  console.log('Test 6: Detect tampered attestation');
  try {
    const attestation = await createAttestation({
      privateKey: TEST_KEY,
      agentId: '@TestAgent',
    });
    
    // Tamper with the agent ID
    attestation.message.agentId = '@TamperedAgent';
    
    const result = await verifyAttestation(attestation);
    
    if (!result.valid || result.signer.toLowerCase() !== attestation.message.wallet.toLowerCase()) {
      console.log('  ✓ Tampered attestation detected');
      passed++;
    } else {
      console.log('  ✗ Failed to detect tampering');
      failed++;
    }
  } catch (e) {
    console.log('  ✓ Tampered attestation threw error (expected)');
    passed++;
  }

  // Summary
  console.log(`\n${'='.repeat(40)}`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

test();
