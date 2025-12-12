## Push project to your private GitHub repo

Run these commands in PowerShell from the project root (`C:\Users\parst\hotbet`). Replace `YOUR_USERNAME`/`YOUR_REPO` if needed — you already provided the repo URL.

```powershell
# 1) Initialize (if not already)
git init

# 2) Make sure .gitignore exists and .env is not staged
git status --porcelain
# if .env appears, remove it:
git rm --cached .env -f

# 3) Add files and commit
git add .
git commit -m "Deploy-ready for Vercel (serverless adapter added)"

# 4) Add remote (use the URL you provided)
git remote remove origin 2>$null; git remote add origin https://github.com/hotterbets-byte/hotbets.git

# 5) Push to GitHub (create main branch and push)
git branch -M main
git push -u origin main
```

Notes:
- This will push the current working tree to `https://github.com/hotterbets-byte/hotbets.git`.
- Do NOT commit your real `.env` or any secret files. Confirm `.gitignore` includes `.env` and `node_modules/`.
- If push fails because repo already has content, use `git pull --rebase origin main` and resolve conflicts locally, then push.

After pushing, go to Vercel dashboard → New Project → import this GitHub repo and set the environment variables listed in `README_DEPLOY_VERCEL.md`.

If you want, I can run the git push commands here — but I need your confirmation and a GitHub PAT with repo permissions (not recommended to share here). It's safer you run these locally.
