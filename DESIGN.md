# Pool hall counter app: design doc

## 1. What it is

An app for the counter of a pool hall that rents tables by the hour. The owner or a staff member starts a table, the app keeps the time, and it works out the bill when the players finish.

**The main job:** look up from the counter, see which tables are free, and bill a finished table in under 10 seconds.

| Decision | Choice |
|---|---|
| User | Owner or staff at one hall |
| Tables | Two types, 8-ball and snooker. Any number of each |
| Charging | By time. Each type has its own hourly rate, which the owner can change at any time |
| Currency | ₹, whole rupees, Indian number format |
| Payment | Cash or UPI, recorded only. The app does not move money |
| Look | Live table floor in light, warm surroundings |

## 2. Screens

**Floor** (home). Every table seen from above, grouped into 8-ball and snooker, with each group's rate and number of free tables. Start, pause, add time, end and bill.

**Earnings.** One day at a time: total taken, cash and UPI split, hours played, and every session. Seven bars for the last week double as the day picker.

**Setup.** The two hourly rates; add, rename or remove tables; cloth colours, hall name, minimum charge, and the hour a new business day begins.

## 3. Main flow

1. Tap **Start** on a free table. Player name is optional. Pick *Open* or a set time (30 min, 1 h, 2 h).
2. The rack breaks and the clock runs. The running amount is always on the cloth.
3. Tap **End and bill**. The clock stops while the bill is open. Closing the bill puts the table back as it was.
4. Enter a discount if there is one, then tap **Paid by cash** or **Paid by UPI**. The table is free again.

A set time is a reminder, not a price. If players leave early or stay late, they pay for the time they used.

## 4. Billing rules

- Paused time is never charged.
- A started minute counts as a full minute.
- `amount = max(minutes played, minimum minutes) × hourly rate ÷ 60`, rounded to the nearest rupee.
- There is one rate for 8-ball and one for snooker. Changing a rate updates every table of that type.
- The rate is fixed when a table starts, so a change never alters a bill that is already running.
- Removing a table keeps its past sessions. A table in use cannot be removed.
- A discount cannot be more than the bill. Up to the limit set in Setup (₹20 at first) staff can give it freely; above it, the owner PIN is needed.
- A table started by mistake can be cancelled. It stays in the records as *Cancelled* at ₹0, so staff cannot hide a session. Cancelling needs the owner PIN.
- A session counts towards the day it was **paid**. The day begins at 5 am by default, so a 1 am bill belongs to the night before.

### Owner PIN

| Anyone | Owner PIN |
|---|---|
| Start, pause, resume, add time | Setup |
| Bill, take payment, discount up to the limit | Earnings, and *Taken today* on the floor |
| | Cancel a session at ₹0 |
| | Discount above the limit |

- The PIN is 4 to 8 digits and is created the first time Setup or Earnings is opened.
- It unlocks one browser for 15 minutes. **Lock** in the header ends that early.
- Typing the PIN for a cancellation or a big discount approves only that one and unlocks nothing else.
- Five wrong tries in a row block the PIN for 5 minutes.
- The server checks every owner action, and only a salted hash of the PIN is stored.
- Forgotten PIN: `npm run reset-pin` on this computer, or `npm run reset-pin:live` for the live app. Anyone who can use its files can do this, so the PIN stops staff at the counter, not someone with full access to the computer.

## 5. Visual design

**The idea: the balls are the clock.** A free table is set up for a new game: a 15-ball rack, or reds and colours on their spots. When play starts the balls break, and they are potted as time runs out. Snooker follows the real order: reds first, then yellow to pink. When only the 8 (or the snooker black) is left on a set-time table, time is up. In open play the table clears once an hour, then resets. The exact time and amount are always written on the cloth too, so nobody has to count balls.

**Colour.** The page is the hall's maple floor. Status and accent colours come from the balls.

| Token | Value | Use |
|---|---|---|
| Floor | `#ecdcc0` | Page background |
| Paper | `#fffdf8` | Bills, forms, lists |
| Ink | `#17211d` | Text and main buttons (the 8 ball) |
| Cloth | green `#14694a` (snooker default), blue `#1c5f92` (8-ball default), red `#94303a`, grey `#4b555c` | Set per table, so staff can match the real one |
| Rail | `#5b2f1c` | Table frame |
| Yellow | `#f6b91a` | The 1 ball: current page, paused |
| Red | `#c92a2a` | The 3 ball: time up, errors |

**Type.** Baloo 2 for names, times and amounts, because its round numerals suit the balls. Mukta for everything else. Both are Indian typefaces with a proper ₹ and Hindi support for later.

**Motion.** One big moment: the break. Balls also roll to a pocket when potted. Nothing else moves, and all of it is off when the device asks for reduced motion.

## 6. Ease-of-use rules

- One main action per table, always in the same place.
- Status is written in words as well as shown by colour.
- Buttons are at least 44 px high, for touch screens.
- Works on a phone, a tablet and a desktop.
- Errors say what went wrong and what to do next.

## 7. Technical design

- **Next.js App Router** and TypeScript. Pages read on the server; changes go through server actions.
- **Database.** SQLite in both places: a file, `data/hall.db`, on your own computer, and a Turso database on Vercel, which does not keep files. Same code and same tables. Needs Node 24.
- **Hosting.** Vercel, Mumbai region. Steps are in `DEPLOY.md`.
- **Staff sign-in.** The live app sits behind one staff password, checked by every page and every action. A device stays signed in for 30 days. Ten wrong tries block that connection for 15 minutes. Locally it is optional, because the app only answers on that computer.
- **Time zone.** Days and times always follow Indian time, because Vercel's servers run on UTC.
- Start, pause and end times are stored, never a ticking counter. A restart cannot lose time.
- The database allows only one running session per table.
- Table types are rows in the database, so rates live in one place.
- The floor grid reflows for any number of tables.
- Billing is a pure function in `lib/billing.ts`, with tests.

## 8. Left out of version 1

| Missing | Why it matters |
|---|---|
| Staff logins | Staff share one open floor, so the records do not show who did what |
| Automatic backup | Locally, copy `data/hall.db`. For the live app, see what your Turso plan includes |
| Snacks and drinks | Likely the next thing to add to a bill |
| Pay later (khata) | Needs customer records |
| Online booking, printed receipts, GST invoices | Separate pieces of work |
