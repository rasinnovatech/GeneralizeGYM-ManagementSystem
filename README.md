# Gym Management System (POC)

A gym management system for a single gym, with an **admin portal** for the owner and front desk and a **member portal** for members.
Currency is PKR, timezone is Asia/Karachi, and phone numbers use the Pakistani `03XXXXXXXXX` format.

## What it does

**Admin portal**
- Dashboard: members, revenue, expenses and profit, visitors today, recent payments
- Members: admission form (name, father name, address, CNIC, mobile, trainer, monthly fee), edit, CSV export
- Payments: record a payment, printable receipts
- Fee reminders: WhatsApp click-to-send message 2 days before the due date
- Daily check-in by Member ID, mobile number or QR code
- Trainers and expenses

**Member portal**
- Digital membership card with QR code, fee status, next due date and payment history

**Rules**
- Due date = joining date + months paid
- Members unpaid for more than 60 days become inactive automatically
- Members sign in with their Member ID (for example `GYM-0001`) and their mobile number as the first password

## Tech

- Frontend: Next.js (App Router), React, Tailwind CSS
- Backend: Express, TypeScript, Drizzle ORM
- Data: MySQL (TiDB Cloud works), Redis (refresh tokens)

## Run locally

```bash
# MySQL and Redis (Docker)
docker run -d --name gym-mysql -p 3306:3306 -e MYSQL_ROOT_PASSWORD=<password> -e MYSQL_DATABASE=gym_poc mysql:8
docker run -d --name gym-redis -p 6379:6379 redis:7

# Backend: copy the variables listed in Backend/src/config/env.ts into Backend/.env
cd Backend
npm install
POC_ADMIN_PASSWORD=<choose-a-password> npm run db:fresh   # creates tables and the admin account
npm run dev

# Frontend: set BACKEND_URL=http://localhost:5000 in Frontend/.env.local
cd ../Frontend
npm install
npm run dev
```

Open http://localhost:3000 and use **Admin Login** with `admin@gym.local` and the password you chose.

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md) for a step-by-step free deployment (Vercel, TiDB Cloud, Upstash).

## Credits and license

This project is built on the MIT-licensed **GymSphere Gym Management Suite** by Kasun Chanaka.
RAS InnovaTech adapted it into this single-gym POC, with new fee, reminder, receipt, check-in and expense modules and a new admin and member portal.
Parts of the original code remain, so the original copyright notice is kept.

Released under the MIT License. See [LICENSE](LICENSE).
