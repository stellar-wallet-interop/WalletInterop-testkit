# Architecture

## Overview

`wallet-interop-testkit` is structured as a single TypeScript/Node CLI package with a strict separation between CLI I/O handling and protocol verification logic.

```text
src/
├── cli.ts                    # Argument parsing, file I/O, exit codes, human/JSON formatting
└── sep53/
    └── verify-message.ts     # Strict input/encoding validation + SDK SEP-53 verification
```

## CLI Boundary (`src/cli.ts`)

The CLI layer is responsible for:

- Parsing flags strictly using `node:util` `parseArgs`.
- Enforcing mutually exclusive message sources (`--message` as UTF-8 string vs `--message-file` read as raw `Uint8Array`/`Buffer` bytes without text conversion).
- Mapping verification outcomes and input errors to stable exit codes:
  - `0`: Valid signature.
  - `1`: Well-formed input with invalid signature.
  - `2`: Malformed input, usage error, or file read error.
- Emitting concise human-readable text or deterministic JSON (`--json`) without echoing message contents or signature bytes.

## SEP-53 Verification Boundary (`src/sep53/verify-message.ts`)

The verification module:

- Validates that `--address` is a valid Stellar Ed25519 public key (`G...`) via `StrKey.isValidEd25519PublicKey()`.
- Requires an explicit `--signature-encoding` (`hex` or `base64`) and decodes strictly (rejecting non-hex characters, odd-length hex, non-canonical Base64, or decoded lengths other than 64 bytes).
- Delegates SEP-53 payload prefixing, SHA-256 hashing, and Ed25519 signature verification directly to `@stellar/stellar-sdk` (`Keypair.fromPublicKey(address).verifyMessage(message, signatureBytes)`).

## Separation from SEP-43 and SEP-60

SEP-53 signature verification is intentionally isolated from SEP-43 provider-interface conformance and SEP-60 browser discovery:

- **SEP-53** verifies cryptographic validity of a signed message against a public key and original payload bytes.
- **SEP-43** (planned) validates wallet provider method signatures, return shapes, and error codes. A valid SEP-53 signature does not prove a provider conforms to SEP-43.
- **SEP-60** (planned) validates browser event-based provider discovery (`sep0060:announceProvider` / `sep0060:requestProvider`) in a real browser context.

## Security and Offline Guarantees

- **No secret material:** Never requests, reads, stores, or logs secret keys, seeds, recovery phrases, or wallet passwords.
- **Offline only:** Performs no network/RPC calls and signs or submits no transactions.
