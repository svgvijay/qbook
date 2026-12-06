# QBook

Split expenses simply: **trips**, **shared bills**, and **apartment maintenance**.
One codebase for web, iOS, and Android (Expo + React Native + TypeScript).

## Features
- Groups of four types: Trip, Bills, Apartment, Other. Each group picks its own currency (INR uses Indian digit grouping).
- Expenses with four split modes: equally, exact amounts, percentages, or shares/weights. Splits are worked out in paise/cents, so they always add up exactly.
- Balances: who owes whom, plus **suggested payments** that settle everything in as few transfers as possible.
- Settle up: record payments, or tap "Record" on a suggestion. Share a text summary on WhatsApp and similar apps.
- Apartment maintenance: set a monthly amount per flat, mark each flat paid or unpaid month by month, and see collected vs. pending. The **society fund** shows total collected minus expenses.
- **Accounts and sync**: sign in with an email code. Groups sync live between all members through Supabase.
- **Invite by code or WhatsApp**: add an optional phone for each person, send them a WhatsApp invite with a join link, and they claim the name already added for them.
- Light and dark mode.

## Run it
Requires **Node.js 22 LTS or newer** and a Supabase project. See **[SETUP.md](SETUP.md)** (about 10 minutes).

```bash
npm install
npm run web        # open in the browser
npm start          # scan the QR code with the Expo Go app (iOS / Android)
npm test           # split & balance logic tests
npm run typecheck
```

## Project layout
```
src/app/                  screens (Expo Router)
  index.tsx               home – list of groups
  group/form.tsx          create / edit group
  group/[id]/index.tsx    group detail: Expenses · Balances · Maintenance
  group/[id]/expense.tsx  add / edit expense
  group/[id]/settle.tsx   record a payment
src/lib/split.ts          split, balance & debt-simplification logic (tested)
src/lib/store.tsx         app state, synced with Supabase (cached on the device)
src/lib/auth.tsx          email-code sign-in
supabase/schema.sql       database tables, access rules, invite/join functions
src/components/ui.tsx     shared UI components
```

## Next steps
- Offline queue for saving changes made without a connection. Receipt photos. UPI "pay now" deep links. Recurring bills. CSV/PDF export.
- Store builds: `npx eas-cli@latest build -p android|ios`.
