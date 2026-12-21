# 17_Tech Stack & Complete Technical Architecture
**Project:** Human Behavioural Simulation  
**Purpose:** A mobile-first, distraction-free, editorial-grade A/B human preference platform where real participants identify themselves from an alphabetical list, compare 2 (or 3) variations side-by-side (with tap-to-zoom full-screen inspection), cast a single vote, view a live vertical bar-graph result, track who has voted vs. not voted, and instantaneously download an ultra-lightweight (KB-sized) single-page PDF report.

---

## 1. Core Architectural Philosophy (Derived from Project Docs)

Before choosing any library, every technical decision honors these strict constraints from the project specification:
1. **Zero-Friction, No Login Wall (`05_Audience`, `06_Expectation`, `10_User Journey`):** Voters never register or enter passwords. Identity is selected directly from a pre-configured, alphabetically sorted participant list (`Abhishek, Akshay, Amay, Aryan, Aumritash, Nandan, Parthik, Pawan, Pritam, Rahul, Raunak, Siddharth`)—assuming they pick the right name without extra switch-name clutter. If a voter's name is missing, they can add it inline; it persists in Supabase so next time it appears directly in the list.
2. **Zero Result Bias & Permanent Vote Lock (`06_Expectation`, `10_User Journey`, `11_Sections`):** Results remain **completely hidden with zero hints** until the user casts their vote. Only after voting does the Results view appear. Once submitted, a vote is **locked permanently** (cannot be changed). The **Participants** tab strictly shows **Voted vs. Not Voted**—never which variation anyone chose.
3. **No Upload CMS / Admin Panel (`07_Don't want`):** Variations are **code-driven** (`src/config/experiment.ts` + `public/variations/`). To launch a new comparison (images, AI text outputs, UI components, color swatches, or copy), the creator updates the config/components in code and pushes to deploy. Zero dashboard bloat.
4. **Consistent Shell, Swappable Payload (`01_Idea`, `roadmap.png`):** The header (3-line hamburger menu + title + question prompt), side-by-side layout (or compact tabs for 3–4 variations with tap-to-zoom popup that closes when tapping outside), selection buttons (`"I like this"`), and results graph remain identical across every experiment. Only the inner variation renderer changes (`image | text | color | component`).
5. **3 Navigation Tabs (`11_Sections`, `06_Expectation`):** The top-left 3-line hamburger drawer contains strictly three views (with **Results** hidden/unavailable with zero hints until the active vote is cast):
   - **Results** (live vertical bar chart + totals + winner—revealed only after voting)
   - **Participants** (real-time **Voted** vs. **Not Voted** list—no choice visibility)
   - **History** (tile grid of all past experiments; tapping any tile opens a read-only view of that past test's variations, numbers, and results; voting is only active on the current test)
6. **KB-Sized Instant Mobile PDF (`12_Special Things`, `02_Purpose`):** Clicking **Download Results** generates a single-page PDF *entirely client-side using vector primitives* (no `html2canvas` DOM screenshots), keeping file size in **kilobytes (typically 15 KB – 60 KB)** and triggering an immediate download to the mobile device's `Downloads` folder. Strictly includes Title + V1 vs. V2 + Vertical Bar Graph + Vote Counts + Winner Verdict (no voter list, no personal branding).
7. **Warm Off-White Editorial Craftsmanship (`14_Theme`, `15_Font`):** Fresh, playful Y Combinator / studio aesthetic on a warm off-white surface (**strictly NO dark theme and NO navy blue**), generous vertical rhythm, and zero layout shift on mobile.

---

## 2. Recommended Tech Stack (Summary Matrix)

| Layer | Choice | Language / Version | Why This Choice |
| :--- | :--- | :--- | :--- |
| **Framework** | **Next.js (App Router)** | TypeScript 5.x, React 19 / Next.js 15+ | Fast server-rendered initial load on mobile, built-in API Route Handlers / Server Actions, `next/font` zero-CLS typography, and seamless Vercel deployment. |
| **Styling & Motion** | **Tailwind CSS v4** + **CSS Transitions / Motion (Framer Motion lightweight `m` or pure CSS)** | CSS / TSX | Enforces exact typographic rhythm (`leading-relaxed`, `tracking-tight`), consistent minimalist button/card tokens, and silky-smooth modal/zoom/bar transitions without bloat. |
| **Typography** | **`Plus Jakarta Sans`** (or **`Inter`**) + **`JetBrains Mono`** via `next/font/google` | Self-hosted WOFF2 | Everyday, ultra-scannable web sans-serif for headlines & options; monospace with `tabular-nums` so live vote counts never jitter when updating. |
| **Icons** | **Lucide React** | TSX (tree-shaken) | Crisp 1.5px stroke icons (3-line hamburger, zoom/expand, download PDF, checkmarks). Only ~2–4 KB for the 5–6 icons used. |
| **Vertical Bar Graph** | **Custom Pure SVG + Tailwind Component** | TSX | **0 KB external charting library.** Recharts/Chart.js add 40–100+ KB just to render 2 vertical bars. A custom responsive SVG bar chart gives total control over rounded bars, animations, accessibility, and studio typography. |
| **PDF Generation** | **`pdf-lib`** (Client-Side Vector PDF) | TypeScript (~100 KB gzipped, lazy-loaded on click) | Generates crisp, single-page PDFs using vector rectangles, lines, and built-in standard PDF fonts (`StandardFonts.Helvetica` / `HelveticaBold`)—producing **15–60 KB** files instead of multi-megabyte `html2canvas` screenshots. Lazy-loaded via `import('pdf-lib')` so initial page load stays tiny. |
| **Database & Realtime** | **Supabase (PostgreSQL + Supabase Realtime)** | SQL / `@supabase/supabase-js` & `@supabase/ssr` | Relational integrity for `experiments`, `participants`, and `votes`; atomic Postgres RPC (`ON CONFLICT`) prevents race conditions; **Supabase Realtime** pushes live vote & participant status updates instantly without polling. |
| **Asset Storage** | **Git / `public/variations/`** (optimized WebP/PNG/JPEG) | Static CDN | Since variations are updated in code (`07_Don't want`), static assets in `public/variations/` are served directly from Vercel's Global Edge CDN with zero extra storage latency. |
| **Hosting & CI/CD** | **Vercel** | Edge + Serverless | Zero-config Git push deployments—every time you swap variations in code and push, the live URL updates in ~30 seconds. |

---

## 3. End-to-End Architecture & Data Flow

```text
+-----------------------------------------------------------------------+
|                        CLIENT (Mobile-First Browser)                  |
|                                                                       |
|  [1. Participant Gate Modal] -> Alphabetical A-Z list, swipe & search |
|         | (Stores active participant_id in localStorage + state)      |
|         v                                                             |
|  [2. Comparison Shell]                                                |
|     - Top Bar: [≡ Hamburger] + Experiment Title + Prompt              |
|     - Side-by-Side Columns (V1 | V2) + Tap-to-Zoom Fullscreen Modal   |
|     - Tactile Vote Buttons ("I like this")                              |
|         |                                                             |
|         | POST /api/vote  (Permanent Lock — cannot be changed)        |
|         v                                                             |
|  [3. Results View] <---- Supabase Realtime (postgres_changes)         |
|     - Custom SVG Vertical Bar Chart (V1 vs V2 counts & %)             |
|     - [Download PDF] -> Dynamic import('pdf-lib') -> <name>.pdf (KB)  |
|                                                                       |
|  [≡ Drawer (3 Tabs)] -> Results | Participants | History (Read-only)  |
+-----------------------------------------------------------------------+
                                  |
                                  v
+-----------------------------------------------------------------------+
|                   NEXT.JS BACKEND (App Router Server)                 |
|                                                                       |
|  - GET  /api/experiment/[slug]   -> Returns active config + tallies   |
|  - GET  /api/history             -> Returns past test tiles & results |
|  - POST /api/participants        -> Adds missing participant name     |
|  - POST /api/vote                -> Validates input, locks vote       |
|  - Server uses SUPABASE_SERVICE_ROLE_KEY (never exposed to browser)   |
+-----------------------------------------------------------------------+
                                  |
                                  v
+-----------------------------------------------------------------------+
|                  SUPABASE POSTGRESQL + REALTIME                       |
|                                                                       |
|  - Table: experiments    (slug, title, prompt, is_active)             |
|  - Table: participants   (id, experiment_id, display_name, sort_key)  |
|  - Table: votes          (id, experiment_id, participant_id, choice)  |
|  - Unique Constraint:    UNIQUE (experiment_id, participant_id)       |
|  - Postgres RPC:         cast_human_vote(p_slug, p_participant, p_var)|
|  - Realtime Broadcast:   Streams vote inserts/updates to all clients  |
+-----------------------------------------------------------------------+
```

---

## 4. Database Schema & Atomic Voting Logic (Supabase PostgreSQL)

Because voters select their name from a pre-seeded friend/participant list rather than authenticating with Supabase Auth, **all writes should go through Next.js Server Routes / Server Actions using the Supabase Service Role (or a tightly scoped `SECURITY DEFINER` RPC)**, while the client uses the public `anon` key only for read-only Realtime subscriptions (or reads via API).

### SQL Schema (`supabase/migrations/001_init.sql`)

```sql
-- 1. Experiments (each test run gets a clean slug, e.g. 'hero-copy-v1')
create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  prompt text not null default 'Which variation do you like the most?',
  variation_labels text[] not null default array['V1', 'V2'],
  created_at timestamptz not null default now()
);

-- 2. Pre-seeded Participants (sorted alphabetically in UI)
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint participants_unique_name_per_exp unique (experiment_id, name)
);

create index idx_participants_exp_name on public.participants (experiment_id, name asc);

-- 3. Votes (Strictly 1 vote per participant per experiment)
create table public.votes (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  choice text not null check (choice in ('V1', 'V2', 'V3')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint votes_one_per_participant unique (experiment_id, participant_id)
);

-- 4. Row Level Security (RLS)
alter table public.experiments enable row level security;
alter table public.participants enable row level security;
alter table public.votes enable row level security;

-- Public read access for live results & participant Voted/Not-Voted status
create policy "Public read experiments" on public.experiments for select using (true);
create policy "Public read participants" on public.participants for select using (true);
create policy "Public read votes" on public.votes for select using (true);
-- Direct INSERT/UPDATE from anon client is blocked; mutations go through Server API -> RPC.
```

### Atomic Vote Upsert RPC (Prevents Race Conditions & Double Votes)

```sql
create or replace function public.cast_human_vote(
  p_experiment_slug text,
  p_participant_id uuid,
  p_choice text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_exp_id uuid;
  v_v1 int;
  v_v2 int;
  v_v3 int;
  v_total int;
begin
  select id into v_exp_id from public.experiments where slug = p_experiment_slug;
  if v_exp_id is null then
    raise exception 'Experiment not found';
  end if;

  -- Verify participant belongs to this experiment
  if not exists (
    select 1 from public.participants
    where id = p_participant_id and experiment_id = v_exp_id
  ) then
    raise exception 'Invalid participant for this experiment';
  end if;

  -- Permanent Vote Lock: reject if participant already voted on this experiment
  if exists (
    select 1 from public.votes
    where experiment_id = v_exp_id and participant_id = p_participant_id
  ) then
    raise exception 'Vote already locked for this participant';
  end if;

  insert into public.votes (experiment_id, participant_id, choice)
  values (v_exp_id, p_participant_id, p_choice);

  -- Return fresh aggregate counts in one round-trip
  select
    count(*) filter (where choice = 'V1'),
    count(*) filter (where choice = 'V2'),
    count(*) filter (where choice = 'V3'),
    count(*)
  into v_v1, v_v2, v_v3, v_total
  from public.votes
  where experiment_id = v_exp_id;

  return jsonb_build_object(
    'v1', v_v1,
    'v2', v_v2,
    'v3', v_v3,
    'total', v_total
  );
end;
$$;
```

### Why This Database Design Works
- **Zero Race Conditions:** Even if 20 friends tap at the exact same millisecond, PostgreSQL's `UNIQUE (experiment_id, participant_id)` + `ON CONFLICT DO UPDATE` guarantees exact counts.
- **Instant Voted vs. Not Voted Tracking:** A simple `LEFT JOIN votes` against `participants` immediately tells the **Participants** tab who has voted (`has_voted = true`) and who hasn't (`has_voted = false`), sorted alphabetically (`ORDER BY name ASC`).
- **Live Sync via Supabase Realtime:** Subscribing to `postgres_changes` on `public.votes` (filtered by `experiment_id=eq.${experimentId}`) updates the vertical bar graph and the Participants tab in real time across everyone's phones.

---

## 5. API Endpoints & Backend Contract (Next.js App Router)

All backend endpoints live under `src/app/api/`:

1. **`GET /api/experiment/[slug]`**
   - Fetches experiment metadata (`id`, `slug`, `title`, `prompt`), aggregate vote tallies (`v1`, `v2`, `total`), and alphabetically ordered participants with `hasVoted` boolean.
   - Configured with `export const dynamic = 'force-dynamic'` so fresh counts always load.

2. **`POST /api/vote`**
   - **Request Body:**
     ```json
     {
       "slug": "active-test-slug",
       "participantId": "uuid-of-selected-friend",
       "choice": "V1"
     }
     ```
   - **Server Validation:** Validates `choice` (`V1` | `V2` | `V3`) and `participantId` format with **Zod** (or lightweight type guards).
   - **Execution:** Calls `supabaseAdmin.rpc('cast_human_vote', ...)` using the server-only `SUPABASE_SERVICE_ROLE_KEY`.
   - **Response (`200 OK`):**
     ```json
     {
       "success": true,
       "tallies": { "v1": 12, "v2": 8, "v3": 0, "total": 20 }
     }
     ```

3. **`POST /api/participants/sync` (Optional Startup / Build Helper)**
   - Syncs the creator's code-defined participant array (`src/config/participants.ts`) and active experiment config (`src/config/experiment.ts`) into Supabase idempotently (`ON CONFLICT DO NOTHING`) so deploying a new list of friends requires zero manual SQL editing.

---

## 6. Code-Driven Variation Engine (`src/config/experiment.ts`)

Because `07_Don't want.md` explicitly excludes an admin upload UI, every new test is swapped cleanly in **one config file**:

```typescript
export type VariationKind = 'image' | 'text' | 'color' | 'component';

export interface VariationItem {
  id: 'V1' | 'V2' | 'V3';
  label: string;          // e.g. "Variation A"
  kind: VariationKind;
  // Depending on kind:
  imageSrc?: string;      // e.g. "/variations/test-01-a.webp"
  textContent?: string;   // AI output / headline / copy
  colorHex?: string;      // Color swatch + contrast preview
  componentKey?: string;  // Custom React UI component key
  caption?: string;       // Optional micro-label
}
```

### Frontend Rendering Architecture
- **`<ComparisonGrid />`**:
  - For 2 variations: renders 2 columns side-by-side (`grid-cols-2 gap-3 sm:gap-6`) even on mobile screens so the eye compares Left vs. Right simultaneously—matching the whiteboard sketch in `roadmap.png`.
  - For 3 or 4 variations (`04_Core Problem.md`, `16_Mobile view.md`): switches to compact variation tabs so the user clearly sees all options without cluttering the screen, paired with a **Full-Screen Zoom Popup (`<ZoomModal />`)** when tapping any variation. Clicking outside the popup box (or tapping Back) immediately returns to the normal interface.
- **`<VoteActionBar />`**:
  - Anchored directly beneath each variation column with crisp, unmistakable CTA copy (**"I like this"**).
  - Tapping a button triggers an **Optimistic UI transition** directly into the **Results View** while `POST /api/vote` locks the vote permanently in Supabase.

---

## 7. Ultra-Lightweight PDF Export Architecture (KB-Sized)

Per `12_Special Things.md` and `10_User Journey.md`, the PDF download must:
1. Trigger automatically to the mobile's local Downloads folder upon clicking **Download Results**.
2. Be a **single-page, well-formatted summary** showing:
   - Experiment Title & Date
   - Side-by-Side summary of Variation 1 vs. Variation 2 (embedded compressed thumbnail if image, or crisp wrapped text/swatch if text/color)
   - Vector **Vertical Bar Graph** showing vote counts & percentages
   - Total participants voted & **Final Winning Variation** badge
3. Stay **as small as possible (in Kilobytes, ~15 KB – 60 KB)**.

### How We Guarantee KB Size (Technical Strategy)
- **Use `pdf-lib` (Pure Vector Drawing) — NEVER `html2canvas`:**
  - `html2canvas` rasterizes the entire DOM into a huge PNG inside the PDF (often 800 KB – 4 MB) and lags on mobile CPUs.
  - Instead, `pdf-lib` draws crisp vector bars (`page.drawRectangle(...)`), borders, and typography using PDF's built-in **StandardFonts** (`Helvetica` & `HelveticaBold`)—meaning **0 KB of embedded font files**!
- **Client-Side Image Downscaling Before Embed (for Image Variations):**
  - If a variation is a high-res image, a tiny offscreen `<canvas>` downscales it to max `600px` width and exports as `image/jpeg` at `0.72` quality (~10–20 KB each) before calling `pdfDoc.embedJpg(...)`.
  - Total single-page PDF size: **~15 KB** for text/color tests, **~40–60 KB** for image tests.
- **Code-Splitting:** Load `pdf-lib` lazily inside the click handler (`const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')`) so the main voting page JavaScript bundle stays ultra-fast on 3G/4G mobile networks.
- **Mobile Download Trigger:**
  - Create `new Blob([pdfBytes], { type: 'application/pdf' })`, generate `URL.createObjectURL(blob)`, trigger a synthetic `<a download="${slug}-result.pdf">` click, and revoke the object URL cleanly. (Works reliably across Chrome Android and iOS Safari).

---

## 8. Recommended Project Folder Structure

```text
human-behavioural-simulation/
├── public/
│   └── variations/              # Optimized WebP/JPEG/PNG variation assets
├── supabase/
│   └── migrations/
│       └── 001_init.sql         # Tables, RLS policies, cast_human_vote RPC
├── src/
│   ├── app/
│   │   ├── layout.tsx           # Plus Jakarta Sans + JetBrains Mono + Theme shell
│   │   ├── page.tsx             # Active experiment entry (Server Component)
│   │   └── api/
│   │       ├── experiment/[slug]/route.ts
│   │       └── vote/route.ts
│   ├── config/
│   │   ├── experiment.ts        # Active experiment title, prompt & V1/V2 payloads
│   │   └── participants.ts      # Alphabetical friend/participant list
│   ├── components/
│   │   ├── HeaderBar.tsx        # 3-line hamburger trigger + Headline + Prompt
│   │   ├── NavigationDrawer.tsx # 3 tabs: Results | Participants | History
│   │   ├── ParticipantGate.tsx  # Alphabetical A-Z swipeable name picker modal
│   │   ├── ComparisonGrid.tsx   # Side-by-side V1/V2 cards + Vote buttons
│   │   ├── ZoomModal.tsx        # Full-screen variation inspector (with swipe)
│   │   ├── ResultsView.tsx      # Custom SVG Vertical Bar Chart + Winner + PDF CTA
│   │   └── ParticipantsView.tsx # Live Voted vs. Not Voted tracker list
│   └── lib/
│       ├── supabase/
│       │   ├── client.ts        # Browser client (Realtime subscriptions)
│       │   └── server.ts        # Server-only Admin/SSR client
│       └── pdf/
│           └── generateResultPdf.ts  # Lazy-loaded pdf-lib single-page KB generator
├── .env.local                   # NEXT_PUBLIC_SUPABASE_URL, ANON_KEY, SERVICE_ROLE_KEY
├── package.json
└── tsconfig.json
```

---

## 9. Environment Variables & Dependencies

### NPM Packages (`package.json`)
- **Production:**
  - `next`, `react`, `react-dom`
  - `@supabase/supabase-js`, `@supabase/ssr`
  - `pdf-lib`
  - `lucide-react`
  - `zod` (request payload validation)
- **Dev:**
  - `typescript`, `@types/react`, `@types/node`
  - `tailwindcss`, `@tailwindcss/postcss`

### Environment Variables (`.env.local` & Vercel)
- `NEXT_PUBLIC_SUPABASE_URL` — Project API URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Public read-only / Realtime key
- `SUPABASE_SERVICE_ROLE_KEY` — **Server-only** key used strictly inside `/api/vote` and server sync routes (never prefixed with `NEXT_PUBLIC_`).

---

## 10. Edge Cases & Quality Safeguards Handled by This Stack

1. **Alphabetical Swipeable Name Picker (`06_Expectation`, `10_User Journey`):**
   - Sorted `A → Z` (`localeCompare`), grouped with sticky letter headers or quick-jump A–Z index rail on mobile, plus instant client-side filter search if the friend list grows past 20+ names.
2. **Preventing Accidental Duplicate Votes:**
   - Enforced at **two layers**: `localStorage` remembers the participant's chosen name + vote state for instant UX, while PostgreSQL's `UNIQUE (experiment_id, participant_id)` guarantees database-level integrity.
3. **Mobile Side-by-Side Comparison (`roadmap.png`, `04_Core Problem`):**
   - Cards stay 2-column side-by-side (`grid-cols-2`) on mobile so users compare visually at a glance, while tapping any card opens the full-screen `ZoomModal` to inspect fine typography, UI details, or high-res images cleanly.
4. **Slow Mobile Networks:**
   - `next/image` (or pre-compressed WebP) + lazy-loaded `pdf-lib` ensures first contentful paint happens under 1 second on mobile data.

