# CLAUDE.md — Gym Management System (fork of GymSphere)

We are adapting an existing, working codebase for one real gym that currently runs on a paper register.
Do NOT rebuild from scratch. Extend and reuse what exists; change only what the requirements below need.

## Working rules (token economy)
- One phase per session. Never start the next phase unprompted.
- Plan in ≤10 bullets, wait for "go", then code. Summarize changes in ≤5 lines.
- Large files: `Backend/src/services/ops.service.ts` (~3.3k lines), `ai.service.ts` (~1.2k), `Frontend/lib/api.ts` (~700). Never read them whole: `grep -n` first, then read only the needed range.
- Don't re-read files you just edited. Don't print files back. Edit in place; no rewrites.
- New business logic goes in a NEW focused service file (e.g. `billing.service.ts`), not into ops.service.ts.
- Ask only when blocked on a business rule; otherwise choose a sensible default and note it.

## Stack (keep it)
- Frontend: Next.js 16 (App Router, `--webpack`), React 19, Tailwind v4, lucide-react, PWA via Serwist. No component library; shared UI in `Frontend/components/ui/`.
- Backend: Express + TypeScript (ESM), Drizzle ORM, MySQL, Redis (refresh tokens), zod validators, nodemailer, pdfkit, firebase-admin (push).
- Layout: `routes/` → `controllers/` → `services/`; `validators/`, `utils/`, `middleware/`. Schema: `Backend/src/db/schema.ts` + `scripts/schema/init.sql`; DB patches go in `scripts/schema/patches/NNN_name.sql` AND schema.ts.
- Roles exist: admin, manager, trainer, member. Role pages: `Frontend/app/{admin,manager,trainer,member}/`. Nav: `Frontend/lib/nav/roleNav.ts`.
- Run: `docker-compose.dev.yml`; seed: `npm run db:reset` in Backend.

## Role mapping for this gym
- Owner → `admin` (+ `manager` screens). Front desk staff → `manager`. Instructors → `trainer`.
- Members: records are created by staff at the front desk. Member login/self-service is optional (later phase).

## What already exists (reuse)
Plans, subscriptions (status: pending_payment/active/grace_period/expired/cancelled), payments with receipt/invoice numbers + PDF, visits (check-in/out, QR door scan), trainers + assigned trainer, PT sessions, shifts, equipment, inventory, promotions, reports/PDF, audit logs, config table, email utils, push.

## Gaps to build (the requirements)
1. **Front-desk admission**: staff creates a member in one form (name, phone, email optional, CNIC optional, photo, plan, trainer, join date, first payment). Today `users.email` is NOT NULL UNIQUE and `phone` is optional; change so **phone is required and unique**, email optional (nullable unique). Keep the existing self-registration flow working or hide it behind config.
2. **Paper-register import**: CSV/Excel import of existing members with current due dates.
3. **Billing status automation** (none exists — nothing moves subscriptions to grace/expired): a daily job (node-cron or a scheduled endpoint) that sets Due Soon (≤3 days), Overdue (past end date → `grace_period`), and **Lapsed after 2 months unpaid** (`expired` + member `inactive`, check-in denied).
4. **Renewal fee**: rejoining after Lapsed adds a configurable `renewal_fee` (config table) to the plan price; admin can waive with a logged reason.
5. **Reminders**: schedule −3, 0, +3, +7 days from due date. Channels in order of cost: WhatsApp click-to-send (`wa.me` prefilled link from the due list, free) → email (existing nodemailer) → paid SMS/WhatsApp API behind a `MessageProvider` interface (later). Editable templates (English/Urdu), `reminder_logs` table.
6. **Payment methods**: add `jazzcash`, `easypaisa` to `payment_method` enum; support partial payments. Gateway integration is a later phase behind a `PaymentProvider` interface.
7. **Biometric attendance**: keep QR/manual check-in as fallback. Add an `AttendanceDevice` adapter: fingerprint terminal (ZKTeco-type ADMS push → `/visits/device-push`) and face check-in later. Map device user IDs to member codes.
8. **Locale**: currency PKR (`Rs 3,500`), timezone Asia/Karachi, phone +92. Centralize formatting in one util; remove hard-coded currency/timezone.

## Cost cuts
- Gemini AI chat/insights, RAG, and `/simulate` pages are optional: gate behind config flags, off by default. Don't extend them.
- OCI object storage: keep the util but add a local-disk/S3-compatible fallback (`STORAGE_DRIVER`).
- Target hosting: one small VPS with Docker (as now). No new paid services without asking.

## Phases
1. Repo audit + locale util + schema patch (phone required, payment methods, renewal fee config) + seed update
2. Front-desk admission form + member list (search by name/phone/code, status filter)
3. Billing automation job + Due/Overdue/Lapsed dashboard
4. Reminders (wa.me + email) + templates + logs
5. Renewal/rejoin flow + partial payments + receipts in PKR
6. UI revamp of shared components and all staff pages (see design system)
7. CSV import of the paper register
8. Biometric device adapter + attendance reports

## Design system — revamp to professional, not "AI-generated"
Current UI uses glassmorphism (`.glass`), `backdrop-blur`, `bg-gradient-*` (red/purple/blue), `rounded-2xl/3xl`, VS Code dark theme. Replace these, starting with `Frontend/app/globals.css` tokens and `components/ui/*`, so pages update through shared components.

**Remove**: gradients, glass/blur, glows, emojis in UI, oversized rounded cards, multi-color decorative icons, hero/marketing blocks inside the app, "Welcome back 👋" copy. (Public landing `app/page.tsx` + `HeroVideo` may keep a restrained marketing style.)

**Tokens** (CSS variables, light default + dark):
- Neutrals (zinc): bg #FAFAFA, surface #FFFFFF, border #E4E4E7, text #18181B, muted #71717A. Dark: bg #0A0A0B, surface #141416, border #27272A.
- One accent: deep green #15803D (replaces red #b91c1c). Semantic colors only for status: success #16A34A, warning #D97706, danger #DC2626.
- Radius 6px controls / 8px cards. Borders instead of shadows. 4px spacing grid.
- Font Inter (already loaded) or Geist; 14px base, 13px tables; `tabular-nums` for money, dates, IDs.

**Patterns**:
- Sidebar + top bar with global member search (Ctrl+K: name/phone/member code).
- Data-first pages: sortable, filterable, paginated tables with sticky header and row action menus.
- Small muted status badges: Active, Due Soon, Overdue, Lapsed, Frozen.
- Forms: single column, sectioned, label above input, inline validation, no placeholder-as-label.
- Every list: empty, skeleton loading, and error state (existing `Skeleton`, `Toast`, `ErrorBoundary`).
- Front-desk check-in and record-payment screens usable one-handed on a phone.
- Copy: short and plain ("Record payment", "Send reminder"). Dates `03 Dec 2026`.

## Quality bar
- Strict TS, no `any`. Validate with zod on the server; enforce role checks in middleware, not only in UI.
- Every money/status change writes to `audit_logs`.
- Before ending a phase: `npx tsc --noEmit` in both apps, then list manual test steps.