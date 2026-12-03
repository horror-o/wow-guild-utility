# Tree Fiddy raid organizer

A small website for the &lt;Tree Fiddy&gt; WoW Forever guild: roster, availability, raid calendar and team builder. It is built for the GM, officers and raid leaders first, with a simpler view for members and a public read-only page for pugs.

The full plan, including what comes next, is in the [raid organizer plan](https://claude.ai/artifact/VFcA61rWVEbCSX1bF85wHm).

## What works now

- **Discord login.** The first sign-in creates a player with the member role.
- **My characters.** Each Discord login can add up to 4 characters, main and alts, with class, spec, role, level and "ready to raid". The site records which characters belong to the same person.
- **Roster** (raid leaders, officers, GM). Everyone's characters, a count of ready tanks, healers and damage at 60, and role changes. The GM can set any role. Officers can appoint raid leaders.
- **Officer notes.** These are private notes on each player, such as "prefers to raid with Sam". Only the GM and officers can read or write them. The database enforces this, not just the page.
- **Public page.** Anyone can open it without signing in. The raid calendar will appear here.

Next up are availability, the best-times heatmap, the raid calendar with signups and reserves, the team builder, and the officer data download.

## Stack

- React and TypeScript, built with Vite
- [Supabase](https://supabase.com) for the Postgres database, Discord login and row level security
- [Vercel](https://vercel.com) for hosting

All of these run on free plans.

## Setting it up

You do this once. It takes about 20 minutes.

### 1. Create the Supabase project

1. Create a new project at [supabase.com/dashboard](https://supabase.com/dashboard). Pick a region close to most of the guild. Sydney suits South Australia.
2. Open **SQL Editor**. Paste in each file from `supabase/migrations/` in order and run it.
3. Go to **Project Settings > API**. Copy the **Project URL** and the **publishable key** (or the legacy **anon** key). Never use the secret or `service_role` key in this app.

### 2. Create the Discord application

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications) and create a new application, for example "Tree Fiddy Raids".
2. Under **OAuth2**, copy the **Client ID** and **Client Secret**.
3. Under **OAuth2 > Redirects**, add `https://<your-project-ref>.supabase.co/auth/v1/callback`.

### 3. Turn on Discord login in Supabase

1. In Supabase, go to **Authentication > Sign In / Providers > Discord**. Turn it on and paste in the Client ID and Client Secret.
2. Go to **Authentication > URL Configuration**:
   - Set **Site URL** to the Vercel address, for example `https://tree-fiddy.vercel.app`.
   - Add these **Redirect URLs**: `https://tree-fiddy.vercel.app/**` and `http://localhost:5173/**`.

### 4. Deploy on Vercel

1. Import this repo at [vercel.com/new](https://vercel.com/new). Vercel detects Vite on its own.
2. Add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`.
3. Deploy. Every push to `main` then deploys automatically, and every pull request gets a preview link.

### 5. Make yourself the GM

Sign in on the site once with Discord. Then run this in the Supabase SQL Editor, using your Discord display name:

```sql
update public.players set role = 'gm' where display_name = 'your discord name';
```

After that, you can hand out officer and raid leader roles from the Roster page.

## Running it locally

```sh
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                  # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the local dev server |
| `npm run build` | Runs the type check and the production build |
| `npm test` | Runs the unit tests (Vitest) |
| `npm run test:db` | Runs the migrations and permission tests against a throwaway local Postgres. Needs the Postgres 15+ command line tools and must not run as root |
| `npm run lint` | Runs the linter (oxlint) |

## How the data is protected

The row level security policies in `supabase/migrations/` decide who can see and change what. The interface only hides buttons. `supabase/tests/schema_test.sql` checks the rules:

| Data | Public | Member | Raid leader | Officer / GM |
| --- | --- | --- | --- | --- |
| Players, characters | Read | Read; edit own (max 4 characters) | Read; edit own | Read; edit any |
| Roles | Read | — | — | Officers set member or raid leader; the GM sets any role |
| Officer notes | — | — | — | Read and write |
| Class list | Read | Read | Read | Edit |

Times will be stored in UTC and shown in Adelaide time (`Australia/Adelaide`) by default, with each player's own time zone shown beside it.
