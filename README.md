# Tree Fiddy raid organizer

A small website for the &lt;Tree Fiddy&gt; WoW Forever guild: roster, availability, raid calendar and team builder. It is built for the GM, officers and raid leaders first. Raiders and pugs sign in with Discord to sign up for raids, and anyone can look at the raids without signing in.

## What works now

- Sign in with Discord. The first sign-in creates a player with the member role, unless an officer already added them (see below). Their name and picture follow Discord, updating each time they sign in.
- Ranks: member, raider, raid leader, officer and GM. Raiders are the guild's regulars. Members are pugs, guildies still levelling and anyone else who joins in now and then.
- My characters: each Discord login can add up to 4 characters (main and alts) with a first and last name, class, spec, role and whether they're ready to raid. Only the roles the class and spec can fill can be picked. The site records which characters belong to the same person.
- Roster, for raid leaders, officers and the GM: everyone's characters and ranks, all of them or one role at a time. The GM and officers can set any rank.
- Players added before they sign in: the GM and officers add someone's main, their rank and, if they know it, their Discord username. Signing in with that Discord username links the two straight away. With no Discord username, the first person to add a character with that name gets it, and the officers get a ping so they can check it was the right person.
- Officer notes: private notes on each player, such as "prefers to raid with Sam". Only the GM and officers can read or write them, and the database blocks everyone else.
- Raids: the week from Wednesday to Tuesday, to match the weekly reset on US realms, with each raid laid out on a tilted table. The boss sits at the far end, then tanks, damage and healers, with empty places for the rest of the team, shown even before a raid is booked. A countdown runs to the start time.
- Signups: everyone signs up for each raid they want to come to, on the character they pick, and starts in the reserves in signup order. They can change their answer to Coming, Maybe or Can't make it at any time. Can't make it takes them off the team but keeps their place in the reserves. Raid leaders and above can change anyone's answer.
- Teams: raid leaders, officers and the GM move people between the team and the reserves and reorder the reserves. The database stops a team going over the raid size and stops one person being in two teams for raids that start within 4 hours of each other.
- Placeholders: raid leaders and above can hold an open place for a class and role, such as a Priest healer, and swap it for a reserve when one turns up. A placeholder can carry a typed name, for a pug who won't sign up on the site. Placeholders count towards the raid size.
- Roles per raid: each raid starts with the usual mix of tanks, healers and damage for its size. Raid leaders and above can add or drop a tank or healer for one raid (damage fills the rest) and switch someone to another role their class can play, such as a druid healing instead of tanking. An open place offers a reserve who could switch when nobody plays that role.
- Officers and the GM schedule raids, change or cancel them, and pick the raid leader. Any character on the site can lead, so a member can take a Team B raid or cover an absence.
- Raid notes: raid leaders, officers and the GM can put notes on a raid for everyone to see, on its card and in the week.
- Leader notes: private notes on each raid, such as "Tentative", and on each player signed up for it, such as "Late by 30 minutes". Raid leaders, officers and the GM write them on the raid's card, when booking, or on a player's card, and see them in the week and the team list. The database blocks everyone else.
- Availability: players paint the half hours they can usually raid in a normal week, as free or free if needed. Drag across days to fill a block in one go. Anyone whose weeks alternate can fill in a Week A and a Week B instead. The grid covers the guild's raid hours, 9 am to 2 am Adelaide time, shown in each person's own time, so someone in Perth sees 6 am to midnight. Members fill it in too, but only raiders and up count on Best times. Promoting a member to raider counts their week straight away.
- Best times, for raid leaders, officers and the GM: a heatmap of who is free each half hour, which can show only tanks, healers or damage. It ranks the best start times for a 10 or 20 player raid of 2 to 4 hours, marks the times a full team can stay for the whole raid, and lists who is free and who hasn't filled in their week. The GM and officers can click a name in the list to see that person's own week. Only raid leaders and above can see other people's availability.
- Data download, for officers and the GM: one JSON file from the Roster page with every player, their characters and the roles their class can play, officer notes, availability in Adelaide time (members' weeks marked as extra), the best start times from raiders' weeks, and raids from the last four weeks onward with their signups. It is laid out so Claude can read it and suggest balanced teams. Keep it among the officers, since it holds the private notes.
- Raid plans, for the GM and officers: draft 10, 20 or 40 player teams on the same table as the raids, from anyone's characters. Gaps can be held by a placeholder of a class, such as a Priest healer, and swapped for a real character later. Plans have their own mix of roles, a leader and notes, can be copied, and nobody else can see them. Use for a raid makes a booked raid's team match a plan: anyone in it who signed up joins the team, the rest are pencilled in and take their place when they sign up.
- Anyone can see the raids and teams without signing in.
- A short walkthrough shows how signing up and marking availability work, the first time a player opens those pages on a device. The ? button plays it again.
- Pings, for the GM and officers: a list of raiders who changed their availability (at most once every 48 hours), raiders who can't make a raid or can again, and players linked by character name.
- Your pings, for everyone signed in: the bell at the top counts new raids, changes a leader made to your place or answer in a raid, and raids you signed up for that were cancelled. Nobody is pinged about their own changes, and changes made before you look are rolled into one ping per raid.
- Dark and light themes.

Still to come: importing a team draft back into the site.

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
   Later, when an update adds a new file to that folder, run just the new file the same way.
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

### 5. Make yourself an officer

Sign in on the site once with Discord. Then run this in the Supabase SQL Editor, using your Discord display name:

```sql
update public.players set role = 'officer' where display_name = 'your discord name';
```

Use `'gm'` instead for the guild master. The GM and officers have the same rights on the site.

After that, you can hand out roles from the Roster page.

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
| `npm run test:e2e` | Runs the smoke test (Playwright, see below) |
| `npm run lint` | Runs the linter (oxlint) |

The smoke test opens every page in Chromium at desktop and phone sizes, with a made-up guild from `e2e/fake-supabase.ts` in place of Supabase, clicks through a few changes and fails on any error. It also keeps screenshots and page markup from its last run in `e2e/baseline/` (not in git) and compares the next run with them, which shows whether a change altered the site anywhere. Record with `npm run test:e2e -- -u` before the change and run `npm run test:e2e` after it. Run `npx playwright install chromium` once first, or set `CHROMIUM_PATH` to a Chromium you already have.

## How the data is protected

The row level security policies in `supabase/migrations/` decide who can see and change what, so hiding a button on the page is never the only check. `supabase/tests/` checks the rules:

| Data | Public | Member | Raid leader | Officer / GM |
| --- | --- | --- | --- | --- |
| Players, characters | Read | Read; edit own (max 4 characters) | Read; edit own | Read; edit any |
| Roles | Read | No | No | Set any role |
| Officer notes | No | No | No | Read and write |
| Class list, raid list | Read | Read | Read | Edit |
| Raids | Read | Read | Read, change the mix of roles | Add, edit, cancel |
| A player's own pings | No | Own only | Own only | Own only |
| Signups | Read | Sign up own characters, change own answer, withdraw | Also place people in the team, reorder reserves, set the role someone plays and change anyone's answer | Same as raid leader |

Names, pictures and Discord usernames come from each person's Discord login record (`auth.identities`), which only Supabase writes when they sign in with Discord. The login's profile (`raw_user_meta_data`) is never trusted, because people can change it from the browser.

Every time on the site is shown in the time zone of the device looking at it. Raid times are stored in UTC. Availability is stored in the time zone it was entered in and converted for whoever is looking, using the daylight saving of the current raid week. Availability saved before time zones were recorded counts as Adelaide time (`Australia/Adelaide`).
