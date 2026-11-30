# AniMeal — Project Overview & Development Status

> **Tagline:** Better meals. Happier Tails.  
> **AI Assistant:** Mealie  
> **Live URL:** https://animeal-livid.vercel.app  
> **GitHub:** https://github.com/aleckxareign/Animeal.git  
> **Last Updated:** November 30, 2026

---

## 1. Project Summary

AniMeal is a web-based pet nutrition and care management platform designed for Filipino pet owners — primarily cat and dog owners. It helps users plan, record, monitor, and organize everyday pet care in one place: from daily feeding logs and calorie tracking to AI-powered food scanning, shared household coordination, and nearby vet discovery.

**AI Assistant:** Mealie speaks in approachable English and Taglish, with built-in toxicity guardrails and emergency PAWS hotline escalation (`(02) 8475-1688`).

---

## 2. Tech Stack (Current Production)

| Layer | Technology |
|---|---|
| **Frontend** | React 19 + TypeScript + Vite 8 |
| **Styling** | Tailwind CSS v4 + Lucide Icons |
| **Routing** | React Router 7 |
| **Backend** | Node.js + Express (`server/index.js`, port 3001) |
| **Database & Auth** | Supabase (PostgreSQL + RLS + Auth) |
| **AI** | Google Gemini 3.8 Flash (via Express proxy) |
| **State** | React Context (`AuthContext`, `AppContext`, `ToastContext`) |
| **Deployment** | Vercel (frontend) + Vercel Serverless (backend) |
| **Dev tooling** | `concurrently`, `npm run all` / `npm run dev:all` |

---

## 3. Environment Variables

```env
VITE_SUPABASE_URL=https://nhqluaqvjsrenkpywivm.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
VITE_GEMINI_API_KEY=AQ.Ab8RN6JYH3Pf...   # client-side fallback (dev only)
GEMINI_API_KEY=AQ.Ab8RN6JYH3Pf...         # server-side (Express proxy)
NODE_ENV=development
PORT=3001
VITE_GOOGLE_CLIENT_ID=                     # ⚠️ BLANK — needs real Google Client ID
```

> ⚠️ **`VITE_GOOGLE_CLIENT_ID` is blank in Vercel.** Google Sign-In currently falls back to Supabase OAuth redirect (shows `nhqluaqvjsrenkpywivm.supabase.co`). This is working but not ideal.

---

## 4. Supabase Project Configuration

| Setting | Value |
|---|---|
| **Project ref** | `nhqluaqvjsrenkpywivm` |
| **Email provider** | ✅ Enabled |
| **Confirm email** | ❌ Off |
| **Allow new signups** | ✅ On |
| **Google provider** | ✅ Configured (via Sign In / Providers) |
| **Attack Protection / Captcha** | ❌ OFF (user disabled) |
| **Anonymous sign-ins** | ❌ Off |

### Supabase Schema Tables
`profiles` · `pets` · `feeding_logs` · `foods` · `care_tasks` · `hydration_logs` · `weight_logs` · `household_members` · `chat_conversations` · `vets`

---

## 5. ✅ Already Implemented & Working

### 5.1 Authentication
- [x] Email/password **Sign In** with real error messages (captcha, invalid credentials, rate limit)
- [x] Email/password **Sign Up** with ghost-user detection (empty identities)
- [x] **Forgot Password** → real Supabase `resetPasswordForEmail()` (sends email)
- [x] **Set New Password modal** (password recovery flow in-app, `PASSWORD_RECOVERY` event)
- [x] **"Remember me"** — localStorage vs sessionStorage via custom `authStorage` adapter
- [x] **Google OAuth fallback** via Supabase redirect (works, shows `supabase.co` as origin)
- [x] **Demo login** (bypasses auth for quick preview)
- [x] **`getValidGoogleClientId()`** validator — rejects UUIDs, `...`, `XXXX` placeholders, falls back gracefully
- [x] Single Supabase client singleton (`src/lib/supabase.ts`)
- [x] Per-user localStorage isolation (`app-state-${userId}`, `app-state-demo`)
- [x] Auth state resets cleanly on logout / account switch (`AppProviderInner` with `key={userId}`)
- [x] `isPasswordRecovery` state + `ProtectedRoute` guard for recovery flow

