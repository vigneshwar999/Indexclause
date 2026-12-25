# Website review (Gate 3)

25 December 2026, on the production build at `localhost:3300`, in Chrome. Pictures and raw output: [`docs/review`](review). Checklists: UX 15 and UI 22.

## Result

| Check | Result |
|---|---|
| Browser tests of every state we could reach ([output](review/browser-tests.txt)) | 40 of 40 passed |
| Logic tests, with the three real proofs | 14 of 14 passed |
| Automatic accessibility check (axe, WCAG 2.2 AA rules) on every page and most states | No problems found. A tool like this finds only part of what can be wrong |
| A full run on BNB Testnet through the website, by two parties and an auditor ([output](review/website-run.txt)) | Passed |
| Opening real amounts with the main public node switched off ([output](review/first-node-off.txt)) | Passed for all three people |
| Open P0 and P1 problems | None known |

## The real run through the website

| Step | Who | Result |
|---|---|---|
| Get test dollars, give permission for one hour, pay | Tenant | [Money](https://testnet.bscscan.com/tx/0xfe3298a66ac7d5460e9d503749ddc5d2ea79a7a0c75239fc91e3d24700b699be), [permission](https://testnet.bscscan.com/tx/0xaa5f3b5d0ca7a9bdb7944022bb3672573f9c518e78de48e8a7072f6bdf1a06cb), [payment](https://testnet.bscscan.com/tx/0xfde5c4eb3b85d1235596678a25683904ade3ecfa17f5a8078dc2782b16541f08) |
| Open every amount | Tenant, landlord | 12 seconds each, one request, about 0.00014 test BNB for 14 values. All values as expected |
| Share the new amount | Landlord | [Transaction](https://testnet.bscscan.com/tx/0x4eb5e7fefe22fbab64d79e6ee481234ca4410c9d3910bdd2442664c1de2f9afd) |
| Open the shared amount | Auditor | Sees that one amount. Seven lines stay hidden |
| Look for leaks | All three | No amount in any request, the console, the page address or browser storage. The site contacted only itself and a public BNB Testnet node |

The leak check was first shown to notice four planted leaks. Amounts and the key that opens them live only in memory: reloading the page forgets them.

The run output and three pictures here show decrypted amounts. The project rule says never to store a plain amount, so only the made-up test amounts are kept, as evidence. The website itself never does this.

**These tests changed agreement No. 1.** **So visitors now see a clean agreement, No. 2,** made for this purpose: one raise, one payment that was enough, and a second change agreed for December 2027. No. 1 has six payments, three of them from test runs that stopped half way, and a second reader. One honest result: the fourth payment moved nothing, because the balance had run out.

**The wallet in these tests was a stand-in** that signs with our two test keys. **No real wallet extension, such as MetaMask, has been tried yet.**

## Problems found and fixed

| Grade | Problem | How it was found |
|---|---|---|
| P1 | Right after a payment, opening the amounts failed until you pressed "Try again". Now it waits by itself | Real run |
| P1 | A payer whose balance was too small had no way to get more test dollars. The button was there only once. Now it always is, and it was used [for real](https://testnet.bscscan.com/tx/0x804e3b743249759a601d8a431119bd61c1e82737c85d0d211390efd944788a0b) | Second review |
| P1 | Opening amounts depended on one public node, because the two spare nodes refuse event searches. Now the page reads whole blocks from them instead | Second review |
| P1 | While a transaction was pending, the page relied on one public node. Now it switches | Test |
| P2 | The cost shown was fixed and too low for a long payment list. Now it is worked out live | Second review |
| P1 | "No proof yet" broke into three lines | Looking at the pictures. The tests had passed |
| P1 | A disputed month still said "Proven" beside the warning | Looking at the pictures |
| P1 | The check page said "followed the official index" before its checks had finished | Reading it again |
| P1 | When a proof failed, the check said "399.999 in both", although the chain said 336.040 | Looking at the PDF pages |
| P2 | "You don't have to trust this website" claimed too much, since visitors still run our code | Reading it again |
| P2 | The notice was outside every page region, and one heading skipped a level | Accessibility check |
| P2 | Too many large black buttons in the payment list | Looking at the pictures |

## State table

| State | Home | Agreement | Check | Seen in |
|---|---|---|---|---|
| Loading | not needed | yes | yes | code and tests |
| Ready | yes | yes | yes | [home](review/home-1440.png), [party](review/agreement-party-1440.png), [check](review/check-1440.png) |
| Hidden from the public | yes | yes | yes | home at [320](review/home-public-320.png), [390](review/home-public-390.png), [1440](review/home-public-1440.png), [no wallet](review/agreement-no-wallet-1440.png) |
| Waiting, with real steps | | yes | yes | [320](review/agreement-waiting-320.png), [390](review/agreement-waiting-390.png), [1440](review/agreement-waiting-1440.png) |
| Unknown result | | yes | | [unknown](review/agreement-unknown-390.png) |
| Cancelled in the wallet | | yes | | [320](review/agreement-rejected-320.png), [390](review/agreement-rejected-390.png), [1440](review/agreement-rejected-1440.png) |
| Too little test BNB | | yes | | [no gas](review/agreement-no-gas-1440.png) |
| Wrong network | | yes | | [network](review/agreement-wrong-network-1440.png) |
| Wallet that is not a party | | yes | | [stranger](review/agreement-stranger-1440.png) |
| No proof yet, disputed, agreed by both | | yes, with pretended chain answers | | [no proof](review/agreement-no-proof-1440.png), [disputed](review/agreement-disputed-1440.png) |
| Public nodes not answering | | yes | yes | [nodes down](review/agreement-nodes-down-1440.png) |
| A forged proof | | | yes | [forged](review/check-forged-1440.png) |
| Old information on screen | | in the code, not tested | | |

## Checklists

**Pass:** action acknowledged and result matches the chain; states distinguishable; patient and specific form errors that keep what was typed; useful next step after an error; real progress steps only; one failed part does not blank the page; an unknown result is never called success; retry never sends twice; buttons at least 44 px high; keyboard with visible focus; no hover-only action; 320 px, 200% text and wider text spacing without anything running off the screen; US and Indian date styles; sample data labelled; no made-up endorsement or urgency; contrast at least 5.6 to 1; [high contrast mode](review/contrast.png); numbers wrap only at a separator.

**Not applicable:** search, filters, comparison, galleries, ratings, dialogs, drag, sticky areas, images.

## When it goes live

- On Vercel, the root folder is `web`.
- Then open `/primus/kms_lib.js` on the live site. It is made during the build and is not in Git, and nobody can open an amount without it.
- Run `BASE=<live address> node test/browser/states.mjs` against the live site.

## Not tested

- A real wallet extension or a wallet inside a phone app.
- Firefox, Safari and real phones. Phone sizes were tested in desktop Chrome.
- A screen reader with a person listening.
- The published website: it has only run on this computer.
- More than one agreement, or one with several dates.
- What people understand. Nobody outside this project has tried it.
