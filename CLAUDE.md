# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Dastiyor (https://www.dastiyor.com) is an online services marketplace for Tajikistan where customers post tasks and service providers respond. The UI language is Russian (primary) and Tajik.

Two roles in the app: **CUSTOMER** and **PROVIDER**. Nothing in `apps/web` or `apps/mobile` reads `'ADMIN'` (still declared in `packages/types`), but one `ADMIN` row exists in the database on purpose: `admin@dastiyor.com`, the login for the separate dastiyor-admin repo, which admits only `role = 'ADMIN'`. Do not delete or demote it; exclude it from user counts.

## Monorepo Structure

```
apps/web/       # Next.js 16 App Router — the product AND the only backend
apps/mobile/    # Expo React Native app (iOS + Android)
packages/types/ # Shared API DTO types (@dastiyor/types)
tooling/tsconfig/
```

pnpm workspaces + Turborepo. Vercel builds from the repo root (`vercel.json` → `turbo build`, output `apps/web/.next`).

## Commands

```bash
# Root
pnpm dev / pnpm build / pnpm lint / pnpm test    # turbo, all apps

# Web
pnpm --filter @dastiyor/web dev                  # localhost:3000
pnpm --filter @dastiyor/web test                 # jest
pnpm --filter @dastiyor/web test lib/__tests__/auth.test.ts   # single file
pnpm --filter @dastiyor/web test -t "rejects expired"          # single test by name
pnpm --filter @dastiyor/web exec tsc --noEmit    # CI gate — run before declaring done
pnpm --filter @dastiyor/web lint

# Mobile
pnpm --filter @dastiyor/mobile dev               # expo start
pnpm --filter @dastiyor/mobile test
pnpm --filter @dastiyor/mobile exec tsc --noEmit

# Prisma (from apps/web/)
npx prisma generate      # also runs on postinstall
npx prisma migrate dev   # create + apply (dev)
npx prisma studio
npx prisma db seed
```

CI (`.github/workflows/`) runs `tsc --noEmit` → `lint` → `test:coverage` → `build` for web, and `tsc --noEmit` → `lint` → `test` for mobile. `tsc --noEmit` catches type regressions that `next build` alone lets through — it exists because one shipped to production. CI runs `test:coverage` for web: `app/api/` and `lib/` must stay at 100% of statements, branches, functions and lines (since 28 Nov 2026), so cover new server code in the same change. Pages and components have no threshold.

## Architecture

### Mobile and web share one backend

`apps/mobile` has no server of its own. It calls the same `apps/web/app/api/*` routes over HTTPS (`EXPO_PUBLIC_API_URL`, default `https://www.dastiyor.com`) via `apps/mobile/lib/api-client.ts`, authenticating with a **Bearer token** kept in `expo-secure-store`. The web app uses a **`token` cookie** against those same routes.

**Consequence: changing an API route changes both clients.** Response shapes are the contract in `packages/types`. Mobile-specific auth endpoints exist only for the OAuth handshake (`/api/auth/{google,apple}/mobile`, which take an access/identity token in the body instead of running a redirect flow).

### Auth

Cookie/Bearer JWT (jose HS256, 30 days — `SESSION_MAX_AGE`) signed in `lib/auth.ts`. Users carry a `tokenVersion` column; logout and password change bump it, so signature validity alone is not enough.

