# Setting up the QBook server (Supabase)

QBook stores its data in Supabase, so everyone in a group sees the same expenses.
Setup takes about 10 minutes and is free.

## 1. Create the project
1. Sign up at https://supabase.com and click **New project**. Name it **`qbookdb`**, set a strong database password (save it somewhere safe), and choose a region close to your users, for example Mumbai for India.
   Supabase always names the database inside the project `postgres`; `qbookdb` is the project name.
2. Wait for the project to finish starting.

## 2. Create the database
1. Open **SQL Editor**, then **New query**.
2. Paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   This creates the tables, the access rules (people see only their own groups), the invite/join functions, and live updates.

## 3. Turn on 6-digit email codes
QBook signs people in with a code sent by email (no passwords).
1. Go to **Authentication**, then **Sign In / Providers**, and check that **Email** is enabled.
2. Go to **Authentication**, then **Emails**, then **Magic Link** template. Replace the body with text that includes the code:
   ```html
   <h2>Your QBook code</h2>
   <p>Enter this code in the app: <strong>{{ .Token }}</strong></p>
   ```
3. Supabase's built-in email service only allows a few emails per hour. Before real users sign up, add your own SMTP provider under **Authentication**, then **Emails**, then **SMTP Settings**. Resend, Brevo, and Amazon SES all work.

## 4. Connect the app
1. Copy `.env.example` to `.env`.
2. Fill in the **Project URL** and the **anon / publishable key**. Both are under **Project Settings**, then **API** (or the **Connect** button).
   Never put the `service_role` / secret key in the app.
3. Restart the dev server: `npx expo start --clear`.

## How sharing works
- When you create a group, you are added as its first member.
- You can add friends or flats by name before they have the app.
- Each group page shows a **6-character invite code**. Share it. Your friend signs in, taps **Join**, enters the code, and picks their name from the list. Expenses already recorded under that name are then linked to them.
- Only the person who created a group can delete it. Everyone else can **Leave** it.
