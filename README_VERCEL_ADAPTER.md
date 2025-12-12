Vercel adapter notes

Files added:

- `api/index.js` — serverless wrapper using `serverless-http`.
- `vercel.json` — Vercel project config routing `/api/*` to `api/index.js`.

Local testing:

```powershell
npm install
npm start
# or
# npm i -g vercel
# vercel dev
```

Notes:
- `server.js` was adjusted to `module.exports = app` and to only call `app.listen()` when run directly.
- Run `npm install` to actually install `serverless-http` before `vercel dev` or deployment.
- Consider moving stateful endpoints (predictions, leaderboard) to Supabase before final Vercel deployment.
