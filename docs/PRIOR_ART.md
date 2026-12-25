# Prior art and name check

Checked on 24 December 2026, and again on 25 December before launch.

**Result: we found no other project that applies a proven official index to an encrypted amount in a two-party agreement (24 December 2026).** Each half exists on its own.

**Second check, 25 December:** two wider web searches and ten GitHub searches (repository names and descriptions only) found no new overlap. Two new Primus FHE projects had appeared, [lossfold](https://github.com/nazma87786/lossfold) (insurance cover) and [depotweave](https://github.com/alaminvyn/depotweave) (sharing out spare parts). Neither uses an official index or an agreement between two parties.

## The 10 closest projects

| # | Project | What it does | Honest difference |
|---|---|---|---|
| 1 | [Tessera](https://github.com/A4-Stellar/Tessera) (Stellar) | Raises lease rent by CPI with a floor and a cap | **Closest in purpose.** Rent is public, and an admin types in the CPI number |
| 2 | [Confidential Interest Rate Swap](https://github.com/destination071159-boop/confidential-interest-rate-swap) (Zama) | Multiplies a hidden amount by a public rate | **Closest in maths.** The rate is a mock that an authorised address updates, with no proof |
| 3 | [CipherSale](https://github.com/observer-here/CipherSale) (Primus) | Token sale using Primus zkTLS (the app-id SDK) and Primus FHE on BNB Testnet | **Closest in technology.** zkTLS proves a Spotify account; no index and no agreement |
| 4 | [Frax CPI oracle](https://github.com/FraxFinance/frax-solidity/blob/master/src/hardhat/contracts/Oracle/CPITrackerOracle.sol) | Brings US CPI on chain for a stablecoin | Uses a Chainlink oracle and the seasonally adjusted series (CUSR0000SA0); nothing is private |
| 5 | [Truflation](https://truflation.com/solutions/developers) | Publishes its own inflation index on chain | Its own index, not the official BLS number. From a search summary only; I could not read the product page |
| 6 | [Solidara Confidential Payouts](https://github.com/Solidara-Tokenization-Inc/solidara-confidential-payouts) (Zama) | Pays rent income to token holders with hidden amounts | Splits income between investors; no index and no landlord-tenant agreement |
| 7 | [ConfidentialPayroll](https://github.com/JackBean2134/ConfidentialPayroll) (Zama) | Hidden salaries, with selective disclosure to an auditor | No proven raise found in its README |
| 8 | [VeilPay](https://github.com/steady-auditor-93/veilpay-confidential-payroll-zama) (Zama) | Hidden salaries, with access per receipt | No proven raise found in its README |
| 9 | [CipherPay](https://github.com/kravadk/cipherpay) (Fhenix) | Hidden payroll with schedules and a salary proof | No proven raise found in its README |
| 10 | [Confidential Rental Agreement](https://github.com/techyguy22674/confidential-rental-aggreement) (Midnight) | A tenant proves they qualify for a lease privately | About screening before a lease, not rent changes during it |

Numbers 1 and 2 matter most. A reviewer could fairly describe IndexClause as "Tessera's rent rule with the swap's hidden multiplication, plus a real proof of the number". The proof is the new part, and so is putting the three together.

I read the code of Tessera's rent function, CipherSale's contracts and the Frax oracle. For the others I read the README, except Truflation.

**Also checked**
- A different project called [Tessera](https://github.com/martinvibes/Tessera) won a place in a Zama programme. It settles token swaps privately and its README mentions no rent, lease or index.
- GitHub lists 31 confidential payroll projects using FHE. 30 have a readable README. None mentions CPI, inflation, cost of living, escalation or zkTLS.

- **Readme scan.** I collected 702 public repositories from 14 searches and could read 682 readmes. A script looked for index words (CPI, inflation, cost of living, escalation, rent increase, bls.gov) near agreement words (rent, lease, salary, payroll). 112 matched. 39 of those also mention blockchain and privacy or proofs, and I read each match: they are API directories, Solana tools (where "CPI" means something else) and rent-letter helpers. None is close.
- The scan also found public-rent projects, such as [SMARTRENTVAULT](https://github.com/sudenurozturkk/SMARTRENTVAULT) (checks rent increases against Turkey's CPI) and a [commercial lease contract](https://github.com/zakariyyam662/Blockchain-Based-Commercial-Lease-Administration) that takes escalation data from outside. Their readmes mention no hidden amounts and no proof of the index.
- Evidence: [queries, repositories, matches and scripts](../spikes/phase0-evidence/prior-art). The scanner was tested on one made-up match and one made-up false match, and got both right.

## Where I searched

| Place | Done? |
|---|---|
| GitHub repository names, descriptions and topics | Yes, 22 searches |
| GitHub readme text | Yes, 702 repositories. Two broad searches had more results than I collected (1,589 and 440), so I took the 100 most recently updated from each |
| Web | Yes |
| X | Partly. Web search limited to x.com. X's own search needs a login |
| Zama and Fhenix project lists | Keyword check only (rent, lease, salary, payroll, CPI, inflation, swap). One hit: a confidential payroll article |
| Inco | Homepage only; no project list found |
| GitHub **code** search | **Not done.** It needs a GitHub login. Two public alternatives failed; the second could not even find the Frax contract, which I know contains the series, so its empty results mean nothing |

Private or unpublished projects cannot be found this way.

## Timing

The [BNB Chain Privacy Hackathon](https://www.bnbchain.org/en/blog/introducing-the-bnb-chain-privacy-hackathon-with-65-000-in-base-prizes) runs from 15 December 2026 to 15 January 2027, according to search results. Several projects above are entries. Expect more hidden salary and rent projects in the coming weeks, so repeat this check before launch.

## Name

| Name | GitHub user | GitHub repos | npm | X handle | Domains |
|---|---|---|---|---|---|
| **IndexClause** | free | none | free | free | .com, .app and .io look free; **.xyz is taken** |
| **SealedRaise** | free | none | free | free | .com and .xyz look free |
| **ProvenRaise** | free | none | free | free | .com and .xyz look free |
| **IndexPact** | free | none | free | free | .com looks free; .xyz is taken |
| RaiseProof (rejected) | free | none | free | not checked | .com and .xyz are taken |
| ClauseIndex (rejected) | free | none | free | not checked | .com and .xyz are taken |

"Looks free" means the public domain registry has no record of it. A registrar has the final word. A web search found no product called IndexClause. I did not check trademark registers.

**My pick: keep IndexClause.** It says what the product is, and it covers later indices and falling prices. "Raise" suits salaries but sounds like fundraising, and is wrong when the index falls. **IndexPact** is my second choice for the same reason.
