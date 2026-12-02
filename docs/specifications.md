# Pinned Specifications & Dependencies

## Stellar Ecosystem Proposals (SEPs)

All standards below are pinned to immutable commits in [`stellar/stellar-protocol`](https://github.com/stellar/stellar-protocol) rather than moving `master` references.

| Standard | Title | Status & Version | Pinned Source Commit | Implementation Status | Official Reference |
|---|---|---|---|---|---|
| **SEP-43** | Standard Web Wallet API Interface | Draft, `1.2.1` | `d4d17e6c73a0717a3da30f79f0539000e935f216` | Not yet implemented (draft-standard checks planned) | [sep-0043.md](https://github.com/stellar/stellar-protocol/blob/d4d17e6c73a0717a3da30f79f0539000e935f216/ecosystem/sep-0043.md) |
| **SEP-53** | Sign and Verify Messages | Final, `1.0.0` | `b1933843d71eea2a5b537b5a1af6592c4bdc6afe` | Implemented (offline CLI verification) | [sep-0053.md](https://github.com/stellar/stellar-protocol/blob/b1933843d71eea2a5b537b5a1af6592c4bdc6afe/ecosystem/sep-0053.md) |
| **SEP-60** | Wallet Provider Discovery | Draft, `0.1.0` | `93a1b54ce347072842a58a078872f347608bb021` | Not yet implemented (draft-standard checks planned) | [sep-0060.md](https://github.com/stellar/stellar-protocol/blob/93a1b54ce347072842a58a078872f347608bb021/ecosystem/sep-0060.md) |

## Runtime & SDK Baseline

- **`@stellar/stellar-sdk`**: pinned to exact version `17.4.0` in `package.json` and `package-lock.json`.
- **Node.js engine**: `>=22.12.0` (required by `@stellar/stellar-sdk@17.4.0`).
