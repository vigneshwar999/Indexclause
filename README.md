![IndexClause: the raise is provable, the amount is private](docs/images/1-cover.png)

# IndexClause

Rent and salary agreements that follow official inflation. **Anyone can check the raise. Only the two parties can read the amount, unless they share it.** Built on Primus zkTLS and Primus FHE, running on BNB Testnet.

<!-- LIVE -->

## The problem

Many rents and salaries rise with inflation. On a public blockchain that forces a bad choice: write the amount openly and everyone can read it, or hide it and nobody can check that the raise was right.

## A 30-second example

A landlord and a tenant agree on 2,000.00 a month. It follows US consumer prices, never lower, at most 5% higher.

1. The landlord encrypts 2,000.00 and offers the agreement. The tenant opens it and signs.
2. A year later, Primus proves the official index: 324.122 then, 336.040 now.
3. The contract raises the amount **while it is still encrypted**.
4. Both open the result: 2,073.54. Everyone else sees +3.68% and the proof, but no amount.

**What the tenant sees**, after opening the amounts with their wallet:

![The tenant's copy, with the amounts](docs/images/2-your-copy.png)

**What everyone else sees**, on the same page:

![The public copy, with the amounts blacked out](docs/images/3-public-copy.png)

## How it works

![Four steps: prove the number, record it, calculate the raise, open it](docs/images/4-how-it-works.png)

If a proof can never be had, both parties can agree on a number together. It is always shown as "not proven".

A diagram and the reasons behind each choice are in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Check a raise yourself

The Check page needs no wallet. Your browser reads the chain and checks Primus's signature itself.

![The Check page, with every check passed](docs/images/5-check.png)

Change one number in a proof and [three checks fail](docs/review/check-forged-1440.png). Every transaction is listed in [EVIDENCE.md](docs/EVIDENCE.md).

It works on a phone too:

![Home, the public copy and the checks on a phone](docs/images/6-phone.png)

## What is where

| Folder | What is in it |
|---|---|
| [`web`](web) | The website |
| [`contracts`](contracts) | The contracts and their tests |
| [`tools/proof`](tools/proof) | Gets a Primus proof of a BLS number, and records it |
| [`tools/fhe`](tools/fhe) | Runs a whole agreement on BNB Testnet |
| [`docs`](docs) | [Evidence](docs/EVIDENCE.md), [architecture](docs/ARCHITECTURE.md), [contracts](docs/CONTRACTS.md), [website review](docs/UI_REVIEW.md), [similar projects](docs/PRIOR_ART.md), [feedback for Primus](docs/PRIMUS_FEEDBACK.md) |
| [`spikes`](spikes) | First experiments and search results, kept as a record |

## Contracts on BNB Testnet

| Contract | Address | Source |
|---|---|---|
| IndexClause, the agreements | [`0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818`](https://testnet.bscscan.com/address/0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818) | [published](https://repo.sourcify.dev/97/0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818) |
| IndexRegistry, the proven numbers | [`0xC5f27D10f755610903A5695d913723A5e7f744c0`](https://testnet.bscscan.com/address/0xC5f27D10f755610903A5695d913723A5e7f744c0) | [published](https://repo.sourcify.dev/97/0xC5f27D10f755610903A5695d913723A5e7f744c0) |
| PrimusProofVerifier, the proof checker | [`0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D`](https://testnet.bscscan.com/address/0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D) | [published](https://repo.sourcify.dev/97/0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D) |
| TestDollar, worthless test money | [`0xD67DD30A2067d3D935c599fed2AB179dFaC466B0`](https://testnet.bscscan.com/address/0xD67DD30A2067d3D935c599fed2AB179dFaC466B0) | [published](https://repo.sourcify.dev/97/0xD67DD30A2067d3D935c599fed2AB179dFaC466B0) |

They have no owner and cannot be changed.

## Run it

You need Node 20 or newer. In `web`:

```sh
npm ci
npm run dev
```

Then open http://localhost:3300. For the contract tests, in `contracts`:

```sh
npm ci --ignore-scripts
npm test
```

To run a new agreement on BNB Testnet you need a Primus App ID and a little test BNB. The steps are in [`tools`](tools).

A [monthly job](.github/workflows/monthly-proof.yml) can prove and record each new official number. It needs three repository secrets, named in the file, and opens an issue if it fails.

## Tests

| What | Result |
|---|---|
| Contract tests, including random actions and real Primus proofs | 82 pass |
| Faults put into the contracts on purpose | 24 of 24 caught |
| Website logic tests | 14 pass |
| Browser tests of every state we could reach, on phone and desktop sizes | 40 pass |

## What it does not prove

- **That the index is fair for you.** It shows what BLS published, nothing more.
- **That Primus can never fail.** One Primus key signs the proofs, and Primus's machines keep the amounts private.
- **That everything is hidden.** Addresses, dates and percentages are public. If one amount leaks, the others can be worked out.
- **That anyone pays real money.** Payments use test dollars with no value.
- **That it is audited or legally binding.** It is neither. Some places limit rent increases by law.

You cannot make a new agreement on the website yet, and it has only been tested in Chrome, with a stand-in for a wallet.

## Similar projects

The closest are [Tessera](https://github.com/A4-Stellar/Tessera), which raises a public rent by a CPI number that an admin types in, and a [confidential interest rate swap](https://github.com/destination071159-boop/confidential-interest-rate-swap), which multiplies a hidden amount by a stand-in rate. We found no other project that applies a proven official index to an encrypted amount in an agreement between two parties (25 December 2026). [How we searched](docs/PRIOR_ART.md).

## Licence

[MIT](LICENSE). Not made or endorsed by Primus Labs or the US Bureau of Labor Statistics. BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.
