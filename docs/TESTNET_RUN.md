# Real runs on BNB Testnet

25 December 2026. Test money and made-up amounts only.

**In run 3 nothing is simulated.** Primus proved the BLS numbers, its machines did the encrypted sums and the decryption, and our contracts ran on the public BNB Testnet. The amounts were made up, and the raise was set for two minutes after the offer so that we did not have to wait a year.

## Gate 1 evidence

### 1. Proofs of the official number

| Month | Number | Recorded on the chain | Raw proof |
|---|---|---|---|
| November 2025 | 324.122 | [0x3e8eae9d…](https://testnet.bscscan.com/tx/0x3e8eae9de7044d060e92d95714b4f992c0c238363e4fc4fad25b4148c09c2201) | [file](../tools/proof/proof-2025-M11.json) |
| November 2026 | 336.040 | [0x372aff21…](https://testnet.bscscan.com/tx/0x372aff21ea310c36657e36c82e2dc873200bce6b04fa39edee663507b1dbad63) | [file](../tools/proof/proof-2026-M11.json) |
| October 2025, never published by BLS | none, recorded as "not published" | [0xf77a2111…](https://testnet.bscscan.com/tx/0xf77a2111f34c332c6935860b5afd94589d71fd20b33b33b5f70ad24595c18bf7) | [file](../tools/proof/proof-2025-M10.json) |

Five forged copies were tried on the live registry with free, read-only calls: another number, time, website, month and row. All were refused.

<details><summary>Raw proof for November 2026</summary>

```json
{
 "recipient": "0x0000000000000000000000000000000000000000",
 "request": {
  "url": "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0",
  "header": "",
  "method": "GET",
  "body": ""
 },
 "reponseResolve": [
  {
   "keyName": "seriesID",
   "parseType": "",
   "parsePath": "$.Results.series[0].seriesID"
  },
  {
   "keyName": "year",
   "parseType": "",
   "parsePath": "$.Results.series[0].data[0].year"
  },
  {
   "keyName": "period",
   "parseType": "",
   "parsePath": "$.Results.series[0].data[0].period"
  },
  {
   "keyName": "value",
   "parseType": "",
   "parsePath": "$.Results.series[0].data[0].value"
  }
 ],
 "data": "{\"period\":\"M11\",\"seriesID\":\"CUUR0000SA0\",\"value\":\"336.040\",\"year\":\"2026\"}",
 "attConditions": "[{\"op\":\"REVEAL_STRING\",\"field\":\"$.Results.series[0].seriesID\",\"reveal_id\":\"seriesID\"},{\"op\":\"REVEAL_STRING\",\"field\":\"$.Results.series[0].data[0].year\",\"reveal_id\":\"year\"},{\"op\":\"REVEAL_STRING\",\"field\":\"$.Results.series[0].data[0].period\",\"reveal_id\":\"period\"},{\"op\":\"REVEAL_STRING\",\"field\":\"$.Results.series[0].data[0].value\",\"reveal_id\":\"value\"}]",
 "timestamp": 1798193114665,
 "additionParams": "{\"algorithmType\":\"proxytls\"}",
 "attestors": [
  {
   "attestorAddr": "0x5ed3176045f68617b0958a61ac1868875c98c14d",
   "url": "https://primuslabs.xyz"
  }
 ],
 "signatures": [
  "0xf7f5ae38c18f116be8992ca48ea47d0fe579f490c2f7bfc7fbece4ef439cd2391608c48838812b05b6ce5f1619ed60594a86b524177491c5681eea8cfed1d3a11b"
 ]
}
```

</details>

### 2. Encrypted result beside the plain sum

| What was read, by whom | Decrypted | Same sum in plain numbers |
|---|---|---|
| Starting amount, by the tenant before signing | 2,000.00 | 2,000.00 |
| New amount, by the tenant, the landlord and the accountant | 2,073.54 | 2,073.54 |
| "Was the rent covered?", when the tenant had only 1,000.00 | no | no |
| What that payment moved | 0.00 | 0.00 |
| "Was the rent covered?", after the tenant got more | yes | yes |
| What that payment moved | 2,073.54 | 2,073.54 |

Plain sum: 2,000.00 x 336.040 / 324.122 = 2,073.54. Refused by Primus's contract (`ACLNotAllowed`): a stranger asking for the new amount, and the accountant asking for the starting amount. [The raise](https://testnet.bscscan.com/tx/0x2249ed5a0730f3b3bd61fa87e1d27176ad334ebcb5861b7e89faa385dce5a5c2).

### 3. Time and cost in run 3

| Step | Time | Cost in test BNB, gas and Primus's fee |
|---|---|---|
| Get a proof from Primus | 7 to 8 s | none |
| Record a proof | about 6 s | 0.000020 |
| Encrypt an amount and get it vouched for | about 9 s | 0.000134 |
| Make the offer | about 6 s | 0.000174 |
| Sign | about 6 s | 0.000006 |
| Raise | about 6 s | 0.000376 |
| Read one amount | 6 to 17 s | 0.000074 |
| Pay, with the encrypted check | about 6 s | at most 0.000479 |
| Share one amount with an accountant | about 6 s | 0.000009 |

The whole run cost 0.0032 test BNB, deployment included. Its output says 0.0051, because it also counts 0.002 sent to the accountant's wallet. Primus answered each request within 4 seconds of it reaching the chain. The person reading pays for each read, so the app must say so.

## What this does not prove

- **The proofs rest on Primus.** Its key signs what its machine saw on the BLS website. If that key were stolen or misused, a false number could be recorded.
- **Our own contract checks Primus's signature.** Primus's own checker on BNB Testnet trusts only an older key: asked with a free call, it refused our real proof ("Invalid signature"), and ours accepted it.
- **Privacy rests on Primus too.** Opening a value takes answers from at least 2 of its key holders, and three answered each time. If enough of them worked together, they could read the amounts.
- The number is right only if BLS published it correctly.
- One example was run, with one amount. The rest, such as the missing-month rules, floors and caps, is covered by local tests only.
- Our source is public and matches the live contracts, but nobody outside this project has audited it.

## How it was checked

- [`check-run.mjs`](../tools/fhe/check-run.mjs) looked up every transaction again on a second public node, using no keys: 11 in run 1, 50 in run 2 and 51 in run 3, all successful. Primus's machines sent 54 of the 112, and none of those came from our wallets.
- The code on the chain matches our own build for all twelve contracts (compared byte by byte, leaving out the values set at deployment).
- The three real proofs are now part of the [contract tests](../contracts/test/PrimusProofVerifier.t.sol).
- Full output: [run 1](../tools/fhe/testnet-run-1.txt), [run 2](../tools/fhe/simulated-proof-run.txt), [run 3](../tools/fhe/real-run.txt).
- The links go to BscScan, which asks visitors to prove they are human. We did not work around that, so **the links have not been opened from here**.
- Gate 1 asks for the decrypted result, while the project rule says never to log or store a plain amount. Only the made-up test amounts are written down here. The app must never do this.

## Run 3: the whole story, nothing simulated

**These are the product's testnet addresses.** The source of all four is published on Sourcify, where each one is marked as a match.

Proofs: **PRIMUS**. The proof checker trusts `0x5Ed3176045F68617B0958a61ac1868875C98C14d`.

Public sum on the chain: starting amount x 336040 / 324122. The amounts are encrypted: `0x648e453a2b3079571ff002f26f6a126bb897d25a0000000008f8b38708040421` is all the public can see.

| Contract | Address |
|---|---|
| verifier | [`0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D`](https://testnet.bscscan.com/address/0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D) |
| registry | [`0xC5f27D10f755610903A5695d913723A5e7f744c0`](https://testnet.bscscan.com/address/0xC5f27D10f755610903A5695d913723A5e7f744c0) |
| clause | [`0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818`](https://testnet.bscscan.com/address/0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818) |
| token | [`0xD67DD30A2067d3D935c599fed2AB179dFaC466B0`](https://testnet.bscscan.com/address/0xD67DD30A2067d3D935c599fed2AB179dFaC466B0) |

| Time | Step | Sent by | Transaction | Gas | Gas cost | Sent with it |
|---|---|---|---|---|---|---|
| 0 s | deploy verifier | landlord | [0x8b486dbb…](https://testnet.bscscan.com/tx/0x8b486dbbd58d2594f42fe20027dabcd2910a7e1969275d9dcddbebacc0886a67) | 382,741 | 0.000038 |  |
| 7 s | deploy registry | landlord | [0x1360bfd0…](https://testnet.bscscan.com/tx/0x1360bfd08b2c1ff34d1db440ca274e751b184afbd3c4dd0c0b9243c526a254c3) | 2,089,943 | 0.000209 |  |
| 16 s | deploy clause | landlord | [0x8be56cb4…](https://testnet.bscscan.com/tx/0x8be56cb4c78a284541e30ea5d96d95d05439f625e7c7806073c43e88382e9e44) | 3,182,810 | 0.000318 |  |
| 26 s | deploy token | landlord | [0x5cf4a908…](https://testnet.bscscan.com/tx/0x5cf4a908146ec9bddd37f497dd2f50ed6f3cd32241bf4541c5a891afee8271dc) | 894,301 | 0.000089 |  |
| 32 s | BLS proof 2025-M11 | landlord | [0x3e8eae9d…](https://testnet.bscscan.com/tx/0x3e8eae9de7044d060e92d95714b4f992c0c238363e4fc4fad25b4148c09c2201) | 204,248 | 0.000020 |  |
| 38 s | BLS proof 2026-M11 | landlord | [0x372aff21…](https://testnet.bscscan.com/tx/0x372aff21ea310c36657e36c82e2dc873200bce6b04fa39edee663507b1dbad63) | 203,897 | 0.000020 |  |
| 47 s | asks Primus: vouch for the encrypted amount | landlord | [0xf2b55379…](https://testnet.bscscan.com/tx/0xf2b553799170d19cbc097156e2b31e6bf6722c86909c7f0911a2ec5b42f6f359) | 1,338,010 | 0.000134 |  |
| 50 s | Primus answers: the encrypted amount | Primus 0x1d05a7… | [0xdbac6143…](https://testnet.bscscan.com/tx/0xdbac61437d0388b68c11a3b6f8264238e53310ee1615ea24be5914a96d886b03) | 322,776 | paid by Primus |  |
| 53 s | landlord offers | landlord | [0x92a189bd…](https://testnet.bscscan.com/tx/0x92a189bdfb91af347846352d234a7eb18aa7e523542d6d5e9d7ec6dd4a527793) | 655,857 | 0.000066 | 0.000108 |
| 60 s | asks Primus: tenant reads the amount before signing | tenant | [0xa68c65f4…](https://testnet.bscscan.com/tx/0xa68c65f4046313550aa0bf27281611fe9bce50062c474be2567bddffd82f296d) | 744,289 | 0.000074 |  |
| 63 s | Primus answers: tenant reads the amount before signing | Primus 0x570B4A… | [0x4048d480…](https://testnet.bscscan.com/tx/0x4048d480f933a15d47038920e51e7d7414bac96efe275b80d01b28df7e14fb87) | 234,686 | paid by Primus |  |
| 63 s | Primus answers: tenant reads the amount before signing | Primus 0x9CCc71… | [0xe6025831…](https://testnet.bscscan.com/tx/0xe6025831dd3c532e3c95966b50fb6b635d10f1396cd47f5577eaf7122c79b4e5) | 238,815 | paid by Primus |  |
| 63 s | Primus answers: tenant reads the amount before signing | Primus 0xC63274… | [0x0d358449…](https://testnet.bscscan.com/tx/0x0d358449f9aed8fdd4bb9fbeebf500599ac9819b3ba2cd5f9af88f9eedab4a0c) | 213,963 | paid by Primus |  |
| 67 s | tenant signs | tenant | [0xfec9eb33…](https://testnet.bscscan.com/tx/0xfec9eb3386d9528604fb9ee072ccc651e9929e11dde3e7abf69154b64604bf42) | 57,062 | 0.000006 |  |
| 173 s | raise | landlord | [0x2249ed5a…](https://testnet.bscscan.com/tx/0x2249ed5a0730f3b3bd61fa87e1d27176ad334ebcb5861b7e89faa385dce5a5c2) | 519,404 | 0.000052 | 0.000324 |
| 187 s | asks Primus: tenant reads the new amount | tenant | [0xe24e019d…](https://testnet.bscscan.com/tx/0xe24e019d47a5035f849254ce338f1c9dbc48d4a2ab0dc4e6e7446939fb8ea40b) | 744,289 | 0.000074 |  |
| 189 s | Primus answers: tenant reads the new amount | Primus 0x9CCc71… | [0xee4dbd75…](https://testnet.bscscan.com/tx/0xee4dbd7595b5ba7ed487398af53a20ea102d1143173e33d5f98a9694a2f63843) | 234,638 | paid by Primus |  |
| 189 s | Primus answers: tenant reads the new amount | Primus 0x570B4A… | [0x936f2dd9…](https://testnet.bscscan.com/tx/0x936f2dd9bec89f988cf5fd32677bfa018e4ea163f648ee9a69e0227648677de0) | 238,887 | paid by Primus |  |
| 189 s | Primus answers: tenant reads the new amount | Primus 0xC63274… | [0xa0a49fcb…](https://testnet.bscscan.com/tx/0xa0a49fcbfaf3a13f9b00dc539295b9f8f55c52827d2f419da07ab999df94a510) | 213,987 | paid by Primus |  |
| 195 s | asks Primus: landlord reads the new amount | landlord | [0x135e23a4…](https://testnet.bscscan.com/tx/0x135e23a4b24690e4533062e0dc8d21fff0afe1581d0acbe6f3c1b087fde07903) | 744,253 | 0.000074 |  |
| 197 s | Primus answers: landlord reads the new amount | Primus 0x570B4A… | [0xf643c5b4…](https://testnet.bscscan.com/tx/0xf643c5b4375e06e90b8d66f2a3ef2488d382a51cf848d340d785c68047e93f9a) | 234,614 | paid by Primus |  |
| 197 s | Primus answers: landlord reads the new amount | Primus 0xC63274… | [0x028f2ee2…](https://testnet.bscscan.com/tx/0x028f2ee2f71003822d95937257a093560e553491b10236196ac0f050f4457468) | 238,863 | paid by Primus |  |
| 198 s | Primus answers: landlord reads the new amount | Primus 0x9CCc71… | [0x3ce8acaa…](https://testnet.bscscan.com/tx/0x3ce8acaa0c33fd0dfd6f1b6295a2ef3b688983b42808f36abf42bec6205c6e4f) | 213,987 | paid by Primus |  |
| 202 s | tenant gets too little test money | tenant | [0xcfbedeab…](https://testnet.bscscan.com/tx/0xcfbedeab38281583e4d2b0282a5b5eb34672a14dc9632a195658ec43792076cb) | 168,502 | 0.000017 | 0.000108 |
| 208 s | tenant lets the agreement move it | tenant | [0x4643e5fe…](https://testnet.bscscan.com/tx/0x4643e5fe61af83b8f4f6de7d16e58897eafe19ba05b3f4bc23a20e539141041d) | 46,161 | 0.000005 |  |
| 214 s | tenant pays without enough money | tenant | [0xaffba3ce…](https://testnet.bscscan.com/tx/0xaffba3ce0586da21cac62c05b0cb78f0c4bcffb365774dd0dc1a96d436925d50) | 758,223 | 0.000076 | 0.000396 |
| 223 s | asks Primus: landlord reads: was the rent covered? | landlord | [0x9f77b664…](https://testnet.bscscan.com/tx/0x9f77b664d898efdb5b1c99e2ed115565037b104977c3997f5b7e9cf10bf5fe6e) | 744,253 | 0.000074 |  |
| 225 s | Primus answers: landlord reads: was the rent covered? | Primus 0x9CCc71… | [0x059e2111…](https://testnet.bscscan.com/tx/0x059e2111981abb2902d35315de0371e5ce504763929b5e64ec5ac0f119ef9474) | 234,650 | paid by Primus |  |
| 225 s | Primus answers: landlord reads: was the rent covered? | Primus 0xC63274… | [0x1dc47917…](https://testnet.bscscan.com/tx/0x1dc479173183ceb19989a72d8b6296208c570add1f265ccbf1c5febcddef8b10) | 238,827 | paid by Primus |  |
| 225 s | Primus answers: landlord reads: was the rent covered? | Primus 0x570B4A… | [0x1bb9ecdc…](https://testnet.bscscan.com/tx/0x1bb9ecdcc09e162d9b9dd57261009c0ae8a9e8a04e69f72711e8691ce885b0ef) | 213,999 | paid by Primus |  |
| 229 s | tenant gets more test money | tenant | [0x08433560…](https://testnet.bscscan.com/tx/0x08433560d5a08907db8c7a6b9ea4bc4bf8b837c54c0f6d8b048987f481a1ab67) | 218,792 | 0.000022 | 0.000108 |
| 235 s | tenant pays again | tenant | [0x95d5f85f…](https://testnet.bscscan.com/tx/0x95d5f85f92a1557634a7588d4807cccb19b19d6ea6a8dc67390a4aa683003cbe) | 830,413 | 0.000083 | 0.000396 |
| 241 s | asks Primus: landlord reads again: was the rent covered? | landlord | [0xa27fb4c5…](https://testnet.bscscan.com/tx/0xa27fb4c543763ad8325c8e46ca791e9b358209f6a3b9cb71fa32c13f4469bbb4) | 744,253 | 0.000074 |  |
| 243 s | Primus answers: landlord reads again: was the rent covered? | Primus 0x570B4A… | [0x1eb26446…](https://testnet.bscscan.com/tx/0x1eb264467ada8e930c76bc90e4c56f704833b2832880a402c842697a6b775758) | 234,662 | paid by Primus |  |
| 243 s | Primus answers: landlord reads again: was the rent covered? | Primus 0x9CCc71… | [0x423844a7…](https://testnet.bscscan.com/tx/0x423844a7a61e140d8eb2a81a8b8e4e21f006365083b3d6a313ef4b9eb0c16706) | 238,863 | paid by Primus |  |
| 244 s | Primus answers: landlord reads again: was the rent covered? | Primus 0xC63274… | [0xd8188ee2…](https://testnet.bscscan.com/tx/0xd8188ee232616773445a00c24e0473a372cf5ab8c936affda7218c56bd7fd001) | 213,939 | paid by Primus |  |
| 248 s | asks Primus: landlord reads what the first try moved | landlord | [0xe5ad31cc…](https://testnet.bscscan.com/tx/0xe5ad31cc3447e40a39a32072a8b3c3cef3f6d4c20cffa8a157aa1b48bf411641) | 744,265 | 0.000074 |  |
| 252 s | Primus answers: landlord reads what the first try moved | Primus 0x9CCc71… | [0xd6ef6c2f…](https://testnet.bscscan.com/tx/0xd6ef6c2f02e230e9c3394a19fddba5b4537a56a3c2eed541fcf47eb9dbba12d9) | 234,674 | paid by Primus |  |
| 252 s | Primus answers: landlord reads what the first try moved | Primus 0x570B4A… | [0xbffbddb5…](https://testnet.bscscan.com/tx/0xbffbddb5cabb19aeccbe9eb592b2ca2ae61da98ed6fd004599ea8bcfb29b8ec6) | 238,887 | paid by Primus |  |
| 252 s | Primus answers: landlord reads what the first try moved | Primus 0xC63274… | [0xb75b666f…](https://testnet.bscscan.com/tx/0xb75b666fa6ebc3a11985ab5eb94649738b1c7c0762aed1038aeae32e3b327704) | 213,975 | paid by Primus |  |
| 259 s | asks Primus: landlord reads what the second try moved | landlord | [0x30462ed4…](https://testnet.bscscan.com/tx/0x30462ed4855c0f91f65623a718f970cb6f1d77bb427f3279542f7cb443619a7a) | 744,265 | 0.000074 |  |
| 261 s | Primus answers: landlord reads what the second try moved | Primus 0x570B4A… | [0x6c6485f2…](https://testnet.bscscan.com/tx/0x6c6485f2ca47ca167e7ce8b79b5529493638fb924446c8f78836780aa25dcd6a) | 234,638 | paid by Primus |  |
| 261 s | Primus answers: landlord reads what the second try moved | Primus 0xC63274… | [0x7f65f0ad…](https://testnet.bscscan.com/tx/0x7f65f0ad9fa1ee56991434a8d3c969b5499f069a3c26db7c45cefa98f96d589f) | 238,827 | paid by Primus |  |
| 261 s | Primus answers: landlord reads what the second try moved | Primus 0x9CCc71… | [0x33fac976…](https://testnet.bscscan.com/tx/0x33fac9761cbbc3799f3c4f56c33815598b6f5a3a934aa572bd86ed592f72b30e) | 213,975 | paid by Primus |  |
| 266 s | accountant gets gas money | landlord | [0x653ce47d…](https://testnet.bscscan.com/tx/0x653ce47deea522f02cbec81741db9cf2a9f19a76d9094203b4cb190e3eb1a424) | 21,000 | 0.000002 | 0.002000 |
| 275 s | tenant shares the new amount with an accountant | tenant | [0x4e205267…](https://testnet.bscscan.com/tx/0x4e2052674a6f7bff47476843f552b72a8f0da53e37f93274afe7c23d0f5ca14d) | 91,525 | 0.000009 |  |
| 285 s | asks Primus: accountant reads the shared amount | accountant | [0xbe02997f…](https://testnet.bscscan.com/tx/0xbe02997f481338799a0be25c5b299624b005e19279041b22900fb03ad96a3ff6) | 744,277 | 0.000074 |  |
| 287 s | Primus answers: accountant reads the shared amount | Primus 0x9CCc71… | [0x290b3b7c…](https://testnet.bscscan.com/tx/0x290b3b7ceb9377d20f83604db615e0b64704239443d74ffdef2df125e720c6f6) | 234,638 | paid by Primus |  |
| 287 s | Primus answers: accountant reads the shared amount | Primus 0x570B4A… | [0x2fe100b3…](https://testnet.bscscan.com/tx/0x2fe100b35176d592e374cb5c524d3988a4da622d5503c3aa83266a1ff7eddab0) | 238,863 | paid by Primus |  |
| 287 s | Primus answers: accountant reads the shared amount | Primus 0xC63274… | [0xecf13b33…](https://testnet.bscscan.com/tx/0xecf13b339f873b8e6b09e36b323cdbc8c52c21e55054d370526997b7cace0025) | 213,975 | paid by Primus |  |
| 293 s | BLS proof 2025-M10 | landlord | [0xf77a2111…](https://testnet.bscscan.com/tx/0xf77a2111f34c332c6935860b5afd94589d71fd20b33b33b5f70ad24595c18bf7) | 199,293 | 0.000020 |  |

Our gas: 17,816,326, or 0.001782 test BNB. Primus's FHE fees: 0.001440 test BNB. Together 0.003222.

## After run 3

The website tests on the same day used agreement No. 1 again. It now has **six payments** instead of two, three of them from test runs that stopped half way, and a second person who may read the new amount. See [UI_REVIEW.md](UI_REVIEW.md). Visitors to the website see a clean one instead, No. 2, made with [`example.mjs`](../tools/fhe/example.mjs). Its transactions are in [EVIDENCE.md](EVIDENCE.md).

## Run 2: an earlier rehearsal on the real chain, with simulated proofs

**Do not show these contracts as the product.** Their proof checker trusts our own wallet.

The last eight rows were added about five minutes later, by resuming the finished run.

Proofs: **SIMULATED: signed by our own landlord wallet, not by Primus**. The proof checker trusts `0x5bdCDE0eC1F8da8ff35634cA617BD3a15f3B1Dff`.

Public sum on the chain: starting amount x 336040 / 324122. The amounts are encrypted: `0xeb37789de5d6ff2c31651b626b6878bebdf0551b0000000008f7281f08040421` is all the public can see.

| Contract | Address |
|---|---|
| verifier | [`0x6861016A788cDb20FD9838c1d5a0BCA0f2e73C1c`](https://testnet.bscscan.com/address/0x6861016A788cDb20FD9838c1d5a0BCA0f2e73C1c) |
| registry | [`0x0510E502A9bA182190Aa4Fdf56e1531D40Bee884`](https://testnet.bscscan.com/address/0x0510E502A9bA182190Aa4Fdf56e1531D40Bee884) |
| clause | [`0xD650ff7922d8B3aE1E18F88AF8b697A17f0704a6`](https://testnet.bscscan.com/address/0xD650ff7922d8B3aE1E18F88AF8b697A17f0704a6) |
| token | [`0xf492333e9132EEd158bc5EE1B87F422E8909AEb4`](https://testnet.bscscan.com/address/0xf492333e9132EEd158bc5EE1B87F422E8909AEb4) |

| Time | Step | Sent by | Transaction | Gas | Gas cost | Sent with it |
|---|---|---|---|---|---|---|
| 0 s | deploy verifier | landlord | [0xc40b65fe…](https://testnet.bscscan.com/tx/0xc40b65fecd3d29566f53596a963749800e34a91b48aec5617e4697906ad27adb) | 382,741 | 0.000038 |  |
| 6 s | deploy registry | landlord | [0x2336e276…](https://testnet.bscscan.com/tx/0x2336e2769d7f3f45a4a12c4a516a31029bfe84b2fab84205f19024b00a8565da) | 2,089,943 | 0.000209 |  |
| 16 s | deploy clause | landlord | [0xf6295035…](https://testnet.bscscan.com/tx/0xf6295035ac79b58d20f6a83006e8176d5ec4274c1cfd0f3b0f4ed39ea5e646b4) | 3,182,810 | 0.000318 |  |
| 24 s | deploy token | landlord | [0x6fa805fd…](https://testnet.bscscan.com/tx/0x6fa805fdd656e49d192ac6834451dc8645512ef7bd7229fb8bdee316bebc73fb) | 894,301 | 0.000089 |  |
| 31 s | SIMULATED proof 2025-M11 | landlord | [0x27981f25…](https://testnet.bscscan.com/tx/0x27981f254963ea1436b983ad4c208bc41fe9e96306c0bd1950a94d9c6092b358) | 204,152 | 0.000020 |  |
| 37 s | SIMULATED proof 2026-M11 | landlord | [0x88cebccc…](https://testnet.bscscan.com/tx/0x88cebccc3c4ddaf697a719c845e3c0b2e72f095a4dc4406f968fd68bef559f53) | 203,789 | 0.000020 |  |
| 45 s | asks Primus: vouch for the encrypted amount | landlord | [0xae9471a1…](https://testnet.bscscan.com/tx/0xae9471a155d2f98b56c390bda9bab0354883d7b7af8bb18df1e2cb2875dc9d6f) | 1,338,400 | 0.000134 |  |
| 47 s | Primus answers: the encrypted amount | Primus 0x1d05a7… | [0xf5bf662a…](https://testnet.bscscan.com/tx/0xf5bf662a65e44cba4b60e7ed3fb26ac4000e301c0fd28bf574b0ab020f234d78) | 322,764 | paid by Primus |  |
| 56 s | landlord offers | landlord | [0x91d0dde5…](https://testnet.bscscan.com/tx/0x91d0dde57812a76ef519976d5a93501a78ba1a5650a20276f4fc8c33d90a11ee) | 655,833 | 0.000066 | 0.000108 |
| 66 s | asks Primus: tenant reads the amount before signing | tenant | [0x36f5f2ed…](https://testnet.bscscan.com/tx/0x36f5f2ed820c58c643c4f00d77b9fa76e2612672e6bb61b8b0dc83c4a01e6602) | 744,289 | 0.000074 |  |
| 68 s | Primus answers: tenant reads the amount before signing | Primus 0x570B4A… | [0x19600006…](https://testnet.bscscan.com/tx/0x19600006fc524707a302b6a3001f35a2820cfd4834515ca5d41aa9eba23f9739) | 234,662 | paid by Primus |  |
| 68 s | Primus answers: tenant reads the amount before signing | Primus 0xC63274… | [0xc4c95825…](https://testnet.bscscan.com/tx/0xc4c9582560ab13d186c9753dbf7c440e0b35f7453e731d614a5fed86398f7381) | 238,839 | paid by Primus |  |
| 68 s | Primus answers: tenant reads the amount before signing | Primus 0x9CCc71… | [0x0bf4592f…](https://testnet.bscscan.com/tx/0x0bf4592f03e08bd9f1ec7459f329739f776ec1024d5b4af872bdd8be2e571bf9) | 213,999 | paid by Primus |  |
| 75 s | tenant signs | tenant | [0xfe35fa91…](https://testnet.bscscan.com/tx/0xfe35fa91c6308dbc0197988fa1015c2bca042216c4451263335232253648b2c6) | 57,074 | 0.000006 |  |
| 175 s | raise | landlord | [0xd983a21e…](https://testnet.bscscan.com/tx/0xd983a21ebd56b560e372df684aafe18f2394a45f4023443600119e6fe189e885) | 519,404 | 0.000052 | 0.000324 |
| 188 s | asks Primus: tenant reads the new amount | tenant | [0x1113834c…](https://testnet.bscscan.com/tx/0x1113834ce14e2ac65e5515489035d82d7fb0e5b213e330640bbf615c8351cc22) | 744,289 | 0.000074 |  |
| 189 s | Primus answers: tenant reads the new amount | Primus 0x570B4A… | [0xf8b5e299…](https://testnet.bscscan.com/tx/0xf8b5e299e3457714da27641455b3462f3a3c95971bacd90468d94aef28fade5a) | 234,650 | paid by Primus |  |
| 189 s | Primus answers: tenant reads the new amount | Primus 0xC63274… | [0xaea1abf7…](https://testnet.bscscan.com/tx/0xaea1abf7fe8030f6d44b74511ac1783d037a8a99221aeefccee6ca07407136f1) | 238,887 | paid by Primus |  |
| 190 s | Primus answers: tenant reads the new amount | Primus 0x9CCc71… | [0x25525f45…](https://testnet.bscscan.com/tx/0x25525f4524ef188ea5da4e8146fd9f6a3416248cb9925cf8fbddbe12722efaf9) | 214,011 | paid by Primus |  |
| 194 s | asks Primus: landlord reads the new amount | landlord | [0x048bb217…](https://testnet.bscscan.com/tx/0x048bb217e3f2ce9dec79673c754e151c09b915ee36956ae4252b313ce57bfb1b) | 744,265 | 0.000074 |  |
| 196 s | Primus answers: landlord reads the new amount | Primus 0x570B4A… | [0x4592e16d…](https://testnet.bscscan.com/tx/0x4592e16d6bf7e1e96cb9690f9989d9679d3a4aacbf5683a952ddfc4233eb6507) | 234,614 | paid by Primus |  |
| 196 s | Primus answers: landlord reads the new amount | Primus 0x9CCc71… | [0x364ea90d…](https://testnet.bscscan.com/tx/0x364ea90d40a44e8f097cadb4d057ff391147fc495142b251ce7574fec791d7be) | 238,863 | paid by Primus |  |
| 197 s | Primus answers: landlord reads the new amount | Primus 0xC63274… | [0x7de9b82c…](https://testnet.bscscan.com/tx/0x7de9b82ca6aa020e0825475e97c0018524b9af1e38ea0213c27dec241933d867) | 213,975 | paid by Primus |  |
| 200 s | tenant gets too little test money | tenant | [0x702ba7e0…](https://testnet.bscscan.com/tx/0x702ba7e09872b6ee448d51110583a6802d7b66b4db0fa4fdd656f2d95e95b719) | 185,602 | 0.000019 | 0.000108 |
| 206 s | tenant lets the agreement move it | tenant | [0xda6ffab2…](https://testnet.bscscan.com/tx/0xda6ffab2dab86c77b7ce045e74b8630d71b2a44ecc7d3daa9eabe140693f683c) | 46,161 | 0.000005 |  |
| 211 s | tenant pays without enough money | tenant | [0x1bec8ebd…](https://testnet.bscscan.com/tx/0x1bec8ebdd9c442fdb358541ff7791b15a4a9b582b5fef0ce9c107cf583e93219) | 758,223 | 0.000076 | 0.000396 |
| 221 s | asks Primus: landlord reads: was the rent covered? | landlord | [0xfb00b1d1…](https://testnet.bscscan.com/tx/0xfb00b1d1dd50ba9e9a4795fc404c96e7eafc1d3d06e457b99a8e7c9aec154245) | 744,253 | 0.000074 |  |
| 224 s | Primus answers: landlord reads: was the rent covered? | Primus 0x9CCc71… | [0xbeee5e80…](https://testnet.bscscan.com/tx/0xbeee5e804829ca7307a39ed204f7a14a5b0ee657d0f7e8115026338df26ed920) | 234,662 | paid by Primus |  |
| 224 s | Primus answers: landlord reads: was the rent covered? | Primus 0x570B4A… | [0x7df0e69a…](https://testnet.bscscan.com/tx/0x7df0e69a15ce6a971fbde10b27045e6ad2eda89ea6342edd392ce49d72a77909) | 238,863 | paid by Primus |  |
| 224 s | Primus answers: landlord reads: was the rent covered? | Primus 0xC63274… | [0xba554125…](https://testnet.bscscan.com/tx/0xba55412534fe5fa52f1b8ef83fb1538ef9f6234202bdc134c25b20d8ea0a9ff8) | 213,963 | paid by Primus |  |
| 227 s | tenant gets more test money | tenant | [0xc09cab3f…](https://testnet.bscscan.com/tx/0xc09cab3fd4599bfc3dd05caa0da37c56fc14e80e3b5ea26201351540000de916) | 218,792 | 0.000022 | 0.000108 |
| 237 s | tenant pays again | tenant | [0xb8735f49…](https://testnet.bscscan.com/tx/0xb8735f4911c9912f6d322e9c633e46b149b5e239c5cf3c891ed52bf8a7bcb3ba) | 830,413 | 0.000083 | 0.000396 |
| 245 s | asks Primus: landlord reads again: was the rent covered? | landlord | [0xe1fa88c2…](https://testnet.bscscan.com/tx/0xe1fa88c2d363583d789f6308f1cf817b5bd72e8ffee5c7e5f36430ac42850a2b) | 744,253 | 0.000074 |  |
| 247 s | Primus answers: landlord reads again: was the rent covered? | Primus 0x570B4A… | [0xe44356e0…](https://testnet.bscscan.com/tx/0xe44356e07d8680eaa0f2a4c93145652e6dba37003add3ea4fe85986445017c79) | 234,650 | paid by Primus |  |
| 247 s | Primus answers: landlord reads again: was the rent covered? | Primus 0x9CCc71… | [0x3bd7beb1…](https://testnet.bscscan.com/tx/0x3bd7beb12265b32623f04c1853ca238d0d03751fe149ac88581bd2b15d960428) | 238,863 | paid by Primus |  |
| 247 s | Primus answers: landlord reads again: was the rent covered? | Primus 0xC63274… | [0x41e207cb…](https://testnet.bscscan.com/tx/0x41e207cb1f05b8fd698e6cbaf01af6b6066005aa06fbd1498ae845dc36de0afc) | 213,963 | paid by Primus |  |
| 251 s | accountant gets gas money | landlord | [0x452c621c…](https://testnet.bscscan.com/tx/0x452c621c85ae6eb70e919b2959bab4ae0e8dc595af14fea79cfb81800efd58fb) | 21,000 | 0.000002 | 0.002000 |
| 260 s | tenant shares the new amount with an accountant | tenant | [0x0b4fc2bd…](https://testnet.bscscan.com/tx/0x0b4fc2bdd07bcfd3e39bb9c1cdd3ffbb75696b627883ae2f0e7749dc700f1dee) | 91,525 | 0.000009 |  |
| 266 s | asks Primus: accountant reads the shared amount | accountant | [0x8df02021…](https://testnet.bscscan.com/tx/0x8df020211ee56b9869b23c0cf783114feeb53846fd2fc1afbaca8f6a6a802608) | 744,265 | 0.000074 |  |
| 268 s | Primus answers: accountant reads the shared amount | Primus 0xC63274… | [0xdf919a95…](https://testnet.bscscan.com/tx/0xdf919a9525b1754ed64c00140f2f7842afee127dcec3cde1f698f629147c9c48) | 234,650 | paid by Primus |  |
| 268 s | Primus answers: accountant reads the shared amount | Primus 0x9CCc71… | [0xa3b5784e…](https://testnet.bscscan.com/tx/0xa3b5784ece9c277793b5e5e08ce0135edfdc37a870d81299d8c056eff9c2ea06) | 238,851 | paid by Primus |  |
| 268 s | Primus answers: accountant reads the shared amount | Primus 0x570B4A… | [0x339e97ac…](https://testnet.bscscan.com/tx/0x339e97ac1e61b1940077364548bf0fb58c8c60b7899962a4b07a0f108ef206f4) | 213,975 | paid by Primus |  |
| 591 s | asks Primus: landlord reads what the first try moved | landlord | [0x4b7205e0…](https://testnet.bscscan.com/tx/0x4b7205e03f1cb50c2cb5408ec552439e36b797e0a61fbb7e56f7801acc481e49) | 744,265 | 0.000074 |  |
| 593 s | Primus answers: landlord reads what the first try moved | Primus 0x9CCc71… | [0x61bf8cbe…](https://testnet.bscscan.com/tx/0x61bf8cbe71b0006a25ef4310b6bf442ec7d6164d5611c3a296bcef40f80da1c5) | 234,650 | paid by Primus |  |
| 593 s | Primus answers: landlord reads what the first try moved | Primus 0xC63274… | [0xe457e5bd…](https://testnet.bscscan.com/tx/0xe457e5bdf750bbfdea481a9d121d14803ba807260da8634e3594ae524c332243) | 238,875 | paid by Primus |  |
| 593 s | Primus answers: landlord reads what the first try moved | Primus 0x570B4A… | [0x22404365…](https://testnet.bscscan.com/tx/0x22404365fe2f7d437ade69b1530b448709a9c0816ae27a2efeb7fa6ac07ffd56) | 213,963 | paid by Primus |  |
| 598 s | asks Primus: landlord reads what the second try moved | landlord | [0x49eb48d8…](https://testnet.bscscan.com/tx/0x49eb48d8f3b9386d6bba1ca203336004dfda6995223b40903a939b1b14721f94) | 744,265 | 0.000074 |  |
| 600 s | Primus answers: landlord reads what the second try moved | Primus 0x570B4A… | [0xfd610c30…](https://testnet.bscscan.com/tx/0xfd610c30a07325da30d1eeec066ff5988b92fb77842c6dabd98fbf32faaf5784) | 234,686 | paid by Primus |  |
| 600 s | Primus answers: landlord reads what the second try moved | Primus 0x9CCc71… | [0x35f474e8…](https://testnet.bscscan.com/tx/0x35f474e862bd53b18db8fccb62f01ad20e4e60b356e2678847c83a644b2d05e6) | 238,899 | paid by Primus |  |
| 600 s | Primus answers: landlord reads what the second try moved | Primus 0xC63274… | [0x18202deb…](https://testnet.bscscan.com/tx/0x18202deb7822c549da8bd8c545921d9248bde1b383263915efbeac0c4f142eb8) | 213,975 | paid by Primus |  |

Our gas: 17,634,307, or 0.001763 test BNB. Primus's FHE fees: 0.001440 test BNB. Together 0.003203.

## Run 1: encryption and decryption only

These contracts trust Primus's real key.

Proofs: **none in this run**. The proof checker trusts `0x5Ed3176045F68617B0958a61ac1868875C98C14d`.

| Contract | Address |
|---|---|
| verifier | [`0x5Fa92073bF5F53D8c06a9D09720D79408e8eDe79`](https://testnet.bscscan.com/address/0x5Fa92073bF5F53D8c06a9D09720D79408e8eDe79) |
| registry | [`0xAA714b5044C056efc6Eabf4ad1D3C262CFCEAFfC`](https://testnet.bscscan.com/address/0xAA714b5044C056efc6Eabf4ad1D3C262CFCEAFfC) |
| clause | [`0xc919fBa2E75A46653cfaE86DFc98158DB6fc322b`](https://testnet.bscscan.com/address/0xc919fBa2E75A46653cfaE86DFc98158DB6fc322b) |
| token | [`0x2f132A5bc682604c87e74b104934B145282B4EC8`](https://testnet.bscscan.com/address/0x2f132A5bc682604c87e74b104934B145282B4EC8) |

| Time | Step | Sent by | Transaction | Gas | Gas cost | Sent with it |
|---|---|---|---|---|---|---|
| 0 s | deploy verifier | landlord | [0x3bd56be1…](https://testnet.bscscan.com/tx/0x3bd56be1aaac31fd8ce97be10d0d4f0adeea38c2c537a508ebeb3924db40cdc2) | 382,741 | 0.000038 |  |
| 6 s | deploy registry | landlord | [0x39299a15…](https://testnet.bscscan.com/tx/0x39299a15b609755f078b5971875f15284dad41cd56922d0fb2f53c81dabfd403) | 2,089,943 | 0.000209 |  |
| 12 s | deploy clause | landlord | [0xe55aea66…](https://testnet.bscscan.com/tx/0xe55aea6624e38e90be8905c78d4215028cdc93ce13952fb3fd2cb8d0021b1e5f) | 3,182,810 | 0.000318 |  |
| 22 s | deploy token | landlord | [0x14afe773…](https://testnet.bscscan.com/tx/0x14afe773fdfec244a6d70aae66ea7dab7e5aeeae708982abf275133bfb204290) | 894,301 | 0.000089 |  |
| 36 s | asks Primus: vouch for the encrypted amount | landlord | [0xe6e6dbce…](https://testnet.bscscan.com/tx/0xe6e6dbce2451e2334844f0c9504bdfce017530ce2767a29c24e7818aff963e4b) | 1,337,770 | 0.000134 |  |
| 39 s | Primus answers: the encrypted amount | Primus 0x1d05a7… | [0xbec4a4f3…](https://testnet.bscscan.com/tx/0xbec4a4f35e5f942131330b760f3d500ad3017362ec0eed23b9826221422c7073) | 322,776 | paid by Primus |  |
| 42 s | landlord offers | landlord | [0x7c96bffb…](https://testnet.bscscan.com/tx/0x7c96bffbbb68fde7151f18cd659c623412f6ea3e91e47f981bdcd989169dfa90) | 655,857 | 0.000066 | 0.000108 |
| 49 s | asks Primus: tenant reads the amount before signing | tenant | [0x3e18fbe7…](https://testnet.bscscan.com/tx/0x3e18fbe76c53c1892954dde4987c66387f77c34d06da7dec14cd31f1e7f85f70) | 744,289 | 0.000074 |  |
| 51 s | Primus answers: tenant reads the amount before signing | Primus 0x570B4A… | [0xb51269ab…](https://testnet.bscscan.com/tx/0xb51269ab36cfb0ebbf38066e663ea8c6ccae6d86c24ce41150bc18293b391302) | 234,686 | paid by Primus |  |
| 51 s | Primus answers: tenant reads the amount before signing | Primus 0x9CCc71… | [0x398b1c02…](https://testnet.bscscan.com/tx/0x398b1c0200001fe42515aad8ab47b42ba1bf84538767fdf310fdc7b7e19fd7d6) | 238,887 | paid by Primus |  |
| 51 s | Primus answers: tenant reads the amount before signing | Primus 0xC63274… | [0x7994de5c…](https://testnet.bscscan.com/tx/0x7994de5c283a7176819f3b28cebd90548129af5195dd7861ae91438a072eb0d5) | 213,951 | paid by Primus |  |

Our gas: 9,287,711, or 0.000929 test BNB. Primus's FHE fees: 0.000108 test BNB. Together 0.001037.
