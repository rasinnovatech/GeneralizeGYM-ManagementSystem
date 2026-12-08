# Deployment guide for beginners (free, no credit card)

Repo: https://github.com/rasinnovatech/GeneralizeGYM-ManagementSystem

## The big picture
Deployment = putting each piece of the app on an internet computer so the client can open a link.
We use free services, none of which ask for a card:

```
 Client's browser
       |
       v
 [1] VERCEL project "gym-web"  --->  the website            = Frontend/
       |  forwards /api calls
       v
 [2] VERCEL project "gym-api"  --->  the brain (API, rules) = Backend/
       |                 |
       v                 v
 [3] TiDB Cloud      [4] Upstash
     the database        login-session storage
```

| # | Service | What it is | Why we need it |
|---|---------|------------|----------------|
| - | GitHub | Online code storage | Vercel downloads your code from here |
| 1 | Vercel (project 1) | Hosts the website | Browsers need a public address |
| 2 | Vercel (project 2) | Runs the backend as serverless functions | The API must be reachable 24/7. Render was dropped because it asks for a card |
| 3 | TiDB Cloud | MySQL database | Stores members, payments permanently |
| 4 | Upstash | Redis | Stores login refresh tokens |

Serverless = the backend wakes up per request (no always-on server, no sleeping problem, no card).
The nightly "lapse unpaid members" job runs through a Vercel Cron instead of a timer.

Status: Steps 0-3 (GitHub, TiDB, Upstash, tables) are done if you followed the earlier chat.

---

## Step 0 - Code on GitHub
```powershell
cd "D:\RASInnovaTech\Business Domains work\GYM System"
Remove-Item -Recurse -Force .git          # outer repo that caused the problem
cd Gym-Management-System
git remote set-url origin https://github.com/rasinnovatech/GeneralizeGYM-ManagementSystem.git
git add -A
git status --short | Select-String "\.env"     # must print nothing
git commit -m "Gym POC"
git push -u origin main --force
```
Make the repo **Private** (Settings -> General -> Danger Zone). After every code change, repeat add/commit/push
and Vercel redeploys automatically.

## Step 1 - Database on TiDB Cloud (done)
Values you need later: host `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`, port `4000`,
user `<id>.root`, password, database `gym`.

## Step 2 - Redis on Upstash (done)
Use the **TCP** tab. `REDIS_URL` must look like `rediss://default:<TOKEN>@<name>.upstash.io:6379`
(two s in `rediss`; no `redis-cli` text).

## Step 3 - Tables and admin (done)
`npm run db:fresh` created the tables and `admin@gym.local`. To redo it, put the TiDB values + `DB_SSL=true`
in `Backend/.env`, set `$env:POC_ADMIN_PASSWORD`, run it, then restore your local values.

## Step 4 - Backend on Vercel (project "gym-api")
1. vercel.com -> **Add New -> Project** -> import the repo.
2. **Project name:** `gym-api`. **Root Directory:** `Backend`. **Framework Preset:** Other.
   Leave Build/Install commands alone (they come from `Backend/vercel.json`).
3. **Environment Variables** (Add from .env works; replace the `<...>`):

   | Key | Value |
   |---|---|
   | NODE_ENV | production |
   | PORT | 5000 |
   | JWT_ACCESS_SECRET | random 48 chars |
   | JWT_REFRESH_SECRET | different random 48 chars |
   | DB_HOST | TiDB host |
   | DB_PORT | 4000 |
   | DB_USER | TiDB user (with the prefix) |
   | DB_PASSWORD | TiDB password |
   | DB_NAME | gym |
   | DB_SSL | true |
   | REDIS_URL | rediss://... |
   | FRONTEND_URL | https://example.com (temporary - fixed in Step 6) |
   | CRON_SECRET | random 32+ chars (protects the nightly job) |
   | SMTP_HOST | unused.invalid |
   | SMTP_PORT | 587 |
   | SMTP_USER | unused |
   | SMTP_PASSWORD | unused |
   | EMAIL_FROM | noreply@gym.local |
   | OCI_NAMESPACE / OCI_BUCKET / OCI_REGION | unused |

   Random strings: `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | % {[char]$_})`
4. **Deploy.** Copy the URL (e.g. `https://gym-api.vercel.app`).
5. **Check:** open `<url>/health` -> `{"status":"ok",...}`.

## Step 5 - Website on Vercel (project "gym-web")
1. **Add New -> Project** -> import the **same repo** again.
2. **Project name:** `gym-web`. **Root Directory:** `Frontend`. Framework: Next.js.
3. Environment variable: `BACKEND_URL` = the gym-api URL (no trailing `/`).
4. Deploy. Copy the site URL.

## Step 6 - Tell the backend the website's address
gym-api -> Settings -> Environment Variables -> set `FRONTEND_URL` to the gym-web URL
(no trailing `/`) -> then **Deployments -> latest -> Redeploy** (env changes apply on redeploy).

## Step 7 - Test like the client will
- [ ] gym-web URL -> **Admin Login** -> `admin@gym.local` + your password
- [ ] Admit a test member, record a payment, open the receipt
- [ ] Open the member, set a portal password, then log in with the Member ID and that password
- [ ] Fee Reminders opens WhatsApp
- [ ] Delete the test member afterwards

## Troubleshooting
| Symptom | Cause -> fix |
|---|---|
| gym-api build fails | Open the build log. Root Directory must be `Backend` |
| `/health` shows error / 500 | Open gym-api -> Logs. Usually a missing/typo'd env variable |
| Log: "Missing or invalid environment variables" | Fill the variable it names |
| Log: "insecure transport" | `DB_SSL` is not `true` |
| Log: Redis error | `REDIS_URL` must start with `rediss://default:` |
| Site loads, login fails | `BACKEND_URL` wrong on gym-web -> fix and **Redeploy** gym-web |
| CORS error | `FRONTEND_URL` differs from the gym-web URL (check https, no trailing `/`) -> fix, redeploy gym-api |
| Nightly lapse job never runs | `CRON_SECRET` missing on gym-api |

## Security
- Never put the TiDB values in `Backend/.env` for daily work. The schema and seed scripts refuse non-local databases unless `ALLOW_REMOTE_DB=true` is set for that one command (needed for Step 3).
- `ENABLE_SIMULATOR` and `ALLOW_ONLINE_PURCHASE` stay unset: both record data without a real payment or device.
- Rotate (regenerate) the DB password, Redis token and JWT secrets after the demo if they were ever pasted in chat/screenshots.
- Never keep secrets in comments inside `.env`, and never commit `.env`.
- Free plans are for the demo. For the real gym, move to a paid plan so data is backed up.
