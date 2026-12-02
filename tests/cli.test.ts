import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  EXIT_INVALID_SIGNATURE,
  EXIT_MALFORMED_INPUT,
  EXIT_VALID,
} from '../src/cli.js';

interface Sep53Vector {
  id: string;
  address: string;
  messageType: 'utf8' | 'base64';
  message?: string;
  messageFile?: string;
  signatures: {
    base64: string;
    hex: string;
  };
}

const cliPath = resolve(process.cwd(), 'dist/cli.js');
const fixture = JSON.parse(
  readFileSync(resolve(process.cwd(), 'fixtures/sep53/vectors.json'), 'utf8'),
) as { vectors: Sep53Vector[] };

function execCli(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [cliPath, ...args], {
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

test('CLI exits 0 and emits deterministic JSON for all published vectors', () => {
  for (const vector of fixture.vectors) {
    const messageArgs =
      vector.messageType === 'utf8'
        ? ['--message', vector.message!]
        : ['--message-file', resolve(process.cwd(), vector.messageFile!)];

    for (const encoding of ['base64', 'hex'] as const) {
      const signature = vector.signatures[encoding];
      const res = execCli([
        'sep53',
        'verify',
        '--address',
        vector.address,
        ...messageArgs,
        '--signature',
        signature,
        '--signature-encoding',
        encoding,
        '--json',
      ]);

      assert.equal(res.status, EXIT_VALID);
      assert.equal(res.stderr, '');
      const parsed = JSON.parse(res.stdout) as Record<string, unknown>;
      assert.deepEqual(parsed, {
        command: 'sep53 verify',
        status: 'valid',
        valid: true,
        address: vector.address,
        signatureEncoding: encoding,
      });

      // Message contents and signature bytes must not appear in routine output
      assert.ok(!res.stdout.includes(signature));
      if (vector.message) {
        assert.ok(!res.stdout.includes(vector.message));
      }
    }
  }
});

test('CLI human-readable output works for valid and invalid signatures', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;

  const validRes = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--message',
    ascii.message!,
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64',
  ]);
  assert.equal(validRes.status, EXIT_VALID);
  assert.match(validRes.stdout, /^VALID SEP-53 signature/);
  assert.ok(!validRes.stdout.includes(ascii.message!));
  assert.ok(!validRes.stdout.includes(ascii.signatures.base64));

  const invalidRes = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--message',
    'Tampered message',
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64',
  ]);
  assert.equal(invalidRes.status, EXIT_INVALID_SIGNATURE);
  assert.match(invalidRes.stdout, /^INVALID SEP-53 signature/);
});

test('CLI exits 1 with valid: false JSON for well-formed but invalid signature', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;
  const res = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--message',
    'Different message',
    '--signature',
    ascii.signatures.hex,
    '--signature-encoding',
    'hex',
    '--json',
  ]);

  assert.equal(res.status, EXIT_INVALID_SIGNATURE);
  assert.equal(res.stderr, '');
  assert.deepEqual(JSON.parse(res.stdout), {
    command: 'sep53 verify',
    status: 'invalid',
    valid: false,
    address: ascii.address,
    signatureEncoding: 'hex',
  });
});

test('CLI exits 2 for missing or conflicting message sources', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;

  const missing = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64',
    '--json',
  ]);
  assert.equal(missing.status, EXIT_MALFORMED_INPUT);
  assert.equal(JSON.parse(missing.stdout).error.code, 'MISSING_MESSAGE_SOURCE');

  const conflicting = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--message',
    ascii.message!,
    '--message-file',
    resolve(process.cwd(), 'fixtures/sep53/binary-message.bin'),
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64',
    '--json',
  ]);
  assert.equal(conflicting.status, EXIT_MALFORMED_INPUT);
  assert.equal(JSON.parse(conflicting.stdout).error.code, 'CONFLICTING_MESSAGE_SOURCE');
});

test('CLI exits 2 for malformed inputs and unreadable message files', () => {
  const ascii = fixture.vectors.find((v) => v.id === 'ascii')!;

  const badEncoding = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--message',
    ascii.message!,
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64url',
    '--json',
  ]);
  assert.equal(badEncoding.status, EXIT_MALFORMED_INPUT);
  assert.equal(JSON.parse(badEncoding.stdout).error.code, 'UNSUPPORTED_SIGNATURE_ENCODING');

  const badAddress = execCli([
    'sep53',
    'verify',
    '--address',
    'INVALID_ADDRESS',
    '--message',
    ascii.message!,
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64',
    '--json',
  ]);
  assert.equal(badAddress.status, EXIT_MALFORMED_INPUT);
  assert.equal(JSON.parse(badAddress.stdout).error.code, 'INVALID_ADDRESS');

  const missingFile = execCli([
    'sep53',
    'verify',
    '--address',
    ascii.address,
    '--message-file',
    './does-not-exist.bin',
    '--signature',
    ascii.signatures.base64,
    '--signature-encoding',
    'base64',
    '--json',
  ]);
  assert.equal(missingFile.status, EXIT_MALFORMED_INPUT);
  assert.equal(JSON.parse(missingFile.stdout).error.code, 'MESSAGE_FILE_READ_ERROR');
});

test('CLI supports --help and --version', () => {
  const helpRes = execCli(['--help']);
  assert.equal(helpRes.status, EXIT_VALID);
  assert.match(helpRes.stdout, /wallet-interop sep53 verify/);

  const versionRes = execCli(['--version']);
  assert.equal(versionRes.status, EXIT_VALID);
  assert.equal(versionRes.stdout.trim(), '0.1.0');
});