- **API routes** should use `requireAuth(request)` from `lib/require-auth.ts` — it handles Bearer *and* cookie, and calls `verifyJWTWithVersion` to reject revoked tokens. Use it for every new route; only `auth/logout` calls `verifyJWT` directly (a revoked token may still be logged out).
- **Dashboard layouts** (`app/customer/layout.tsx`, `app/provider/layout.tsx`) each do their own server-side check — read cookie, verify, load the user, compare `tokenVersion`, `redirect('/login')` on any failure. `middleware.ts` only sets the CSP and security headers; auth lives in the layout or the route.
- **OAuth** (`lib/oauth.ts`): matches on `googleId`/`appleId`, then falls back to matching by email and linking. The requested `role` (carried in the base64url OAuth `state` on web, in the POST body on mobile) is only honored when creating a brand-new user; an existing account keeps its stored role silently.
- **Login is by SMS code first** (web and mobile), password second. `verify-send` type `LOGIN`, then `POST /api/auth/login/code` (`lib/sms-login.ts`); the path stays under `/api/auth/login` so mobile does not read its 401 as an expired session. An account with `phoneVerified: true` wins (oldest first). Without one, a number held by exactly one non-admin account signs into it and the code sets `phoneVerified` (logged `PHONE_VERIFIED_BY_LOGIN`); several unverified accounts on a number get `PASSWORD_REQUIRED` (resetting the password by SMS code verifies the number; both reset steps find the account through `lib/phone-account.ts`), and password login answers `PASSWORD_NOT_SET` for a phone account without a password. On web, `/login?method=password` is the password form.
- **Returning after sign-in (web)**: `?redirect=` is honoured by login, signup, `/verify-phone` and both OAuth flows (carried in `state`). Read it only through `safeRedirect()` (`lib/safe-redirect.ts`). Guests fill in `/create-task` and are asked to sign in at "Publish" (or when adding a photo, since uploads need an account); the `task_draft` in localStorage carries the form across. On the way from that form (`?redirect=/create-task`), a phone number with no account asked for a login code goes on to customer signup with the number filled in (`lib/signup-handover.ts`, sessionStorage, never the URL). The app already sends a guest who presses Publish to sign-up; its "not registered" pop-up on sign-in carries the number to sign-up too (`apps/mobile/lib/signup-handover.ts`). The app does the same (`lib/task-draft.ts`, `lib/auth-return.ts`; sign-in screens leave through `leaveAuth()`).
- **SMS codes** (`lib/otp.ts`): a resend does not cancel earlier codes (a slow SMS must still work); the newest 3 stay valid for 10 minutes and using one spends all of them. Refusals are logged and audited as `OTP_REJECTED` with `expired`, `wrong_code` or `no_code`, never the code or full number. Check codes only through `consumeOtp()`.
- **Password and email are optional at signup.** Such an account has `password: null` and, without an email, a `@phone.dastiyor.local` placeholder; "forgot password" by phone is how it sets a password (needed to change the email).
- **Signup requires an SMS code**: `POST /api/auth/register` rejects a request without a phone and a valid `code` issued by `/api/auth/verify-send` (type `REGISTRATION`), and creates the user with `phoneVerified: true`. Not flag-gated. Web runs form → send-code → enter-code → role (since 2026-11-27, same as mobile; a `?type=` link skips the role step).
- **Mobile asks the role last** (client request, Nov 2026): form → SMS code → role. `verify-check` spends a REGISTRATION code and returns a 30-minute `ticket` (`lib/registration-ticket.ts`, its own key derived from `JWT_SECRET`, never valid as a session), which `register` takes in place of `code`. Google/Apple on mobile post with `deferRole: true` and no role; for a person with no account (`oauthAccountExists`) the route answers `{ roleRequired: true }` and creates nothing, and the app asks the role and posts again with the same token. Requests without `deferRole` (older app JS, web) keep the customer default, so web signup without a role sends Google/Apple through `/register?via=google|apple` to ask it first.
- **Phone gate** (`lib/phone-gate.ts`): Google/Apple accounts have no phone, so `mustVerifyPhoneFirst()` holds them on `/verify-phone` until they verify one — the OAuth callbacks and both dashboard layouts redirect there, and mobile obeys `phoneVerificationRequired` on `/api/auth/me` (guard in `apps/mobile/app/_layout.tsx`). Not flag-gated. Posting/responding returns the `PHONE_VERIFICATION_REQUIRED` code for those accounts always, and for any other unverified account only when `PHONE_VERIFICATION_ENABLED=true`.

### Database

PostgreSQL on Supabase — no local DB. `POSTGRES_PRISMA_URL` (pooled, runtime) and `POSTGRES_URL_NON_POOLING` (direct, migrations). CUIDs for ids, string enums for role/status.

18 models in `prisma/schema.prisma`. Beyond the obvious ones: `ActionLog` (audit trail, written via `lib/audit.ts`), `VerificationCode` (phone/email OTP), `DeviceToken` (Expo push) and `PushSubscription` (web push VAPID) — two separate delivery paths, `Report` (user reports), `Category`/`SystemSetting` (admin-configurable data with no admin UI to configure it).

### Services board

A provider lists up to 5 services (`ProviderService`, `lib/services.ts`), only in the categories on their profile, one per category and subcategory (`subcategory` is `''` until a picker exists). No phone numbers, links or messenger names (`lib/contact-details.ts`, duplicated in the app). `/professionals` (also `/services`) and the app's Services tab show one card per provider, best rated first (`lib/service-board.ts`, `/api/services`, `/api/services/nearby`); providers with no city appear in every city. Admin Block/Unblock is in dastiyor-admin → Services; a blocked service cannot be edited or deleted by its owner. A task that reads like an ad (`lib/service-ad.ts`) offers to become a service (`lib/become-pro.ts` in both apps).

### App push, reminders and rating

The app asks for push permission only after a useful action (publishing a task, responding, sending a message, a paid provider switching alerts on) through `enablePush()` (`lib/push-registration.ts`); sign-in and launch register silently. A titled, unpublished task draft schedules a local reminder 24 hours after the last edit, only if push is already allowed (`lib/draft-reminder.ts`). The store rating sheet is asked once, after a review of 4+ stars (`lib/store-review.ts`).

