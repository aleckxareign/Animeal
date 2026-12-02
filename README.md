<p align="center">
  <img src="public/Logo-Animeal.png" alt="AniMeal Logo" width="180" />
</p>

<h1 align="center">Animeal 🐾</h1>

<p align="center">
  <strong>Better meals. Happier tails.</strong><br />
  An AI-powered, data-driven pet nutrition and wellness platform designed specifically for Filipino pet parents.
</p>

---

## Overview

**Animeal** eliminates guesswork in daily pet care by providing scientific Resting Energy Requirement (RER) calorie calculations, localized Philippine pet food price-per-calorie comparisons, multimodal AI food label scanning, collaborative multi-caregiver feeding coordination ("Napakain ko na!"), and an interactive 24/7 veterinary clinic finder across the Philippines.

Accompanied by **Mealie**, a bilingual (English & Taglish) AI pet care assistant powered by Google Gemini, Animeal provides reliable, veterinary-grounded advice for dogs and cats at every life stage.

---

## Key Features

| Module | Core Capabilities |
|---|---|
| 🐾 **Pet Profile & RER Calorie Targets** | Scientific calorie estimation using veterinary standard $RER = 70 \times (\text{weight in kg})^{0.75}$ with multipliers for life stages (puppy/kitten, adult, senior), neuter status, dietary preferences, custom avatars, and preferred/avoided foods. |
| 🍲 **Meal Tracker & Duplicate Prevention** | Log meals with automatic portion calculation, nutrient breakdown (protein, fat, fiber), custom SVG daily calorie progress rings, and one-tap undo to prevent duplicate feedings across family members. |
| 🥫 **Philippine Pet Food Library** | Curated catalog of locally available brands (Pedigree, Whiskas, Aozi, Royal Canin, Special Cat, Vitality, etc.) with price-per-calorie ($\text{₱}/\text{kcal}$) metrics, side-by-side comparison, custom foods, and AAFCO compliance checks. |
| 📷 **AI Food Label Scanner** | Hybrid pipeline combining local browser OCR via [Tesseract.js](https://tesseract.projectnaptha.com/) + deterministic nutrition regex parsing (`src/utils/ocr-parser.ts`) with server-side Google Gemini text analysis (`/api/ai/analyze-text`) and automatic Gemini Vision fallback (`/api/ai/scan`). Includes a strict readable-label gate (front-of-pack/blur/crop recovery), unit normalization, AAFCO Modified Atwater calorie estimation, and Dry-Matter Basis (DMB) wet/dry scoring. |
| 💧 **Hydration & Weight Monitoring** | Climate-calibrated daily water intake targets (~50 ml/kg) and historical weight progression tracking with interactive custom SVG trend charts. |
| 📅 **Care Schedule & Reminders** | Recurring schedules and reminders for vaccinations, deworming, medication, grooming, exercise, and vet appointments. |
| 👥 **Care Network (Shared Pet Care Management)** | Shared pet care workspaces where family members and caregivers connect via invitation codes, manage role-based permissions (`Network Owner`, `Member (Care Access)`, `Family Member`), log meals, water, and weight, and stay synced in real time. |
| 💬 **Ask Mealie AI (Text + Voice)** | Streaming bilingual (English & Taglish) pet nutrition & care assistant powered by server-side Google Gemini (`/api/ai/chat`) with live voice input (Web Speech API + Gemini audio transcription via `/api/ai/transcribe`), strict toxic-food/PAWS emergency guardrails, and an offline Taglish rule-based fallback engine. |
| 🏥 **Nearest Vet Finder** | Live interactive [Leaflet](https://leafletjs.com/) map (OpenStreetMap & CARTO tiles) with GPS proximity, Nominatim location search, Haversine distance sorting, and 24/7 Philippine veterinary clinic directory. |

---

## Tech Stack

### Frontend & UI
- **Framework & Build:** [React 19](https://react.dev) (`react`, `react-dom`), [TypeScript 6](https://www.typescriptlang.org), [Vite 8](https://vite.dev) (`@vitejs/plugin-react`)
- **Routing & State:** [React Router 7](https://reactrouter.com) (`react-router-dom`), React Context (`AppContext`, `AuthContext`, `ThemeContext`, `ToastContext`)
- **Styling & Components:** [Tailwind CSS 4](https://tailwindcss.com) (`@tailwindcss/vite`, `tw-animate-css`), [Base UI](https://base-ui.com/) (`@base-ui/react`), [shadcn/ui](https://ui.shadcn.com/) (`shadcn`, `class-variance-authority`, `cn`)
- **Icons, Typography & Visualizations:** [Lucide React](https://lucide.dev) (`lucide-react`), [React Icons](https://react-icons.github.io/react-icons/) (`react-icons`), [Geist Variable Font](https://vercel.com/font) (`@fontsource-variable/geist`), and custom responsive SVG charts/gauges (calorie rings, hydration bars, weight history graphs)
- **Maps & Geolocation:** [Leaflet](https://leafletjs.com/) (`leaflet`) with OpenStreetMap / CARTO tiles, [OpenStreetMap Nominatim](https://nominatim.org) geocoding, and custom Haversine distance calculation

### Backend & Deployment Architecture
- **Production (Vercel):** Static SPA build (`dist/`) paired with **Vercel Serverless Functions** in `api/ai/` (`chat.js`, `scan.js`, `analyze-text.js`, `transcribe.js`) routed cleanly via `vercel.json` (`/((?!api/).*)` SPA rewrite)
- **Local / Self-Hosted Server:** [Express 5](https://expressjs.com) (`server/index.js`) with [Helmet](https://helmetjs.github.io/) security headers, strict CORS (`cors`), rate limiting (`express-rate-limit`), environment loading (`dotenv`), and local JSON persistence (`server/data/db.json`)
- **Shared AI Proxy Layer:** `server/gemini-proxy.js` powers both the Express server and the Vercel Serverless Functions with zero duplication

### Database, Auth, Storage & Invites
- **Database & RLS:** [Supabase](https://supabase.com) (`@supabase/supabase-js`) PostgreSQL with Row Level Security (`supabase/schema.sql`, `supabase/seed.sql`)
- **Authentication:** Supabase Auth (email/password sign-up, sign-in, and built-in email confirmation / password recovery flows) + **Google Sign-In** via Google Identity Services (`VITE_GOOGLE_CLIENT_ID`) with automatic fallback to Supabase Google OAuth
- **Object Storage:** Supabase Storage buckets — `pet-avatars` (public) and `food-scans` (private bucket accessed via short-lived signed URLs)
- **Household Invites:** In-app role-based caregiver invitations and shareable invite links persisted in app/Supabase state (no external SMTP/email service required; auth emails are handled natively by Supabase Auth)

### Artificial Intelligence & OCR
- **Server-Side Generative AI:** [Google Gemini API](https://aistudio.google.com) via `@google/genai` running strictly server-side (`GEMINI_API_KEY` is never exposed to the browser) with a fast failover cascade (`gemini-3.8-flash` → `gemini-flash-lite-latest` → `gemini-3.5-flash-lite`, `retryOptions: { attempts: 1 }`), powering:
  - SSE streaming chat (`/api/ai/chat`)
  - Text-only nutrition label analysis (`/api/ai/analyze-text`)
  - Multimodal Vision OCR fallback (`/api/ai/scan`, `MEDIA_RESOLUTION_HIGH`)
  - Voice-to-text transcription (`/api/ai/transcribe`)
- **Client-Side Local OCR:** [Tesseract.js 7](https://tesseract.projectnaptha.com/) (`tesseract.js`, Apache-2.0) running in a browser WebWorker (`src/services/ocr.ts`) paired with a deterministic bilingual nutrition parser (`src/utils/ocr-parser.ts`)

### Developer Tooling & Testing
- **Dev Orchestration:** `concurrently` (`npm run dev:all` / `npm run all` running `node --watch server/index.js` + `vite`)
- **Linting & Type Checking:** [ESLint 10](https://eslint.org) (`@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`) and TypeScript (`tsc -b`)
- **Test Suites:** Standalone TypeScript verification scripts executed via `tsx` (`tests/test-mealie-ai.ts`, `tests/test-mealie-assistant.ts`, `tests/test-food-scanner.ts`)

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) (v18 or higher recommended)
- `npm` or `yarn` / `pnpm`
- *(Optional for full cloud features)* A free [Supabase](https://supabase.com) account and [Google AI Studio](https://aistudio.google.com) API key.

---

### 1. Clone & Install

```bash
# Clone the repository
git clone https://github.com/aleckxareign/Animeal.git
cd Animeal

# Install dependencies
npm install
```

---

### 2. Environment Configuration

Copy the example environment file:

```bash
cp .env.example .env
```

Open `.env` and fill in your keys:

```env
# 1. Supabase Cloud Configuration (PostgreSQL + Auth + Storage)
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key_here

# 2. Gemini AI Configuration (Server-only key — NEVER prefix with VITE_)
GEMINI_API_KEY=your_gemini_api_key_here

# 3. Google Identity Services (Optional — falls back to Supabase Google OAuth if omitted)
VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com

# 4. Backend Server Settings (Local Development)
NODE_ENV=development
PORT=3001
```

> 💡 **Zero-Config / Offline Demo Mode:**  
> If you don't configure Supabase or Gemini keys immediately, Animeal will automatically run in **safe offline mode** with local state persistence and built-in Taglish rule-based pet care guidance.

---

### 3. Database Setup (Supabase)

If using Supabase, set up your database in 2 easy steps:

1. Open your **Supabase Dashboard** -> **SQL Editor** -> **+ New Query**.
2. Run [`supabase/schema.sql`](supabase/schema.sql) (creates tables, foreign key cascades, RLS security policies, and storage buckets).
3. *(Optional)* Run [`supabase/seed.sql`](supabase/seed.sql) to populate verified Philippine pet food products and Metro Manila veterinary clinics.

---

### 4. Running the Application

Animeal consists of an Express API backend and a Vite frontend client.

#### Option A: Running in Two Terminals (Recommended for Development)

**Terminal 1 — Backend Server:**
```bash
npm run server
```
*Starts the API on `http://localhost:3001`.*

**Terminal 2 — Frontend Client:**
```bash
npm run dev
```
*Starts the Vite dev server on `http://localhost:5173` (with hot reloading and `/api` proxying to port 3001).*

#### Option B: Single-Command Startup (Recommended)
```bash
npm run dev:all
# or shorthand:
npm run all
```
*Runs both the Express API (`node --watch server/index.js` on port `3001`) and the Vite frontend (`http://localhost:5173`) concurrently.*

Open your browser and navigate to **`http://localhost:5173`**.

---

## Available Scripts

| Script | Purpose |
|---|---|
| `npm run dev:all` / `npm run all` | Starts Express backend (watch mode) and Vite dev server concurrently |
| `npm run dev` | Starts Vite local development server with HMR (`http://localhost:5173`) |
| `npm run server` | Starts Express backend server on port 3001 |
| `npm run build` | Runs TypeScript check (`tsc -b`) and produces optimized production build in `dist/` |
| `npm run preview` | Locally serves the production `dist/` build |
| `npm run lint` | Runs ESLint across TypeScript and React code |
| `npm run test:ai` | Runs standalone Mealie AI test script |

---

## Project Structure

```
Animeal/
├── api/
│   └── ai/                 # Vercel serverless routes (chat, scan, analyze-text, transcribe)
├── public/                 # Static public assets (Logo-Animeal.png, images, favicon)
├── server/
│   ├── index.js            # Express API server (security headers, CORS, rate limiters, routes)
│   └── gemini-proxy.js     # Shared server-side Gemini AI handlers (chat, vision, OCR text, voice)
├── src/
│   ├── assets/             # Bundled fonts and media
│   ├── components/
│   │   ├── ask-mealie/     # Mealie AI chat UI, voice input, & offline knowledge base
│   │   ├── food-library/   # Food comparison table and detail modals
│   │   ├── food-scanner/   # Packaging camera/upload scanner & nutrition verdict cards
│   │   ├── home/           # Landing page sections (Hero, showcases, VetMap, NearbyVets)
│   │   ├── layout/         # Shell layout, Navbar, Footer, FloatingMealieBubble
│   │   ├── meal-tracker/   # Calorie rings, meal logger modal, pet avatars, feeding timeline
│   │   ├── onboarding/     # New user interactive tour coachmarks
│   │   ├── pet-wellness/   # Water tracker and weight progression charts
│   │   ├── profile/        # Profile settings and help center modals
│   │   └── ui/             # Reusable UI primitives (buttons, badges, modals)
│   ├── context/            # Global AppContext, AuthContext, ThemeContext, ToastContext
│   ├── data/               # Default fallback catalog (vets, foods, breeds, avatars, KB)
│   ├── lib/                # Supabase client singleton
│   ├── pages/              # Application views / routes
│   ├── routes/             # AppRoutes and ProtectedRoute guards
│   ├── services/           # API client, local OCR (tesseract.js), Supabase & vet proximity services
│   ├── types/              # Centralized TypeScript definitions
│   └── utils/              # Calorie/DMB calculators, deterministic OCR parser, formatters
├── supabase/
│   ├── schema.sql          # Full PostgreSQL schema, RLS policies, and storage buckets
│   └── seed.sql            # Seed dataset for Philippine pet foods and clinics
├── tests/                  # Mealie AI, local assistant, and food scanner validation tests
├── .env.example            # Environment variable template
├── vercel.json             # Vercel SPA routing and serverless API configuration
└── vite.config.ts          # Vite configuration with `/api` proxy
```

---

## Security & Architecture Highlights

- **Row Level Security (RLS):** Strict PostgreSQL policies ensure users can only read and write their own pet data, care schedules, and meal logs.
- **Strict Server-Side API Key Protection:** All Gemini AI calls (`chat`, `scan`, `analyze-text`, `transcribe`) execute exclusively on the server via `server/gemini-proxy.js` (Express locally, Vercel Serverless Functions in production) using `GEMINI_API_KEY` — no Gemini API key is ever bundled into client-side JavaScript.
- **Private Scan Storage:** Uploaded food label images are stored in Supabase's private `food-scans` bucket and accessed through time-limited signed URLs.
- **Graceful Degradation:** Built-in offline Taglish rule-based guidance (`mealie-assistant.ts`), local browser OCR (`tesseract.js`), and local state persistence keep core flows usable even without cloud connectivity.
- **Space & Memory Optimization:** Clean database normalization with `NUMERIC` constraints, check enums, and cascading deletes prevent database bloat.

---

## Medical Disclaimer

Animeal and Mealie AI provide evidence-grounded nutritional metrics and daily wellness suggestions for informational and educational purposes. They do not replace professional veterinary diagnostics, clinical examinations, or prescription dietary plans. For medical emergencies or suspected toxic ingestion, visit a licensed veterinary clinic immediately.

---

## Team & Collaborators

- **[@aleckxareign](https://github.com/aleckxareign)**
- **[@pol-xy](https://github.com/pol-xy)**
- **[@hannsuwee](https://github.com/hannsuwee)**

---

## Credits & Open-Source Acknowledgments

- **[Tesseract.js](https://tesseract.projectnaptha.com/) & [Tesseract OCR](https://github.com/tesseract-ocr/tesseract):** Free, open-source client-side Optical Character Recognition (originally developed at HP, maintained by Google, licensed under the Apache License 2.0), used to scan pet food nutrition labels locally in the browser prior to AI nutritional analysis.
- **[Google Gemini API](https://aistudio.google.com):** Server-side text nutritional analysis, Taglish pet care guidance (Ask Mealie), voice transcription, and multimodal Vision fallback.
- **[Supabase](https://supabase.com):** PostgreSQL database, Authentication, Row Level Security, and object storage.
- **[Leaflet](https://leafletjs.com/), [OpenStreetMap](https://www.openstreetmap.org/), & [CARTO](https://carto.com/):** Interactive veterinary clinic map tiles and Nominatim geocoding.

---

## License

Released under the [MIT License](LICENSE).
