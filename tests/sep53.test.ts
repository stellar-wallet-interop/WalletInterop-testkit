import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  decodeSignature,
  Sep53InputError,
  verifySep53Message,
} from '../src/sep53/verify-message.js';

interface Sep53Vector {
  id: string;
  description: string;
  address: string;
  messageType: 'utf8' | 'base64';
  message?: string;
  messageBase64?: string;
  messageFile?: string;
  signatures: {
    base64: string;
    hex: string;
  };
}

interface VectorsFixture {
  vectors: Sep53Vector[];
}

const fixturePath = resolve(process.cwd(), 'fixtures/sep53/vectors.json');
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as VectorsFixture;

function loadVectorMessage(vector: Sep53Vector): string | Uint8Array {
  if (vector.messageType === 'utf8') {
    assert.ok(vector.message !== undefined, `Expected utf8 message for vector ${vector.id}`);
    return vector.message;
  }
  assert.ok(vector.messageFile !== undefined, `Expected messageFile for vector ${vector.id}`);
  return readFileSync(resolve(process.cwd(), vector.messageFile));
}

function flipFirstHexByte(hex: string): string {
  const firstByte = Number.parseInt(hex.slice(0, 2), 16);
  const flipped = (firstByte ^ 0x01).toString(16).padStart(2, '0');
  return `${flipped}${hex.slice(2)}`;
}

test('verifies all published SEP-53 vectors in base64 and hex', () => {
  assert.equal(fixture.vectors.length, 3);

  for (const vector of fixture.vectors) {
    const message = loadVectorMessage(vector);

    const base64Result = verifySep53Message({
      address: vector.address,
      message,
      signature: vector.signatures.base64,
      signatureEncoding: 'base64',
    });
    assert.deepEqual(base64Result, {
      valid: true,
      address: vector.address,
      signatureEncoding: 'base64',
    });

    const hexResult = verifySep53Message({
      address: vector.address,
      message,
      signature: vector.signatures.hex,
      signatureEncoding: 'hex',
    });
    assert.deepEqual(hexResult, {
      valid: true,
      address: vector.address,
      signatureEncoding: 'hex',
    });
  }
});

test('binary fixture matches published base64 bytes', () => {
  const binaryVector = fixture.vectors.find((v) => v.id === 'binary');
  assert.ok(binaryVector);
  assert.ok(binaryVector.messageBase64);
  assert.ok(binaryVector.messageFile);

  const fileBytes = readFileSync(resolve(process.cwd(), binaryVector.messageFile));
  const expectedBytes = Buffer.from(binaryVector.messageBase64, 'base64');
  assert.equal(Buffer.compare(fileBytes, expectedBytes), 0);
});

test('returns valid: false when message is altered', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const result = verifySep53Message({
    address: ascii.address,
    message: 'Hello, World?',
    signature: ascii.signatures.base64,
    signatureEncoding: 'base64',
  });
  assert.equal(result.valid, false);

  const binary = fixture.vectors.find((v) => v.id === 'binary')!;
  const binaryBytes = Uint8Array.from(loadVectorMessage(binary) as Uint8Array);
  binaryBytes[0] = (binaryBytes[0] ?? 0) ^ 0xff;
  const binaryResult = verifySep53Message({
    address: binary.address,
    message: binaryBytes,
    signature: binary.signatures.hex,
    signatureEncoding: 'hex',
  });
  assert.equal(binaryResult.valid, false);
});

test('returns valid: false when well-formed signature is altered', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const alteredHex = flipFirstHexByte(ascii.signatures.hex);
  const alteredBase64 = Buffer.from(alteredHex, 'hex').toString('base64');

  const hexResult = verifySep53Message({
    address: ascii.address,
    message: ascii.message!,
    signature: alteredHex,
    signatureEncoding: 'hex',
  });
  assert.equal(hexResult.valid, false);

  const base64Result = verifySep53Message({
    address: ascii.address,
    message: ascii.message!,
    signature: alteredBase64,
    signatureEncoding: 'base64',
  });
  assert.equal(base64Result.valid, false);
});

test('rejects invalid signature lengths', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const shortHex = ascii.signatures.hex.slice(0, 126); // 63 bytes
  const longHex = `${ascii.signatures.hex}00`; // 65 bytes
  const shortBase64 = Buffer.alloc(63, 1).toString('base64');
  const longBase64 = Buffer.alloc(65, 1).toString('base64');

  for (const [sig, enc] of [
    [shortHex, 'hex'],
    [longHex, 'hex'],
    [shortBase64, 'base64'],
    [longBase64, 'base64'],
  ] as const) {
    assert.throws(
      () =>
        verifySep53Message({
          address: ascii.address,
          message: ascii.message!,
          signature: sig,
          signatureEncoding: enc,
        }),
      (err: unknown) => err instanceof Sep53InputError && err.code === 'INVALID_SIGNATURE_LENGTH',
    );
  }
});

test('rejects malformed hex signatures', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const malformedHexInputs = [
    '',
    'abc',
    `0x${ascii.signatures.hex}`,
    `${ascii.signatures.hex.slice(0, -2)}zz`,
    ` ${ascii.signatures.hex}`,
  ];

  for (const sig of malformedHexInputs) {
    assert.throws(
      () => decodeSignature(sig, 'hex'),
      (err: unknown) => err instanceof Sep53InputError && err.code === 'MALFORMED_SIGNATURE',
    );
  }
});

test('rejects malformed and non-canonical base64 signatures', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const unpadded = ascii.signatures.base64.replace(/=+$/, '');
  // Flip an unused trailing bit in the last base64 character before '=='
  const lastDataIdx = ascii.signatures.base64.length - 3;
  const nonCanonicalChar = ascii.signatures.base64[lastDataIdx] === 'A' ? 'B' : 'A';
  const nonCanonical =
    ascii.signatures.base64.slice(0, lastDataIdx) +
    nonCanonicalChar +
    ascii.signatures.base64.slice(lastDataIdx + 1);
  const urlSafe = ascii.signatures.base64.replace(/\+/g, '-').replace(/\//g, '_');

  const malformedBase64Inputs = [
    '',
    'not-base64!',
    unpadded,
    nonCanonical,
    urlSafe,
    `${ascii.signatures.base64}\n`,
    '====',
  ];

  for (const sig of malformedBase64Inputs) {
    assert.throws(
      () => decodeSignature(sig, 'base64'),
      (err: unknown) => err instanceof Sep53InputError && err.code === 'MALFORMED_SIGNATURE',
    );
  }
});

test('rejects invalid Stellar public addresses', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const invalidAddresses = [
    '',
    'not-an-address',
    // Bad checksum (last char changed)
    `${ascii.address.slice(0, -1)}A`,
    // Muxed address (M...) is not a G... Ed25519 public key
    'MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAJLK',
  ];

  for (const address of invalidAddresses) {
    assert.throws(
      () =>
        verifySep53Message({
          address,
          message: ascii.message!,
          signature: ascii.signatures.base64,
          signatureEncoding: 'base64',
        }),
      (err: unknown) => err instanceof Sep53InputError && err.code === 'INVALID_ADDRESS',
    );
  }
});

test('rejects unsupported signature encodings', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;

  for (const encoding of ['base64url', 'utf8', '']) {
    assert.throws(
      () =>
        verifySep53Message({
          address: ascii.address,
          message: ascii.message!,
          signature: ascii.signatures.base64,
          signatureEncoding: encoding,
        }),
      (err: unknown) =>
        err instanceof Sep53InputError && err.code === 'UNSUPPORTED_SIGNATURE_ENCODING',
    );
  }
});