### Over-the-air update screen (app)

expo-updates checks and downloads at launch by itself; `components/AppUpdate.tsx` (logic in `lib/app-update.ts`) follows it through `useUpdates()`, so do not add a second check at launch. An update found within 3 seconds of launch shows the blue update screen for at most 5 seconds and restarts into it, unless the person has touched the screen or came from a link or notification. After that the app restarts only from the "Update ready" banner, shown only on the tabs so a restart cannot lose a form or message. Coming back to the app checks again at most every 30 minutes. The last update restarted for is remembered, so one that crashes is not restarted into at every launch. Nothing of this runs in development builds; test it in a release build.

### i18n and canonical data

Locales: `ru` (default) and `tj`, selected by the `dastiyor_locale` cookie. Client components use `useTranslation()` from `lib/i18n`; server components use `getServerTranslation()` from `lib/i18n/server.ts`.

Categories, cities and budget labels are stored, filtered and sent to the API as **canonical Russian strings** (served by `/api/config`). `lib/i18n/terms.ts` translates them **for display only** — never send the translated value back. That file is duplicated at `apps/mobile/lib/terms.ts` and the two must be edited together. A category with no `terms.ts` entry falls through to its Russian name rather than rendering blank, so admin-added categories are safe in Tajik.

API **error** strings are the same story in reverse: every `error:` in `app/api/**` is a Russian literal, and the clients translate it at display time keyed by that Russian text — `apps/web/lib/i18n/api-errors.ts` (tj) and `apps/mobile/lib/serverErrors.ts` (en + tj), which share a Tajik column and must be edited together. Reword a server error and you must update the key; `apps/mobile/lib/__tests__/serverErrors.test.ts` fails when a key no longer appears in the route source. Unknown text falls through untranslated.

### Categories are admin-managed

Categories live in the `Category` table, edited from the separate **dastiyor-admin** repo (`~/Projects/Dastiyor/dastiyor-admin`), which points at this same database. `lib/categories.ts` → `getCategories()` reads that table and falls back to the static list in `lib/config-fallback.ts` when it is empty or unreachable.

**Both the picker (`/api/config`) and the task-creation allow-list (`POST /api/tasks`) must call `getCategories()`** — if they diverge, the form offers a category the API then rejects with 400. `getCategories()` imports Prisma, so client components read `/api/config` and use `CATEGORIES` from `lib/config-fallback.ts` as their first-paint value; never import the route module from a client component.

### Company contact details are admin-managed

The footer's Contacts column comes from `SystemSetting['company']`, a JSON blob written by dastiyor-admin (Settings → Company). `lib/company.ts` → `getCompany()` reads it and merges over `lib/company-defaults.ts`, per key so a field cleared in the panel stays cleared. `app/layout.tsx` reads it server-side and passes it to `<Footer company={...} />` — do not fetch it from the client, the footer is on every public page. Seed with `prisma/seed-company.ts`.

That admin page has text fields only; there is no logo or favicon field to read.

Cities have no table and stay static in `lib/config-fallback.ts`. Seed a fresh database with `prisma/seed-categories.ts`. `/api/config` is not cached on the server (it answers per platform) and mobile caches it for 10 minutes, so a newly added category can take about 10 minutes to appear.

### SEO and public claims

