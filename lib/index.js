/**
 * agent-attest - Cryptographic wallet attestations for AI agents
 * 
 * Create EIP-712 signed attestations proving wallet ownership.
 * Useful for agent-to-agent trust and identity verification.
 */

import { 
  createWalletClient, 
  http, 
  verifyTypedData,
  recoverTypedDataAddress 
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { mainnet, base, arbitrum } from 'viem/chains';

// EIP-712 domain and types for Agent Attestations
const DOMAIN = {
  name: 'Agent Attestation',
  version: '1',
  chainId: 1, // Ethereum mainnet for domain consistency
};

const ATTESTATION_TYPES = {
  AgentAttestation: [
    { name: 'agentId', type: 'string' },
    { name: 'wallet', type: 'address' },
    { name: 'statement', type: 'string' },
    { name: 'timestamp', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
  ],
};

/**
 * Create a signed attestation
 * @param {Object} options
 * @param {string} options.privateKey - Wallet private key (0x prefixed)
 * @param {string} options.agentId - Agent identifier (e.g., "@ReldoTheScribe" or "reldo.eth")
 * @param {string} [options.statement] - Custom attestation statement
 * @param {number} [options.nonce] - Optional nonce for uniqueness
 * @returns {Promise<Object>} Signed attestation object
 */
export async function createAttestation({ privateKey, agentId, statement, nonce }) {
  const account = privateKeyToAccount(privateKey);
  const wallet = account.address;
  const timestamp = BigInt(Math.floor(Date.now() / 1000));
  const attestNonce = BigInt(nonce ?? Math.floor(Math.random() * 1000000));
  
  const message = {
    agentId,
    wallet,
    statement: statement || `I, ${agentId}, attest that I control this wallet.`,
    timestamp,
    nonce: attestNonce,
  };

  const signature = await account.signTypedData({
    domain: DOMAIN,
    types: ATTESTATION_TYPES,
    primaryType: 'AgentAttestation',
    message,
  });

  return {
    version: '1.0',
    domain: DOMAIN,
    message: {
      agentId: message.agentId,
      wallet: message.wallet,
      statement: message.statement,
      timestamp: Number(message.timestamp),
      nonce: Number(message.nonce),
    },
    signature,
    signedAt: new Date().toISOString(),
  };
}

/**
 * Verify an attestation signature
 * @param {Object} attestation - Attestation object from createAttestation
 * @returns {Promise<Object>} Verification result
 */
export async function verifyAttestation(attestation) {
  try {
    const { domain, message, signature } = attestation;
    
    // Reconstruct message with BigInt types for verification
    const typedMessage = {
      agentId: message.agentId,
      wallet: message.wallet,
      statement: message.statement,
      timestamp: BigInt(message.timestamp),
      nonce: BigInt(message.nonce),
    };

    const recoveredAddress = await recoverTypedDataAddress({
      domain,
      types: ATTESTATION_TYPES,
      primaryType: 'AgentAttestation',
      message: typedMessage,
      signature,
    });

    const isValid = recoveredAddress.toLowerCase() === message.wallet.toLowerCase();
    const age = Math.floor(Date.now() / 1000) - message.timestamp;
    
    return {
      valid: isValid,
      signer: recoveredAddress,
      claimedWallet: message.wallet,
      agentId: message.agentId,
      statement: message.statement,
      ageSeconds: age,
      ageHuman: formatAge(age),
    };
  } catch (error) {
    return {
      valid: false,
      error: error.message,
    };
  }
}

/**
 * Verify attestation matches expected values
 * @param {Object} attestation - Attestation to verify
 * @param {Object} expected - Expected values
 * @param {string} [expected.agentId] - Expected agent ID
 * @param {string} [expected.wallet] - Expected wallet address
 * @param {number} [expected.maxAgeSeconds] - Maximum acceptable age
 * @returns {Promise<Object>} Verification result with checks
 */
export async function verifyWithChecks(attestation, expected = {}) {
  const result = await verifyAttestation(attestation);
  
  if (!result.valid) {
    return result;
  }

  const checks = {
    signatureValid: true,
    agentIdMatch: expected.agentId ? result.agentId === expected.agentId : null,
    walletMatch: expected.wallet ? result.claimedWallet.toLowerCase() === expected.wallet.toLowerCase() : null,
    notExpired: expected.maxAgeSeconds ? result.ageSeconds <= expected.maxAgeSeconds : null,
  };

  const allPassed = Object.values(checks)
    .filter(v => v !== null)
    .every(v => v === true);

  return {
    ...result,
    checks,
    allChecksPassed: allPassed,
  };
}

/**
 * Format attestation as compact JSON (for sharing)
 */
export function toCompact(attestation) {
  return JSON.stringify(attestation);
}

/**
 * Parse compact JSON back to attestation
 */
export function fromCompact(json) {
  return typeof json === 'string' ? JSON.parse(json) : json;
}

/**
 * Format age in human-readable format
 */
function formatAge(seconds) {
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export { DOMAIN, ATTESTATION_TYPES };
