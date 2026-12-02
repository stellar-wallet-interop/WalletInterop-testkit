import { Keypair, StrKey } from '@stellar/stellar-sdk';

export type SignatureEncoding = 'hex' | 'base64';

export type Sep53ErrorCode =
  | 'INVALID_ADDRESS'
  | 'UNSUPPORTED_SIGNATURE_ENCODING'
  | 'MALFORMED_SIGNATURE'
  | 'INVALID_SIGNATURE_LENGTH';

export class Sep53InputError extends Error {
  readonly code: Sep53ErrorCode;

  constructor(code: Sep53ErrorCode, message: string) {
    super(message);
    this.name = 'Sep53InputError';
    this.code = code;
  }
}

export interface VerifySep53MessageInput {
  address: string;
  message: string | Uint8Array;
  signature: string;
  signatureEncoding: string;
}

export interface VerifySep53MessageResult {
  valid: boolean;
  address: string;
  signatureEncoding: SignatureEncoding;
}

const ED25519_SIGNATURE_BYTES = 64;
const HEX_RE = /^[0-9a-fA-F]+$/;
const CANONICAL_BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/**
 * Strictly decode a hex or canonical Base64 signature into 64 raw bytes.
 */
export function decodeSignature(signature: string, encoding: string): Uint8Array {
  if (encoding !== 'hex' && encoding !== 'base64') {
    throw new Sep53InputError(
      'UNSUPPORTED_SIGNATURE_ENCODING',
      `Unsupported signature encoding "${encoding}". Expected "hex" or "base64".`,
    );
  }

  if (signature.length === 0) {
    throw new Sep53InputError('MALFORMED_SIGNATURE', 'Signature must not be empty.');
  }

  let decoded: Buffer;

  if (encoding === 'hex') {
    if (signature.length % 2 !== 0 || !HEX_RE.test(signature)) {
      throw new Sep53InputError(
        'MALFORMED_SIGNATURE',
        'Signature is not valid hexadecimal.',
      );
    }
    decoded = Buffer.from(signature, 'hex');
  } else {
    if (signature.length % 4 !== 0 || !CANONICAL_BASE64_RE.test(signature)) {
      throw new Sep53InputError(
        'MALFORMED_SIGNATURE',
        'Signature is not valid canonical Base64.',
      );
    }
    decoded = Buffer.from(signature, 'base64');
    if (decoded.toString('base64') !== signature) {
      throw new Sep53InputError(
        'MALFORMED_SIGNATURE',
        'Signature is not canonical Base64.',
      );
    }
  }

  if (decoded.length !== ED25519_SIGNATURE_BYTES) {
    throw new Sep53InputError(
      'INVALID_SIGNATURE_LENGTH',
      `Decoded signature must be ${ED25519_SIGNATURE_BYTES} bytes, got ${decoded.length}.`,
    );
  }

  return decoded;
}

/**
 * Verify a SEP-53 signed message using @stellar/stellar-sdk Keypair.verifyMessage().
 */
export function verifySep53Message(
  input: VerifySep53MessageInput,
): VerifySep53MessageResult {
  if (!StrKey.isValidEd25519PublicKey(input.address)) {
    throw new Sep53InputError(
      'INVALID_ADDRESS',
      'Invalid Stellar Ed25519 public address.',
    );
  }

  const signatureBytes = decodeSignature(input.signature, input.signatureEncoding);
  const encoding = input.signatureEncoding as SignatureEncoding;
  const keypair = Keypair.fromPublicKey(input.address);
  const valid = keypair.verifyMessage(input.message, signatureBytes);

  return {
    valid,
    address: input.address,
    signatureEncoding: encoding,
  };
}