The canonical host is `https://www.dastiyor.com` (`lib/site-url.ts`, used by the sitemap and robots). Each indexable page sets its own relative `alternates.canonical`; never put one in the root layout, every page would inherit it. Marketing copy states only what the product does: no ranking, user-count, document-check or payment-protection claims. Support hours are daily 9:00–22:00 Dushanbe time, as the Help and Safety pages say. Users must be 18 or older (Terms and Privacy; owner's decision 28 Nov 2026), so store age ratings should say so too. The footer names "Dastiyor", not a company form. The "Verified provider" badge (`User.isVerified`) is granted by hand in the admin panel; nothing checks documents, so no copy may claim it does. The home page shows real open tasks or no task section.

`/tasks` renders page 1 on the server through `lib/task-feed.ts`, which `GET /api/tasks` also uses (the mobile app reads that response). Long page text in two languages lives in `lib/i18n/pages/`; Terms and Privacy are still Russian only and need a human legal translation. The `/mobile-app` screenshots in `public/app/` are cropped from the App Store listing.

### Before hydration

On a slow phone the server-rendered page is visible for seconds before React attaches, and people use it. Three rules, each pinned by `e2e/smoke/before-hydration.spec.ts`:

- A form that is in the server-rendered HTML takes `method="post"` and disables its submit button with `useHydrated()` (`lib/useHydrated.ts`). Without a handler the browser submits natively as a GET, and the fields — the login password — land in the URL.
- A controlled input that is in the server-rendered HTML passes a ref to `useAdoptTypedValue()`. Text typed or autofilled before hydration stays in the field but never reaches state, so the field looks filled in while validation and submit see it empty.
- The language switcher is a link to `GET /api/locale?set=<locale>` (sets the cookie, redirects back to the referring page), upgraded to an in-place switch on click. Keep it a link.

### Paid-plan features

Promotions and BUSINESS category pins (`lib/promotions.ts`, `ProfilePromotion`), new-task alerts (`lib/task-alerts.ts`, `TaskAlert`, `User.taskAlertsEnabled`; paid only, and the alert switch deliberately shows no description on FREE, client decision 28 Nov 2026), recommended providers on a customer's open task (`lib/recommended-providers.ts`), and provider analytics (`lib/provider-analytics.ts`, profile views in `ProfileView`, recorded by `lib/profile-views.ts`). Ranking lives in `lib/professionals.ts`: pinned in the searched category, then promoted, then plan tier.

**Production builds migrate the database.** `vercel.json` runs `migrate:vercel` (in `apps/web/package.json`) before `turbo build`: `prisma migrate deploy` when `VERCEL_ENV=production`, nothing on previews. If it fails, the build fails and the previous deployment stays live. These features read their tables on hot paths, including the public directory that live iOS calls, and `User` queries without a `select` read `taskAlertsEnabled`, so code must never run ahead of its migration. The old deployment keeps serving while the new one builds (and stays if the build fails after migrating), so each migration must also work with the code already live: add first, drop or rename in a later release. Pushing to `main` therefore changes the production schema, so review the SQL before pushing. `.github/workflows/migrations.yml` (run by hand) shows what production lacks.

### Feature flags

`lib/features.ts` gates subscriptions/paid plans via `NEXT_PUBLIC_SUBSCRIPTIONS_ENABLED` and `SUBSCRIPTION_GATE_ENABLED`; `MOBILE_PURCHASE_ENABLED` (read by `/api/config` and `lib/professionals.ts`) turns on the app's plans screen and the tier badges/ranking on its own.

State as of November 2026: **plans are sold only in the iPhone app** (iOS 1.2.0, approved and live 2026-11-12) — `MOBILE_PURCHASE_ENABLED=true` on Vercel. Website checkout stays off (`NEXT_PUBLIC_SUBSCRIPTIONS_ENABLED` unset) until the client's SmartPay login arrives, and Android cannot sell (Google allows no merchant account from Tajikistan). Android shows a "Тарифы" row that opens the plans screen in info-only mode (comparison table, no price, button, payment rules or word on where to buy) and shows a plan bought on the website or iPhone; never add a price, link or "buy on dastiyor.com" there — Google treats it as steering to an outside payment, and Apple has the same rule. For the same reason the renewal reminder only states the end date in the in-app notification and push; the call to renew goes by email (`sendPlanEndingEmail`). `storeKey()` in `apps/mobile/lib/purchases.ts` returns nothing when RevenueCat's native module is missing (store builds before 1.2.0 get current JS by OTA without it), so those builds get the info-only screen. The response limit stays off (`SUBSCRIPTION_GATE_ENABLED=false`) until every platform can pay, so the mobile plan text and App Store descriptions sell the badge, visibility, highlight, promotions, pinning, alerts and analytics, not response counts (the app's comparison table is `apps/mobile/components/PlanComparison.tsx`; keep it in step with `lib/plans.ts`, `lib/task-alerts.ts` and `lib/provider-analytics.ts`); when the limit goes on, restore those lines in `apps/mobile/lib/i18n.ts` and in App Store Connect. Subscription code, routes and the SmartPay integration are all live; don't delete them as dead code.

Plans are FREE / PRO / PRO+ / BUSINESS, defined once in `lib/plans.ts` (ids `pro`, `pro_plus`, `business`; prices, limits, badge text, feature-list i18n keys). Rows from before November 2026 may still say `basic`/`standard`/`premium`; `normalizePlan()` reads them as PRO/PRO+/BUSINESS, and checkout accepts only the new ids. `SUBSCRIPTION_GATE_ENABLED` switches on the monthly response limit (`lib/response-allowance.ts`: 30-day periods from a paid plan's start, the Dushanbe calendar month on FREE). Store products are `dastiyor_<plan>_<period>` with RevenueCat entitlements named after the plan ids. The daily cron reminds web (SmartPay) subscribers to renew 2–3 days before the end, because SmartPay plans do not renew by themselves.

**Admin sales switches** (`lib/subscription-sales.ts`, `SystemSetting['subscriptions']`, dastiyor-admin → Subscriptions): one for the iPhone app (`iosSalesEnabled`), one for the website and Android (`webAndroidSalesEnabled`); an old `salesEnabled` row speaks for both. Only `false` does anything, and it never switches sales on past the env flags. `/api/config` answers per caller (`lib/client-platform.ts`: the app's `X-App-Platform`, else React Native's User-Agent), so it must stay uncached; off reports both flags off there (the app hides buying), and web checkout refuses when the website switch is off. The response limit applies only while both are on. Paid users keep badges, ranking and features, so don't add them to `tiersLive()`. They cannot cancel App Store subscriptions; keep the iPhone one on during App Store review. While off, the app's plans screen is hidden; on iPhone the profile's plan card keeps Restore and Manage for people who already pay (`CurrentPlanCard`). The website shows a running plan on `/provider/profile` (`PlanSummary`), whatever the switches say.

### Key libraries

- `lib/require-auth.ts`, `lib/auth.ts` — auth (above)
- `lib/prisma.ts` — Prisma singleton
- `lib/validation.ts` — input sanitization, XSS and spam checks
- `lib/rate-limit.ts` — Upstash Redis rate limiter with an in-memory fallback when `UPSTASH_REDIS_REST_URL`/`KV_REST_API_URL` is unset. **Only the Redis path enforces limits across serverless instances** — in-memory is a dev/CI convenience, not production protection. Presets in `RATE_LIMITS`.
- `lib/audit.ts` — writes `ActionLog`; called fire-and-forget
- `lib/notifications/` — Brevo email + SMS; `lib/payom-sms.ts` takes +992 SMS when `PAYOM_API_HOST`/`PAYOM_API_TOKEN` are set (Brevo otherwise); `lib/web-push.ts` for VAPID push
- `lib/payments/smartpay.ts` — SmartPay TJ merchant API (`SMARTPAY_API_KEY`, `SMARTPAY_WEBHOOK_SECRET`; webhook set up in the SmartPay dashboard, amounts in dirams). Falls back to a dev simulator when the key is absent, except in production, where checkout fails instead
- `lib/i18n/`, `lib/features.ts`, `lib/phone-gate.ts` — above

### Styling

CSS Modules (`*.module.css`) + inline styles. No Tailwind. Font: Manrope. Icons: `lucide-react`.

### Testing

Jest + React Testing Library, tests in `__tests__/` next to the source. `jest.setup.js` globally stubs Prisma, `lib/audit`, `lib/i18n/context`, `jose` and `next/navigation`; a test of the real module calls `jest.unmock`. `jest.config.js` un-ignores ESM packages (`jose`, `@upstash/*`) through a pnpm-aware `transformIgnorePatterns`, and maps `@upstash/*` to hand-written mocks in `__mocks__/`. Mobile uses `jest-expo` with `@testing-library/react-native`.

### E2E (Playwright)

`apps/web/e2e/`, config in `apps/web/playwright.config.ts`. Not in CI. Playwright starts its own server on port 3200 with `SMS_TEST_PHONE`/`SMS_TEST_CODE` set and the Brevo/Payom keys blanked, so no run can send a real SMS or email.

```bash
pnpm --filter @dastiyor/web test:e2e        # smoke, read-only, in Chromium, Firefox and WebKit: against the database in .env
pnpm --filter @dastiyor/web test:e2e:all    # + flows (signup, sessions, task lifecycle, rules, account), on a local Postgres
E2E_ALLOW_WRITES=1 pnpm --filter @dastiyor/web exec playwright test e2e/flows/signup.spec.ts   # one flow file
```

- **Three browsers, smoke only.** `smoke`, `smoke-firefox` and `smoke-safari` run the same files; `smoke-mobile` (Pixel 7) and `smoke-iphone` run `responsive.spec.ts`. A new machine needs `pnpm --filter @dastiyor/web exec playwright install` once. The flows run in Chromium only — they share one SMS test number and one database, so they cannot run in three browsers side by side. `--project=smoke` narrows a run to one browser.
- **`e2e/smoke/` never writes.** Every request in it is one the server rejects before touching the database or sending anything. Keep it that way — it is what runs against the shared Supabase database.
- **`e2e/flows/` writes**, so it only exists as a project when `E2E_ALLOW_WRITES=1`. That flag also moves the whole run onto a throwaway Postgres: `e2e/support/start-server.mjs` (the `webServer` command) starts `embedded-postgres` on port 54329, applies `prisma/migrations`, then runs `next dev` against it. The data directory is `node_modules/.cache/e2e-postgres`, wiped at the start of every run. `loadE2EEnv()` in `e2e/support/env.ts` decides this and hands the same URL to the tests' own Prisma client.
- `apps/web/.env.e2e` (gitignored) with its own `POSTGRES_PRISMA_URL` / `POSTGRES_URL_NON_POOLING` replaces the local Postgres. `E2E_SHARED_DB=1` runs the flows on the `.env` database on purpose — test tasks are then visible in the live feed, web and mobile, until teardown.
- The `@embedded-postgres/*` platform packages need their install script; they are listed in `pnpm.onlyBuiltDependencies` in the root `package.json`. Postgres will not start without it.
- A new migration is exercised from scratch by every `test:e2e:all` run, so one that only applies on top of existing data fails there first.
- **Google and Apple are stand-ins on a writing run.** The OAuth routes call the providers from the server at fixed URLs, so the server is started with `NODE_OPTIONS=--require e2e/support/fake-providers.js`, which answers Google's token/userinfo endpoints and Apple's signing-keys URL and passes everything else through. `e2e/support/providers.ts` makes the matching tokens (`googleToken()`, `appleIdToken()`). Nothing in `app/` or `lib/` knows about it. The real consent screens are not covered.
- A writing run also pins the launch configuration (`WRITE_RUN_ENV` in `e2e/support/env.ts`): subscriptions off, response gate off, test SmartPay and cron secrets. Paid-plan purchase is therefore tested as *closed*; the webhook and the expiry cron are tested directly.
- `e2e/flows/mobile-api.spec.ts` walks the mobile app's journey over Bearer tokens (`mobileSession()`). The native screens are not driven by anything.
- Test accounts are created with `createUser()` in `e2e/support/db.ts`, always under `@e2e.dastiyor.test`. `purgeE2EData()` deletes by that email domain and nothing else; do not widen it to match on phone or name.
- Each test sends its own `x-forwarded-for` (`e2e/support/test.ts`) so the in-memory rate limiter does not make tests fail each other. Use `open()` from the same file before typing into a form: input typed before hydration is discarded.
- Selectors are the Russian UI strings and the `id`s on the auth forms. Rewording a label or an API error in `ru.json` / `app/api/**` can fail a spec.

### External services

Supabase (required). Optional, each degrading gracefully when unset: Brevo (email/SMS), Payom.tj (SMS to +992), SmartPay TJ (payments), Upstash Redis (rate limiting), Vercel Blob (uploads), VAPID web push, Sentry (below), PostHog (mobile via `EXPO_PUBLIC_POSTHOG_KEY` on EAS; web via `NEXT_PUBLIC_POSTHOG_KEY`, proxied through `/ingest`). One Vercel cron: `/api/cron/expire-subscriptions` daily at 02:00. The team is on Vercel Hobby (daily crons only), so `/api/cron/send-task-alerts`, which sends PRO's new-task alerts 15 minutes late, is called every 5 minutes by `.github/workflows/task-alerts.yml` with the `CRON_SECRET` repo secret. GitHub runs scheduled workflows only from `main`, and very late: 13–28 Nov 2026 it ran about every 7 hours, and PRO alerts older than 2 hours are dropped. Replace it with an Upstash QStash schedule (owner's choice, 28 Nov 2026; needs their sign-in; the route takes `GET` with `Authorization: Bearer <CRON_SECRET>`, QStash sends `POST` unless told otherwise), or on Vercel Pro a `vercel.json` cron, then delete the workflow.

**Sentry** (org `dastiyor-3a`). Web: project `javascript-nextjs`, started by `instrumentation.ts` (server, edge) and `instrumentation-client.ts` (browser); it reports only when `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` are set on Vercel. Errors only, no tracing or replay. On the server every `console.error` is reported. `lib/sentry-options.ts` strips users, cookies, headers, bodies, query strings, phones, emails and tokens; keep personal data out of error text anyway (names and task text are not detected). Source maps upload only when the build has a `SENTRY_AUTH_TOKEN` for that org. Mobile: project `react-native` (since 29 Nov 2026; builds and OTAs made before then report to the old `dastiyor` org, which we cannot open). The `SENTRY_AUTH_TOKEN` saved on EAS predates the move: create an org token in `dastiyor-3a` before removing `SENTRY_DISABLE_AUTO_UPLOAD` or running `pnpm sourcemaps`.

**PostHog data warehouse.** PostHog syncs the `analytics` schema daily (views over User/Task/Response/Payment/Subscription/SourcingRequest with no email, phone or message text) through the read-only `posthog_ro` role, which can read only those views. Synced tables are named `postgres.dastiyor.<view>` with **snake_case** columns (`created_at`, `task_id`); a view with no rows gets no table until it has one, so a query on it errors "Unknown table" until then. Setup SQL and the dashboard queries live in `docs/analytics/posthog.sql`. posthog-js ignores automated browsers (`navigator.webdriver`), so verify web events from a real browser, not Playwright/DevTools.

**Server events.** The RevenueCat webhook sends `subscription_renewed` and `subscription_cancelled` (auto-renew switched off) through `lib/subscription-events.ts`, with `NEXT_PUBLIC_POSTHOG_KEY`; sandbox events are skipped. The app sends `install_attributed` (Android install referrer) and `deep_link_opened` (utm links; only the `dastiyor://` scheme opens the app).

**Web events.** `lib/analytics.ts` sends the app's event names with `platform: 'web'`; keep names and properties in step with `apps/mobile/lib/analytics.ts` (both send `task_create_validation_failed` with the same rule names). Google/Apple web sign-ins are recorded through the `auth_event` cookie the callback sets (`lib/oauth-response.ts` → `components/Analytics.tsx`).

### Mobile release builds

- Android release builds run R8 code + resource shrinking (`expo-build-properties` in `app.json`). A new native library that uses reflection may need ProGuard keep rules; test a release build, not just dev.
- `plugins/withSceneDelegate.js` moves iOS to the UIScene lifecycle (an app built with Xcode 27 traps at launch without it) and forwards links to the AppDelegate. The first store build with it needs a device check of cold-start links, Google and Apple sign-in, notification taps and purchases.
- `patches/react-native-screens@4.16.0.patch` also removes the iOS 26 glass circle behind the header back arrow. It is native, so only store builds from iOS 1.3.0 (36) have it.
- `ios/` and `android/` are generated (CNG) and git-ignored. Run `eas-cli` from `apps/mobile`, never the repo root (it writes stray `eas.json`/`app.json` there).
- A local release build needs `ANDROID_HOME=$HOME/Library/Android/sdk` and `SENTRY_DISABLE_AUTO_UPLOAD=true` (no Sentry auth token locally): `npx expo prebuild --platform android --clean`, then `./gradlew :app:assembleRelease` in `android/`.
- Gradle needs Java 17: `JAVA_HOME=/opt/homebrew/opt/openjdk@17` (Android Studio's bundled Java 25 fails).
- **OTA runtimes follow the app version** (`runtimeVersion.policy: appVersion`). Builds in use: iOS and Android 1.3.0 (on both stores; iOS since 1 Dec 2026), iOS 1.2.2, 1.2.1, 1.2.0 and 1.1.1, Android 1.2.2, iOS + Android 1.1.0. Android 1.3.0 is uploaded by hand in Play Console (no `google-service-account.json` here, so `eas submit` cannot upload Android). A JS-only change must be published to each runtime in use with `eas update --branch production --environment production`: set `app.json` `version` to each in turn (`1.3.0` and `1.2.2` with `--platform all`, `1.2.1`, `1.2.0` and `1.1.1` with `--platform ios`, `1.1.0` with `--platform all`) and `git checkout app.json` afterwards. A change that adds a native module needs a store build, not an OTA.
- **Current JS runs on builds without the newer native modules.** `expo-store-review` is in the source but not in any build made before 29 Nov 2026 (`expo-application` was already in them). Check `hasNativeModule()` (`lib/optional-native.ts`) or `NativeModules` before requiring such a package: Metro reports a package that throws on load as fatal, even inside try/catch.
- **Sentry source maps for OTAs** are not uploaded by `eas update`. After *each* update (the next one overwrites `dist`), run `SENTRY_AUTH_TOKEN=… pnpm sourcemaps` from `apps/mobile`. `metro.config.js` uses `getSentryExpoConfig` for the debug IDs. Store builds upload nothing while the EAS variable `SENTRY_DISABLE_AUTO_UPLOAD=true` is set in the production environment.
- **Session replay** is off, and its recorder package (`@posthog/react-native-plugin`) is not installed; see "Code, when asked" to turn it on. Inputs and images are masked; wrap any new `Text` showing a phone, code, email or message in `<MaskView>`.
- **Android push needs Firebase** (project `dastiyor`, number 879800960695, the same one as Google sign-in; never delete it). `apps/mobile/app.config.js` adds `google-services.json` from the EAS file variable `GOOGLE_SERVICES_JSON` (production environment only; the `apk` profile inherits it) or a git-ignored local copy. The FCM V1 key is in the EAS Android credentials.

### App Store review (subscriptions)

The iOS subscriptions (group "Dastiyor Provider Plans": `dastiyor_pro_monthly`, `dastiyor_pro_plus_monthly`, `dastiyor_business_monthly`, sold through RevenueCat) were rejected twice before approval. Keep these in place for every future version:

- **Terms of Use link in the App Store description, in every localization** (guideline 3.1.2). The Russian description ends with links to `https://www.dastiyor.com/terms` and `/privacy`; a new localization needs them too.
- **Subscription availability must cover the storefronts where the app is sold.** Apple reviews in a sandbox outside Tajikistan; a Tajikistan-only subscription loads no products there, and review fails with 2.1(b) "cannot locate the In-App Purchases". All three are available in all 175 countries.
- **The plans are provider-only** (Profile → Подписка shows only for `PROVIDER`, with both config switches on and `EXPO_PUBLIC_REVENUECAT_IOS_KEY` in the build). The review sign-in is the customer demo account, so the top of the App Review notes must say: log in with the PROVIDER demo account → Profile → Подписка.
- A new subscription goes to review together with an app version. After a rejection, click **Update Review** on the version page first; only then is **Resubmit to App Review** enabled.

## Still open (website review)

From "Dastiyor website issues for development" (25 Nov 2026). State as of 27 Nov 2026, after commit `ec9f6eb`. Item numbers in brackets are the PDF's section and item. Delete a line when it is done.

**Not yet verified on production**
- A real SMS signup and login: request a code, resend, enter the first code.
- Rejected SMS codes: read the `OTP_REJECTED` reasons in the action log after a few days (4.7).

**Needs the user or the client**
- Telegram or WhatsApp support handle; support is still an email link (4.12).
- Human legal translation of Terms and Privacy; both are Russian only.
- Native-speaker proofreading of the new Tajik: `auth.newNumberSignUp` in `tj.json`, the website calendar (`calendar.*` in `tj.json`, names in `lib/calendar.ts`), `lib/i18n/pages/`, task templates, home page, `/mobile-app`, the Help and Safety payment and password answers, the app's `legal.consent*`, `changePassword.noPassword`, `switchRole.hiddenProfile`, `deleteAccount*` and `common.copy*` strings, `/sourcing`, the admin panel's `subscriptions.sales` strings, and the app's `draftReminder` strings, `apps/mobile/locales/tg.json`, the Services board (`services`, `header.services` and `adWarning` in `tj.json`, `services` and `adWarning` in the app's `lib/i18n.ts`, `services` in the admin panel's `tg.json`), the app's `appUpdate` strings, and the store screenshot captions (`apps/mobile/goldie/tj/goldie.config.ts`).
- Confirm support is staffed daily 9:00–22:00, as the site says.
- Cancel the ad-like task "Сантехник" in the admin panel if still open (it showed on the home page).
- Services board: the website and admin panel were deployed on 15 Dec 2026; the app update (commit `e82dcff`) was published to all six runtimes on 16 Dec 2026. It was checked before publishing on a real iPhone and an Android emulator, not a real Android phone or the older store builds; Sentry source maps were not uploaded. The `analytics.services` view was created and added as a PostHog sync source (full refresh) on 16 Dec 2026; its table appears once the first service exists. (Checked 16 Dec 2026: `ProviderService` matches `User`, RLS off and no Data API access, as for every table in `public`.)
- Resubmit `https://www.dastiyor.com/sitemap.xml` in Google Search Console.
- Local hero photo (2.5); Russian and Tajik store listings (5.2); ad campaign comparison (3.4); UTM links (6.5); team accounts in the PostHog test cohort (6.6).

**Code, when asked**
- When website checkout turns on, update the payment answers in `lib/i18n/pages/help.ts` and `safety.ts`; they say plans are bought in the iPhone app.
- `robots.txt` disallows `/provider/`, so public specialist profiles are not crawlable.
- Guests still sign in before writing a response (rest of 1.2).
- Website analytics for specialist selected, job done and review left (the app sends these and purchases) (6.4).
- Session replay in the app (6.1): not wanted for now (user, 28 Nov 2026). The website disables it in `lib/analytics.ts` (29 Nov 2026), although the PostHog project setting is on. The options and masking are in the code; the recorder package was removed. To turn it on later: update the privacy policy and store privacy answers, `npx expo install @posthog/react-native-plugin` (check it suits the installed `posthog-react-native`), test a store build with it (Android release build too, for R8), set `EXPO_PUBLIC_POSTHOG_REPLAY=true` on EAS, enable replay in the PostHog project, and check recordings for unmasked personal data (names and task text are not masked).
- `/mobile-app` screenshots show the app in Tajik; make Russian ones with `apps/mobile/goldie`.
- Low priority: login state across tabs (4.8), loading states (4.9), Instagram in-app browser errors (4.10, read the error in PostHog first), banner at 360 px (4.14), menu opening `/mobile-app` (4.15), header rage clicks (4.16), category + city SEO pages (rest of 4.1).
