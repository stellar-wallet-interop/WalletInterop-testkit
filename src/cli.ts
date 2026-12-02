#!/usr/bin/env node

import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Sep53InputError, verifySep53Message } from './sep53/verify-message.js';

export const EXIT_VALID = 0;
export const EXIT_INVALID_SIGNATURE = 1;
export const EXIT_MALFORMED_INPUT = 2;

const CLI_VERSION = '0.1.0';

const HELP_TEXT = `wallet-interop v${CLI_VERSION}
CLI-first Stellar Wallet Interoperability Testkit

Usage:
  wallet-interop sep53 verify --address <G...> (--message <text> | --message-file <path>) --signature <value> --signature-encoding <hex|base64> [--json]
  wallet-interop --help
  wallet-interop --version

Commands:
  sep53 verify    Verify a SEP-53 signed message offline using a Stellar public address

Options for "sep53 verify":
  --address <G...>              Stellar Ed25519 public address (required)
  --message <text>              Inline UTF-8 message text
  --message-file <path>         Path to message file (read as raw bytes)
  --signature <value>           Encoded 64-byte Ed25519 signature (required)
  --signature-encoding <enc>    Signature encoding: "hex" or "base64" (required)
  --json                        Emit deterministic JSON output
  -h, --help                    Show this help message
  -v, --version                 Show CLI version

Exit codes:
  0  Signature is valid
  1  Signature is well-formed but invalid
  2  Malformed input, invalid arguments, or unreadable file
`;

interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const defaultIo: CliIo = {
  stdout: (text: string) => process.stdout.write(`${text}\n`),
  stderr: (text: string) => process.stderr.write(`${text}\n`),
};

function emitError(
  io: CliIo,
  json: boolean,
  code: string,
  message: string,
): number {
  if (json) {
    io.stdout(
      JSON.stringify({
        command: 'sep53 verify',
        status: 'error',
        error: { code, message },
      }),
    );
  } else {
    io.stderr(`Error [${code}]: ${message}`);
  }
  return EXIT_MALFORMED_INPUT;
}

function handleSep53Verify(args: string[], io: CliIo): number {
  const wantsJson = args.includes('--json');

  let parsed;
  try {
    parsed = parseArgs({
      args,
      options: {
        address: { type: 'string' },
        message: { type: 'string' },
        'message-file': { type: 'string' },
        signature: { type: 'string' },
        'signature-encoding': { type: 'string' },
        json: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
      allowPositionals: false,
      strict: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid command-line arguments.';
    return emitError(io, wantsJson, 'INVALID_ARGUMENTS', msg);
  }

  const { values } = parsed;
  const json = Boolean(values.json);

  if (values.help) {
    io.stdout(HELP_TEXT.trimEnd());
    return EXIT_VALID;
  }

  if (values.address === undefined || values.address.length === 0) {
    return emitError(io, json, 'MISSING_ADDRESS', 'Missing required option --address.');
  }

  const hasInlineMessage = values.message !== undefined;
  const hasMessageFile = values['message-file'] !== undefined;

  if (!hasInlineMessage && !hasMessageFile) {
    return emitError(
      io,
      json,
      'MISSING_MESSAGE_SOURCE',
      'Provide exactly one of --message or --message-file.',
    );
  }

  if (hasInlineMessage && hasMessageFile) {
    return emitError(
      io,
      json,
      'CONFLICTING_MESSAGE_SOURCE',
      'Options --message and --message-file are mutually exclusive.',
    );
  }

  if (values.signature === undefined) {
    return emitError(io, json, 'MISSING_SIGNATURE', 'Missing required option --signature.');
  }

  if (values['signature-encoding'] === undefined) {
    return emitError(
      io,
      json,
      'MISSING_SIGNATURE_ENCODING',
      'Missing required option --signature-encoding ("hex" or "base64").',
    );
  }

  let messageInput: string | Uint8Array;
  if (hasMessageFile) {
    const filePath = values['message-file'] as string;
    if (filePath.length === 0) {
      return emitError(io, json, 'INVALID_MESSAGE_FILE', 'Option --message-file must not be empty.');
    }
    try {
      messageInput = readFileSync(filePath);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unable to read message file.';
      return emitError(io, json, 'MESSAGE_FILE_READ_ERROR', `Failed to read message file: ${reason}`);
    }
  } else {
    messageInput = values.message as string;
  }

  try {
    const result = verifySep53Message({
      address: values.address,
      message: messageInput,
      signature: values.signature,
      signatureEncoding: values['signature-encoding'],
    });

    if (json) {
      io.stdout(
        JSON.stringify({
          command: 'sep53 verify',
          status: result.valid ? 'valid' : 'invalid',
          valid: result.valid,
          address: result.address,
          signatureEncoding: result.signatureEncoding,
        }),
      );
    } else if (result.valid) {
      io.stdout(`VALID SEP-53 signature for ${result.address} (${result.signatureEncoding}).`);
    } else {
      io.stdout(`INVALID SEP-53 signature for ${result.address} (${result.signatureEncoding}).`);
    }

    return result.valid ? EXIT_VALID : EXIT_INVALID_SIGNATURE;
  } catch (err) {
    if (err instanceof Sep53InputError) {
      return emitError(io, json, err.code, err.message);
    }
    const msg = err instanceof Error ? err.message : 'Unexpected verification error.';
    return emitError(io, json, 'INTERNAL_ERROR', msg);
  }
}

export function runCli(argv: string[], io: CliIo = defaultIo): number {
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
    io.stdout(HELP_TEXT.trimEnd());
    return EXIT_VALID;
  }

  if (argv[0] === '--version' || argv[0] === '-v') {
    io.stdout(CLI_VERSION);
    return EXIT_VALID;
  }

  if (argv[0] === 'sep53' && argv[1] === 'verify') {
    return handleSep53Verify(argv.slice(2), io);
  }

  const wantsJson = argv.includes('--json');
  return emitError(
    io,
    wantsJson,
    'UNKNOWN_COMMAND',
    'Unknown command. Run "wallet-interop --help" for usage.',
  );
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;

if (isDirectExecution) {
  const exitCode = runCli(process.argv.slice(2));
  process.exitCode = exitCode;
}
