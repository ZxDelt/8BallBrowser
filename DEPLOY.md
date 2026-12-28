# Putting the app on Vercel

The live app needs three things: this code on Vercel, a Turso database for the bills, and a staff password.

## First time

1. Sign in: `npx vercel login`
2. Create the project: `npx vercel link`
3. In the Vercel dashboard, open the project, then **Storage**, and add **Turso**. Choose the Mumbai region if it is offered. Connect it to **Production** only. This sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
4. Under **Settings > Environment Variables**, add `STAFF_PASSWORD` for Production. Use at least 12 characters. Without it, the live app lets nobody in.
5. Copy this computer's tables, sessions, settings and owner PIN to the live app. Bill any running tables first, and stop using the local app afterwards, because the two do not sync.
   - `npx vercel env pull .env.vercel --environment=production`
   - `npm run copy-to-live`
6. Publish: `npx vercel deploy --prod`
7. Open the live address, sign in, and check Earnings. If you skipped step 5, create the owner PIN in Setup straight away.

## Later

| Task | How |
|---|---|
| Publish a change | `npx vercel deploy --prod` |
| Change the staff password | Edit `STAFF_PASSWORD` in Vercel, then publish again. Every device is signed out |
| Forgotten owner PIN | `npm run reset-pin:live`, then create a new one in Setup |

`.env.vercel` holds the key to the live database. It is kept out of git and out of uploads. Delete it when you are done.
