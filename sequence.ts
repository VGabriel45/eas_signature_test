
import { EAS, NO_EXPIRATION, Offchain, SchemaEncoder } from '@ethereum-attestation-service/eas-sdk';
import { Session } from '@0xsequence/auth';
import { findSupportedNetwork } from '@0xsequence/network';
import type { NetworkConfig } from '@0xsequence/network';
import { ethers } from 'ethers';

const PRIVATE_KEY = '0x...';

async function createAndVerifyEASAttestationWithSequence() {
  const chainHandle = 'arbitrum-sepolia'; 
  const chainConfig: NetworkConfig | undefined = findSupportedNetwork(chainHandle);

  if (!chainConfig) {
    throw new Error(`Chain config not found for chain handle: ${ chainHandle } `);
  }

  const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl, chainConfig.chainId);

  const walletEOA = new ethers.Wallet(
    PRIVATE_KEY, 
    provider
  );

  console.log(`EOA Signer Address: ${ walletEOA.address } `);

  const smartAccount = await Session.singleSigner({
    signer: walletEOA,
    projectAccessKey: process.env.SEQUENCE_PROJECT_ACCESS_KEY as string,
  });

  // This 'signer' is an ethers.js compatible signer for your SMART CONTRACT wallet.
  const signer = smartAccount.account.getSigner(chainConfig.chainId);
  const attesterAddress = await signer.getAddress();

  console.log(`Sequence Smart Wallet Address(the Attester): ${ attesterAddress } `);

    const easContractAddress = '0x2521021fc8BF070473E1e1801D3c7B4aB701E1dE';
  const eas = new EAS(easContractAddress);

  eas.connect(provider);

  const offchain = await eas.getOffchain();

  const schemaEncoder = new SchemaEncoder('uint256 eventId, uint8 voteIndex');
  const encodedData = schemaEncoder.encodeData([
    { name: 'eventId', value: 1, type: 'uint256' },
    { name: 'voteIndex', value: 1, type: 'uint8' },
  ]);

  const attestationPayload = {
    recipient: '0xFD50b031E778fAb33DfD2Fc3Ca66a1EeF0652165',
    expirationTime: NO_EXPIRATION,
    time: BigInt(Math.floor(Date.now() / 1000)),
    revocable: true,
    schema: '0xb16fa048b0d597f5a821747eba64efa4762ee5143e9a80600d0005386edfc995',
    refUID: '0x0000000000000000000000000000000000000000000000000000000000000000',
    data: encodedData,
  };

  console.log('\nSigning the off-chain attestation with the Sequence smart wallet...');
  const offchainAttestation = await offchain.signOffchainAttestation(attestationPayload, signer);

  console.log('Successfully created Off-chain Attestation.');
  console.log('Signature:', offchainAttestation.signature);
  console.log('Notice the signature is much longer than a standard 65-byte signature. This is expected for smart contract wallets!');

  console.log('\nVerifying the signature using the EAS SDK...');
  const isValid = offchain.verifyOffchainAttestationSignature(
    attesterAddress,
    offchainAttestation
  );

  console.log(`\nIs the signature valid ? -> ${ isValid } `);

  if (!isValid) {
    console.error('Verification failed! This might indicate an issue with the RPC or contract state.');
  } else {
    console.log('✅ Success! The EIP-1271 signature from the Sequence wallet was verified correctly.');
  }
}

createAndVerifyEASAttestationWithSequence().catch(console.error);