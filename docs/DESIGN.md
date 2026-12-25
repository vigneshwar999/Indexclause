# Design

25 December 2026. Pictures from before it was built: [`docs/design`](design). It is built, in `web`. Results: [UI_REVIEW.md](UI_REVIEW.md).

## Idea

An official worksheet, like a good tax form. Each step of the sum is a numbered line, so anyone can follow it. The switch works like a carbon-copy form: **your copy is white and shows the amounts, the public copy is pink and has them blacked out.**

It must not look like the earlier projects. All three use warm cream pages, serif headlines and a rounded card on the right. This one is cool white, has no serif, and has ruled lines instead of cards.

## What each screen answers

| Screen | Main question |
|---|---|
| Home | What is this, and can I see it work? The sample worksheet is the demo. No wallet needed |
| Agreement | What is the amount now, and why? |
| Check | Did this raise really follow the official number? Public, no wallet needed |
| What this does not prove | What should I not rely on? |

**Not designed yet: how an agreement is made.** The brief had a Create screen, and the smaller website has no place for it. The first version can show the real agreement already on BNB Testnet.

## Rules

| Part | Choice | From the guides |
|---|---|---|
| Order | The change comes first, the agreement details second. On a phone the answer must not sit below the small print | UX 1, 4; UI 2 |
| Type | Public Sans for everything, with equal-width figures. Spline Sans Mono only for addresses. Both free (SIL OFL) | UI 4, 6 |
| Ink | Petrol `#0b5567` for the printed form: lines, titles, links, ticks. Near-black `#12181a` for what is filled in, and for the main button | UI 5 |
| Paper | White for your copy, pink `#fdeaef` for the public copy, cool grey `#e6ebec` behind | UI 5 |
| Errors | Red `#9d1c12`, always with a crossed box and words. On the pink copy the error box is white, so it stands out | UI 5, 16 |
| Contrast | Lowest measured text pair is 5.6 to 1 (grey text on the pink field). The rule is 4.5 | UI 21 |
| Shape | Square corners, 1 px rules, 2 px frame. No shadow, gradient or rounded card | UI 3 |
| Spacing | 14 px inside a line, about 30 px between parts, 12 px page edge on a phone | UI 3 |
| Numbers | Formatted by locale, dollars and rupees tested. Every number on the page comes from one calculation | UI 6 |
| Motion | Only the paper changing colour, 0.18 s. Off when the device asks for less motion | UI 17 |

## States

A state always has a sign and words, never only a colour.

| State | How it looks |
|---|---|
| Proven | Ticked box, "Proven", date, link to the proof |
| Agreed by both, not proven | Empty box, "Agreed by both, not proven" |
| Not published by BLS | Empty box, "Not published by BLS", and which rule was used |
| Disputed | Crossed box, "Two proofs disagree" |
| Hidden from the public | Black bar, "Amount hidden". Never 0, a dash or a blank |
| Hidden until you reveal it | One press opens every amount this wallet may read. The black bar is a button, "Show amount", with the wait and the cost beside it. **This is what a party sees first** |
| Still decrypting | "Opening on this device", with the usual time, 6 to 17 seconds |
| Could not decrypt | Crossed box, what happened, "Try again" |
| Waiting | "Waiting for line 2" on every line that needs it |
| Not due yet | The date it is due |
| Sample | A "Sample" label beside the data, not only at the top |
| Unknown result | "We don't know yet if this went through", with a check before any retry |

Before coding each screen, its full state table is written out: first use, loading, ready, partly loaded, waiting for the other person, wrong network, rejected in the wallet, too little test BNB, Primus not answering, failed, unknown.

## Tested in the pictures

Hidden, shown and failed states at 1440 px, for a party and for the public. At 390 px: hidden, public, and the longest possible amounts (₹10,99,51,16,277.75 raised to ₹11,39,94,07,858.69). The longest amounts also fit at 320 px. The built pages are reviewed in [UI_REVIEW.md](UI_REVIEW.md).