### 5.2 Pages & Routes

| Route | Page | Status |
|---|---|---|
| `/login` | `LoginPage.tsx` | ✅ Full auth (email + Google + demo + recovery) |
| `/` | `HomePage.tsx` | ✅ Hero, TrustStrip, ToolShowcase, NearbyVets |
| `/meal-tracker` | `MealTrackerPage.tsx` | ✅ Pet onboarding, CalorieDashboard, PlateVisualization, FeedModal, FeedingHistory, QuickReminders |
| `/food-library` | `FoodLibraryPage.tsx` | ✅ Food cards, filters, compare modal, detail modal, quick log, custom food CRUD |
| `/food-scanner` | `FoodScannerPage.tsx` | ✅ AI OCR (Gemini), verdict card, extracted data editor, alternative suggestions |
| `/pet-wellness` | `PetWellnessPage.tsx` | ✅ Water tracker, weight logs/trends, care schedule |
| `/care-schedule` | `CareSchedulePage.tsx` | ✅ Recurring & one-time tasks |
| `/household` | `HouseholdPage.tsx` | ✅ Shared household UI |
| `/ask-mealie` | `AskMealiePage.tsx` | ✅ AI chat (Gemini 3.8 Flash), pet-aware context, severity indicators, Taglish |

### 5.3 Components & UI
- [x] **Navbar** — Explore Tools dropdown, mobile menu drawer, profile menu
- [x] **Profile Modal** — avatar upload, preset avatars, name edit
- [x] **Settings Modal**
- [x] **Help Center Modal**
- [x] **Pet Onboarding Modal** — species, breed, weight, age, neutered status
- [x] **Dark/light mode toggle** on login page
- [x] **Plate Visualization** — food group breakdown chart
- [x] **Feed Modal** — food picker, portion input, calorie calculation
- [x] **Feeding History** — today + previous days
- [x] **Compare Modal** — food comparison table
- [x] **Custom Food CRUD**
- [x] **Water Tracker** — daily intake, hydration goal
- [x] **Weight Tracker** — weight logs, trend detection
- [x] **NearbyVets** — Haversine distance calc, Google Maps routing

### 5.4 Backend & Services
- [x] Express server on port 3001 (`server/index.js`)
- [x] Gemini proxy `POST /api/ai/chat` and `POST /api/ai/scan` (Helmet, rate limiting)
- [x] RLS policies on all Supabase tables
- [x] Stored procedures for nutrition/hydration calculations
- [x] `npm run all` / `npm run dev:all` via `concurrently`

### 5.5 Calorie Engine
- [x] RER formula: $\text{RER} = 70 \times \text{weight}^{0.75}$
- [x] MER life-stage factors (kitten/puppy, adult neutered/intact, senior, weight loss)
- [x] Per-pet daily calorie target display
- [x] Remaining calorie tracking

---

## 6. 🔧 Needs Work / In Progress

### 6.1 🔴 Blockers (High Priority)

| Issue | Root Cause | Fix Needed |
|---|---|---|
| **Google Sign-In shows `supabase.co`** | `VITE_GOOGLE_CLIENT_ID` blank in Vercel + local `.env` | Add real Google Client ID (`649844422321-...apps.googleusercontent.com`) to Vercel env vars + `.env`, redeploy |
| **Google One Tap / GIS not working** | Missing Client ID + Google Cloud Console not fully configured | See Section 7 below |

### 6.2 🟡 Architecture Issues

