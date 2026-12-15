# The Recalled Result

Two reviewers need to know which assessment mark they can use after a correction. The old copy still has a genuine signature. Its status has changed.

## How to run

Run `node check-receipts.mjs` with Node 24 from the repository root. No installation, wallet or environment variables are needed. The script reads Stellar Testnet, checks the issuer, operation, ledger order and digest for each change, then compares the current record with the signed copies.

[Original 72](https://horizon-testnet.stellar.org/transactions/a42a168feeca5e6d8410426cc45872ce1d2d9d152ae8f7ce70cc6568f91cd990/operations) · [Recall](https://horizon-testnet.stellar.org/transactions/6371f72dc78051cef3b6090bc65ee0222edae68753b77c46c006b023cb2d9ac1/operations) · [Correction 84](https://horizon-testnet.stellar.org/transactions/5aa76658b5392da3f62fdbbc04886fce2af315854d0e0bcfa18ef80d7d6147d5/operations)

These transactions used a disposable Testnet account with a nonexportable in-memory signing key. Only synthetic digests and a recall marker went on chain. This is a demonstration of one publisher, not a production registrar. The publisher controls the sequence. Stellar does not enforce a university correction policy. Testnet resets can remove history.

For a new disposable run, copy the sources into a separate directory without qa/receipts.json, create the qa directory and run `node publish-demo.mjs --disposable-testnet`. This uses Friendbot and sends three Testnet operations. The private key is never exported. Existing receipts are protected.

## Offline walkthrough

1. Open index.html in a recent browser with Web Crypto. The page works offline without installation.
2. Click **Recall revision 1**. Both copies still pass the signature check. Neither is current.
3. Click **Publish 84**. Click **Try competing mark 86**. The first correction stands.
4. Choose **Revision 2** for reviewer A. Compare the marks and open **Inspect proof** to see the two digests.
5. Choose **Revision 2** for reviewer B. Both reviewers now agree.
6. Under **Inspect proof**, click **Change mark**, **Restore copy**, then **Damage signature**. Watch which checks fail. Click **Restart demo** to reset.

## What the page checks

The three synthetic results were signed offline with a temporary P256 key. Only the public key and signatures are included. Each record uses compact UTF8 JSON in the order assessment, issuer, revision, mark. The page recomputes SHA 256 and verifies the ECDSA signature over the bytes. A copy is current only when both checks pass and its digest matches the office record.

The office starts at revision 1. Recall clears the current digest. Each replacement expects an empty record. Once one draft fills it, the other fails. This models a single correction in memory. Both reviewers share one page. Reloading resets it. There is no user authentication, shared server, protected history or independent trust in the bundled key. Editing the application can change its trust rules. No personal records are used.

## Stellar Testnet offline exercise

Keep `testnet.js` beside index.html. The optional panel uses a synthetic public address and starts at sequence 42 with the value `recalled`. It runs separately from the two reviewers. No network access, signing or submission occurs.

1. Expand **Stellar Testnet** below the office history. Choose **Publish 84** and click **Build unsigned XDR**.
2. In a second tab with the same storage, choose **Publish 86** and build before applying either change. Both envelopes request sequence 43 on the first run.
3. Click **Apply to local simulation** in one tab, then the other. The second tab reports a conflict. A Web Lock serializes the read, version check and localStorage update.
4. To repeat, choose **Recall**, build and apply it. The sequence keeps increasing. **Restart demo** only resets the original reviewers.

Sharing requires a common origin, storage partition and Web Locks. Local file URLs can isolate tabs or restrict storage. Use the Node race test below for a reproducible offline check. Browser storage can be edited or cleared and provides no cross-device coordination.

## Writer and signing boundary

The Node entry point is `stellar.mjs`. This example uses only local data.

```js
import {snapshot, buildUnsignedTestnet} from './stellar.mjs'
const issuer = 'GAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB7JZX'
const expected = snapshot(issuer, '42', 'recalled')
const current = expected // unchanged fixture for this example
const digest = '4792c3d9c4fbe155aa79c7c5b5b810b032ce21dbbd7cf7faabd7ecf7a3e7b2ec'
const draft = await buildUnsignedTestnet(current, expected, digest)
```

Keep the original expected snapshot and compare it with an independently refreshed current snapshot. Both must agree on Testnet, issuer, decimal sequence and office value. The builder checks the G address checksum, signed 64-bit sequence range and recall/publish transition. It assumes an existing entry. It emits one [Manage Data operation](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations) for `rr.ecology204` with 32 digest bytes or UTF-8 `recalled`, a fee field of 100 stroops, a five-minute upper time bound and zero signatures.

[Default sequence rules](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions) require the next issuer sequence. Two drafts from the same version cannot both consume it. An unrelated issuer transaction can also invalidate a draft. Manage Data has no atomic value comparison. The value check runs locally and relies on all writers using the issuer as transaction source. A different authorized transaction source could change the entry without advancing the issuer sequence. Discard stale drafts and review again.

The [unsigned XDR](https://github.com/stellar/stellar-xdr/blob/master/Stellar-transaction.x) carries no network identifier. The signing hash binds the draft to the fixed [Testnet passphrase](https://developers.stellar.org/docs/networks). Any external signer must independently enforce Testnet, decode and check all fields, confirm the trusted issuer, fresh state and intended result, and recompute the signing hash. The offline page does not sign or submit. A local hash supplies no network evidence.

The optional Node functions `readTestnetSnapshot(account, request)` and `compareTestnet(account, digest, request)` default to a Horizon Testnet account GET. Tests inject responses. The page never calls them. Horizon returns Base64 account data and cannot establish trust in the demo signing key or guarantee freshness. The Horizon network identity and ledger were read live. The live run is documented above.

## Checks completed

Earlier UI checks covered the original reviewer flow before the Testnet panel. From this folder on macOS, run `swift qa/check.swift` to repeat the isolated WKWebView checks. Both 1280 and 375 pixel widths passed recall, competing edits, different reviewer copies, agreement, mark and signature changes, restoration, reset and page width checks. Each width used a different winning mark. Screenshots are in qa.

Run `node qa/stellar.test.mjs` with Node 24 to repeat the independent digest and signature checks on all three records and seven simulated Horizon cases. All passed offline.

Run `node qa/writer.test.mjs` with Node 24 for offline XDR field decoding, signing hashes, version conflicts, the two simulated tabs and both reviewer outcomes in a simulated DOM. These checks do not exercise a browser or Stellar network.

Codex created the interface, fixtures, verification code, tests and documentation.

## Inspect the network

Run `node verify-office.mjs` with Node 24. It checks the Testnet passphrase and reports the latest closed ledger. A captured response is in qa/network.json. To compare an existing office record, append its public G address. Append recall, 84 or 86 after the address to prepare an unsigned change. Two consecutive reads must agree before a draft is built. This tool never accepts a secret or broadcasts a transaction.
