# Deploy & Backup Guide — Vercel + Supabase

This document describes how to: 1) save the current project snapshot, 2) push the project to a **private GitHub repo**, and 3) deploy on **Vercel** using **Supabase** as persistent storage.

---

## 1) Create a safe backup (ZIP) locally

Run this in PowerShell from the project root (`C:\Users\parst\hotbet`):

```powershell
# create a backup ZIP without node_modules and without your .env
Compress-Archive -Path "index.html", "styles.css", "script.js", "server.js", "package.json", "package-lock.json", ".env.example", "README.md", "README_DEPLOY_VERCEL.md", "supabase_schema.sql" -DestinationPath "hotbet-backup.zip" -Force
```

You can now safely store `hotbet-backup.zip` off-site.

---

## 2) Prepare Git + GitHub (private repo)

1. Create a new **private** repo on GitHub.
2. Locally, initialize and push (replace the remote URL):

```powershell
cd C:\Users\parst\hotbet
git init
git add .
git commit -m "Initial commit - ready for deploy (no node_modules, no .env)"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_PRIVATE_REPO.git
git push -u origin main
```

Notes:
- Ensure `.gitignore` excludes `node_modules/` and `.env` (we created `.gitignore`).
- Do NOT commit your real `.env`.

---

## 3) Supabase setup (persistent storage)

I recommend Supabase for auth+Postgres.

1. Create a new Supabase project at https://app.supabase.com.
2. In the project settings, copy `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_ANON_KEY` depending on usage. For server-side operations use the **service role** key (keep it secret).
3. Run the SQL in `supabase_schema.sql` (provided in repo) in Supabase SQL editor to create tables.

Env variables you will later add to Vercel:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)
- `ODDS_API_KEY`
- `API_FOOTBALL_KEY`
- `BALLDONTLIE_API_KEY`
- `TENNIS_API_KEY`
- `OPENAI_API_KEY`
- `JWT_SECRET`

---

## 4) Migrate to Vercel (high-level)

1. Install Vercel CLI (optional):
```powershell
npm i -g vercel
vercel login
```

2. In Vercel dashboard, create a new project and connect your private GitHub repo.
3. Set Build & Output settings (most likely default):

- Build Command: `npm install`
- Output Directory: (none for Node server)
- Start Command: `npm start` (for server deployments you can also use `vercel dev` locally)

4. Add Environment Variables in Vercel project settings (production and preview): use the list above.
5. Deploy. For serverless/Edge functions you may need to refactor endpoints — see notes below.

---

## 5) Notes & Next steps (Vercel specifics)

- Vercel commonly runs serverless functions; if you choose to run the whole `server.js` as a Node service, Render/Railway can be simpler. If you prefer Vercel, start by migrating read-only/stateless endpoints to `api/` functions and use Supabase + Upstash (optional) for persistence and caching.
- Use `vercel dev` locally to test serverless functions before pushing.
- Keep secrets only in Vercel/Supabase project settings.

---

If you want, I can now:

- create the backup ZIP for you here, or
- create the Git commands and a small `README_PUSH_TO_GITHUB.md`, or
- scaffold a POC Vercel function (`api/value-bets`) and test it locally with `vercel dev`.

Tell me which next step to run.
