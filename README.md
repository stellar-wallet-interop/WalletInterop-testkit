# WalletInterop-testkit

CLI-first Stellar Wallet Interoperability Testkit for testing wallet provider behaviour, identifying interoperability differences, and producing reproducible verification reports.

> **Status:** Initial vertical slice (`sep53 verify`) implemented.
> - **Implemented:** Offline SEP-53 signed-message verification (`wallet-interop sep53 verify`).
> - **Not yet implemented:** SEP-43 provider interface validation (draft standard) and SEP-60 browser discovery (draft standard).
> - **Verification scope:** Current tests validate behaviour against the three published SEP-53 test vectors, not real-wallet integration.

## Requirements

- Node.js `>=22.12.0` (pinned by `@stellar/stellar-sdk@17.4.0`; Node 24 LTS and Node 26 LTS supported)
- npm

## Installation & Development

```bash
npm ci
npm run build
npm test
```

You can also invoke the built CLI directly:

```bash
node dist/cli.js --help
```

## Usage: `wallet-interop sep53 verify`

Verify a SEP-53 signed message offline using a Stellar Ed25519 public address (`G...`):

```bash
# Inline UTF-8 message with Base64 signature
node dist/cli.js sep53 verify \
  --address GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L \
  --message "Hello, World!" \
  --signature "fO5dbYhXUhBMhe6kId/cuVq/AfEnHRHEvsP8vXh03M1uLpi5e46yO2Q8rEBzu3feXQewcQE5GArp88u6ePK6BA==" \
  --signature-encoding base64

# Binary or text file (read as raw bytes) with hex signature and JSON output
node dist/cli.js sep53 verify \
  --address GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L \
  --message-file ./fixtures/sep53/binary-message.bin \
  --signature "540d7eee179f370bf634a49c1fa9fe4a58e3d7990b0207be336c04edfcc539ff8bd0c31bb2c0359b07c9651cb2ae104e4504657b5d17d43c69c7e50e23811b0d" \
  --signature-encoding hex \
  --json
```

### Options

- `--address <G...>`: Stellar Ed25519 public address (required).
- `--message <text>`: Inline UTF-8 message text.
- `--message-file <path>`: Path to message file, read as raw bytes without text conversion.
- `--signature <value>`: Encoded 64-byte Ed25519 signature (required).
- `--signature-encoding <hex|base64>`: Explicit signature encoding; never guessed (required).
- `--json`: Emit deterministic JSON output on `stdout` for CI consumption.
- `-h, --help`: Show help text.
- `-v, --version`: Show CLI version.

Exactly one of `--message` or `--message-file` must be provided. Message contents and signature bytes are omitted from routine output. The CLI never requests, reads, stores, or logs secret keys, seed phrases, or wallet passwords, and makes no network requests.

### Exit Codes

| Exit Code | Meaning |
|---|---|
| `0` | Signature is valid |
| `1` | Input is well-formed, but signature verification failed |
| `2` | Malformed input, invalid CLI arguments, unsupported encoding, invalid address, or unreadable file |

## Documentation

- [Architecture](docs/architecture.md)
- [Pinned Specifications](docs/specifications.md)