- [ ] **Online-only violation:** `AppContext.tsx` still has 3-tier fallback (`Supabase → server/data/db.json → localStorage`). The spec says online-only. LocalStorage should only be used as UI state cache, not data fallback.
- [ ] **Client-side Gemini fallback:** `src/services/gemini.ts` and `AskMealiePage.tsx` have a `import.meta.env.DEV` gated direct Gemini call. The spec says never expose Gemini key in frontend. Must be removed.
- [ ] **`profiles` table sync:** Currently uses `user_metadata` only; `profiles` table auto-insert trigger needs verification.
- [ ] **`household_members` table:** Exists in schema SQL but invite-via-email flow is local UI only — needs Supabase CRUD wiring.
- [ ] **`chat_conversations` table:** Schema exists but is unused — chat history is not persisted.
- [ ] **Old `app-state` localStorage key:** Pre-isolation browsers may still have the old `app-state` key; migration helper not implemented.

### 6.3 🟡 Incomplete Features

- [ ] **Pet management page** — no dedicated `/my-pets` route (pet editing is embedded in meal tracker onboarding only)
- [ ] **Household member invite** via email — UI exists but no backend invite flow
- [ ] **Chat history persistence** — `chat_conversations` table in Supabase is unused
- [ ] **`PASSWORD_RECOVERY` Supabase event** — implemented in code but not fully tested end-to-end
- [ ] **Food Library → Supabase** — currently reads from local/mock data; needs to connect to `foods` table
- [ ] **Vet directory seeding** — `vets` table needs GPS coordinates seeded from SQL

### 6.4 🟠 Performance & Code Quality

- [ ] **Bundle size** — Vite warns about ~1.9MB JS bundle; needs code splitting (`React.lazy`, route-level chunking)
- [ ] **`react-hooks/preserve-manual-memoization`** ESLint warnings — partially resolved, may still exist in `AppContext.tsx`
- [ ] **`NearbyVets` real data** — currently uses hardcoded/static vet data; needs live data source

### 6.5 🔵 Future Features (Phase 3–4)

- [ ] PWA / offline mode
- [ ] Push notifications for care reminders
- [ ] Weekly wellness reports
- [ ] Pet-sitter mode
- [ ] Appointment / tele-vet integrations
- [ ] Wearable device integrations
- [ ] Expanded food database (more products, verified data)
- [ ] Multi-language support (Tagalog-first improvements)

---

## 7. Google Sign-In Fix Checklist

To make **Google Identity Services (One Tap)** work on `animeal-livid.vercel.app`:

```
Step 1 → Google Cloud Console → "Clients"
         Copy the FULL Client ID: 649844422321-dv7e2j3h6hpgsg8t2p8jj98t1418gl...apps.googleusercontent.com

Step 2 → Google Cloud Console → "Clients" → Edit OAuth 2.0 Client
         Add to "Authorized JavaScript origins":
           • https://animeal-livid.vercel.app
           • http://localhost:5173

Step 3 → Google Cloud Console → "Branding"
         Either:
           a) Remove app logo (bypasses domain verification for *.vercel.app), OR
           b) Verify domain ownership of animeal-livid.vercel.app

Step 4 → Google Cloud Console → "Audience"
         Either:
           a) Add test users (your team emails), OR
           b) Publish the app (make it public)

Step 5 → Vercel Dashboard → animeal-livid → Settings → Environment Variables
         Add: VITE_GOOGLE_CLIENT_ID = <full client ID from step 1>
         Redeploy

Step 6 → Local .env
         Add: VITE_GOOGLE_CLIENT_ID=<full client ID>
```

> After completing these steps, the Google Sign-In button will use One Tap / GIS and show `animeal-livid.vercel.app` instead of `nhqluaqvjsrenkpywivm.supabase.co`.

---

## 8. Known Auth Bugs Fixed (History)

| Bug | Root Cause | Fix Applied |
|---|---|---|
| Form resets after submit (no error shown) | `AuthContext` called `setLoading(true)` globally → `AppRoutes` unmounted `LoginPage` | Removed global loading from form submissions; only `initAuth()` useEffect uses loading |
| Email Sign-In/Up → `captcha_failed` | Supabase Attack Protection Captcha was ON | User disabled in Supabase Dashboard |
| Google Sign-In → `Error 401: invalid_client` | `VITE_GOOGLE_CLIENT_ID` was set to Supabase OAuth App UUID (`e6e19895-...`) | Added `getValidGoogleClientId()` validator; cleaned `.env` |
| Duplicate `VITE_GOOGLE_CLIENT_ID` in `.env` | Lines 10 and 12 both declared the env var | Cleaned to single comment + blank value |
| `AppContext` ESLint error: `setState in effect` | Called `setState(defaultState)` in `useEffect` body | Restructured to `AppProviderInner` with `key={userId}` |

