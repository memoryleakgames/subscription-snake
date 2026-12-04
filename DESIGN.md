# Subscription Snake: design (approved 4 Dec 2026)

*The snake game from your old phone, except every snack is a subscription.*

## The pitch
You're the snake from the green-screen phone you had in 2002, and the board is full of shiny modern
subscriptions. Every one you eat makes you longer, adds to your monthly bill and earns you "loyalty points".
Payday tops your balance up, but your salary never changes and the prices keep going up. Cancelling is
possible, in theory: tap a segment and get through the cancel flow while your snake keeps moving.
The run ends when you crash into yourself or your card gets declined.

## Board
- **24 × 14 cells** when the screen is wide (desktop, phone held sideways). When the screen is tall
  (phone held upright) the same board turns to **14 × 24**, so the cell count, the difficulty and the
  scores are the same both ways.
- **No walls:** the snake wraps from one edge to the other, like the old phones' "no maze" mode.
  You only crash by running into yourself.
- The board looks like a pea-green LCD screen with a dark pixel snake. Your own segments ("you") are
  dark LCD pixels; every subscription segment is a flat, bright studio colour with a small pixel icon,
  so the modern stuff looks like it doesn't belong on that screen.

## The snake
- You start 3 segments long, all plain "you". Those can't be cancelled.
- Eating a subscription adds a segment at the tail that wears that subscription's icon and colour.
  The subscriptions sit along the body in the order you signed up (oldest nearest your head).
- **Speed:** 6 moves a second at the start, +0.5 every month, up to 13. One month = 20 seconds.
- Turning: you can queue up to two turns, so a fast swipe-swipe U-turn works. You can't turn straight back.

## Money
- Your balance starts at **$80**. The HUD shows balance, monthly bill, the next billing countdown and score.
- **Billing day** comes every 20 seconds (one month). Each subscription charges its price in turn, with a
  little "-$9" popping off each segment from head to tail. If your balance goes **below zero**, the card is
  declined and the run ends. (Zero exactly is fine: you're just broke.)
- **Payday:** right after each billing day a paycheque (pixel envelope) drops onto a free cell. Eat it for
  **+$50**. It doesn't make you longer. It stays for 12 seconds, then it's "lost in the mail".
- **Wage stagnation:** the paycheque is always $50. Every 4th month there's a **price update**
  ("We're updating our prices to serve you better"): every subscription you have goes up by $1, and
  ones you eat later start $1 higher.
- So: about 5 subscriptions is comfortable, 7+ and you're living off your savings. Points push you to
  keep more than you can afford.

## Subscriptions (15, invented)
One subscription snack is always on the board. New ones are picked at random, cheaper ones first;
pricier ones turn up from month 3.

| Subscription | $/month | Icon idea |
|---|---|---|
| Cloud Storage Plus+ | 2 | little cloud |
| Smart Fridge Firmware Plus | 3 | fridge |
| Houseplant Insurance | 3 | potted plant |
| The Password Manager for your Password Manager | 4 | key |
| A Newsletter About Newsletters | 4 | envelope with lines |
| Gem Pass (for a game you deleted) | 5 | gem |
| Sock of the Month | 6 | sock |
| Ad-Free Plus (now with ads) | 6 | crossed-out megaphone |
| Learn Italian (Day 1, again) | 7 | speech bubble |
| Mindful Minutes (never opened) | 8 | lotus |
| Yet Another Streaming Service | 10 | play button |
| Mystery Snack Box | 11 | question box |
| Meal Kit You Forgot to Skip | 12 | box with a leaf |
| Premium Premium | 15 | crown |
| The Gym You Never Go To | 25 | dumbbell |

## Free trials
- About 1 in 3 subscriptions spawns as a **free trial** (blinking "FREE" tag). It costs $0 for its first
  **2 billing days**; a tiny countdown sits on its segment. Then it converts and charges full price
  forever, with a sad "ka-ching".
- Eating a free trial is worth more points (see Scoring), which is the trap.

## Cancelling (the gauntlet)
- Tap or click any subscription segment (or use the keyboard, see Controls). A small cancel window opens
  on the side of the screen away from your head. The snake keeps moving and you keep steering while it's open.
- The flow has steps picked from the pool below: **2 steps** for subscriptions under $6, **3** for $6–11,
  **4** for $12+. The last step always ends with "Your subscription has been cancelled." and the segment
  pops off (you get one shorter; the tail pulls in).
  1. **"Are you sure?"** Two buttons, *Keep my perks* (big, bright) and *Yes, cancel* (plain). Their order
     swaps at random.
  2. **"How about 50% off for 3 months?"** *Take the deal* keeps the subscription at half price for 3
     billing days (then full price again) and ends the flow. *No thanks* goes on.
  3. **"Please hold for retention."** A 2-second hold bar with tinny hold music. Nothing to tap.
  4. **"Help us improve: why are you leaving?"** Three silly reasons ("I forgot I had this", "My cat
     cancelled it", "Money is a construct"). Any of them works.
  5. **"Continue to cancel"** is a small grey link under a big *Stay subscribed* button.
- Only one cancel window at a time. Tapping another segment switches to it (and starts over).
- If you crash or get declined mid-flow, the window just goes.
- Billing day still charges a subscription you're halfway through cancelling. That's how it works.

## Scoring
- Eat a subscription: **+10** (a free trial: **+30**).
- **Loyalty points** every billing day: each subscription you're paying for earns **its price × 5**
  (a $10 one = +50 a month). Trials in their free period earn nothing.
- Finish a cancel flow: **+25** ("You did it. Nobody does it.").
- Paycheque: **+5**. Each month survived: **+20**.
- End screen: score, months survived, longest snake, total spent, subscriptions cancelled, best score.
  Best score and best months are saved in `localStorage` only.

## End screens
- **Card declined:** "Your card was declined. Please update your payment method to continue being a snake."
- **Tangled:** "You got tangled up in your own subscriptions."

## Controls
| | Steer | Cancel a subscription |
|---|---|---|
| Phone (sideways or upright) | Swipe anywhere on the board | Tap the segment, then tap through the window |
| Mouse | Arrow keys / WASD | Click the segment |
| Keyboard only | Arrow keys / WASD | **C** picks the next subscription along the body (highlighted), **Enter** opens its cancel window, then **1 / 2 / 3** press its buttons |

- A touch that moves less than ~12 px is a tap; more is a swipe. Swipes work while the cancel window is open
  (anywhere outside it).
- **P / Esc** or the pause button pauses; **M** toggles sound.
- Phones get a 3-second "Get ready" countdown after start and after resuming.

## Run length
A first run lasts 1–3 minutes; a good one 5–6 minutes (15–18 months) before the speed and the price updates
catch up with you. Lunch-break sized.

## Look and sound
- Board: LCD pea green (#A8C66C / dark #2B3A1E), chunky pixel snake, subscription segments in sunny, sky,
  coral, grape and glow with their pixel icons. Studio menus around it (Rubik, square corners, 3 px black
  outlines, hard shadows, the arcade link in a corner).
- Phone held sideways: the board fills the screen with the HUD as a slim strip along the top.
  Desktop: the board in the middle of the page, HUD above it. Menus fit at 700×260.
- Sound (Web Audio): monophonic phone beeps for eating, a cash-register ka-ching for paydays, a descending
  "bloop" per charge on billing day, tinny hold music, a "declined" buzz.

## Out of scope for the first version
Online leaderboards, extra boards or mazes, power-ups, family plans, bundles, themes.