---

## 9. Project File Map

```
Animeal/
├── src/
│   ├── context/
│   │   ├── AuthContext.tsx       # Auth state, signIn/signUp/signOut, password recovery
│   │   ├── AppContext.tsx        # App-wide state, per-user localStorage isolation
│   │   └── ToastContext.tsx      # Toast notifications
│   ├── lib/
│   │   └── supabase.ts           # Supabase client singleton, authStorage adapter
│   ├── services/
│   │   ├── supabase-auth.ts      # formatAuthError, signUp, resetPassword, onAuthStateChange
│   │   ├── supabase-db.ts        # DB CRUD operations
│   │   └── gemini.ts             # ⚠️ Client-side Gemini (dev fallback — to be removed)
│   ├── pages/
│   │   ├── LoginPage.tsx         # Full auth UI + recovery modal
│   │   ├── HomePage.tsx          # Landing page
│   │   ├── MealTrackerPage.tsx   # Core nutrition tracker
│   │   ├── FoodLibraryPage.tsx   # Food database browser
│   │   ├── FoodScannerPage.tsx   # AI food label scanner
│   │   ├── PetWellnessPage.tsx   # Health tracking
│   │   ├── CareSchedulePage.tsx  # Care task scheduler
│   │   ├── HouseholdPage.tsx     # Shared household
│   │   └── AskMealiePage.tsx     # AI chat
│   ├── routes/
│   │   ├── AppRoutes.tsx         # Route definitions
│   │   └── ProtectedRoute.tsx    # Auth guard + recovery guard
│   └── utils/
│       ├── calories.ts           # RER/MER calorie engine
│       └── storage.ts            # LocalStorage helpers
├── server/
│   └── index.js                  # Express proxy for Gemini API
├── supabase/
│   └── schema.sql                # Full DB schema + RLS + stored procedures
├── .env                          # Local env vars (not committed)
├── .env.example                  # Env template
├── IMPLEMENTATION_PLAN.md        # 8-phase engineering roadmap
├── AniMeal_Project_Overview.md   # This file
└── vercel.json                   # Vercel deployment config
```

---

## 10. Development Commands

```bash
# Start frontend + backend together
npm run all
# or
npm run dev:all

# Frontend only
npm run dev

# Backend only
npm run server

# Build for production
npm run build

# Lint
npm run lint
```

---

## 11. Development Priorities (What to Work On Next)

### 🔴 Immediate (Blockers)
1. **Google Sign-In** — Complete Section 7 checklist above
2. **Vercel redeploy** after `VITE_GOOGLE_CLIENT_ID` is set

### 🟡 Short-Term (Core Stability)
3. **Remove client-side Gemini fallback** from `src/services/gemini.ts` and `AskMealiePage.tsx`
4. **Wire `FoodLibraryPage` to Supabase `foods` table** (remove mock/local data)
5. **Wire `household_members` CRUD** to Supabase
6. **Persist chat history** to `chat_conversations` table
7. **Verify `profiles` trigger** auto-inserts on sign-up

### 🟠 Medium-Term (Quality)
8. **Code split the bundle** (route-level `React.lazy`) to reduce 1.9MB JS
9. **Add `/my-pets` dedicated route** for pet management
10. **End-to-end test** password recovery flow (`PASSWORD_RECOVERY` event)
11. **Seed `vets` table** with GPS coordinates

### 🔵 Long-Term (Features)
12. PWA support + push notifications
13. Weekly wellness reports
14. Household member invite via email
15. Expanded food database

---

*AniMeal — Better meals. Happier Tails. 🐾*
