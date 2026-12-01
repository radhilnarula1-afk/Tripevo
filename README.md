# TripEvo

AI-powered group travel planner that turns destinations, travel preferences, and social inspiration into day-by-day itineraries with interactive maps, live weather, visa checks, and real-time crew collaboration.

**Live App:** [https://tripevo.onrender.com](https://tripevo.onrender.com)

---

## Features

- **Global Destination Search:** Worldwide prefix autocomplete for cities, towns, and regions paired with travel date range and traveler count selection.
- **Vibe & Interest Personalization:** Destination-specific activity suggestions, budget tier selection (Backpacker, Balanced, Premium Luxury), and optional link/reel extraction to tailor every day of the trip.
- **Day-by-Day Itinerary & Interactive Map:** Structured multi-day schedules with morning-to-evening timelines, day reordering, PDF export, and a synchronized Leaflet map showing stop markers for each day.
- **Weather, Visa & Trend Intelligence:** Multi-day weather forecasts with indoor rescheduling suggestions, nationality-based visa and entry document checks, and destination search momentum insights.
- **Booking & Budget Breakdown:** Per-day activity estimates, room-scaled hotel estimates, and direct links to hotels, experiences, and local dining.
- **Real-Time Group Co-Planning:** Shareable expedition rooms where travelers can pitch spots, vote on activities, filter by trip day, and add winning suggestions directly to the itinerary.
- **Saved Journeys:** Sign in to save generated itineraries to your account, reload past trips from your saved drawer, or share read-only and collaborative links.

---

## Screenshots

### Home & Global Search
![TripEvo Home & Search](docs/screenshots/01-home-search.png)

The landing screen lets travelers enter any destination worldwide with live autocomplete, pick travel dates, and set group size before starting a trip. Signed-in users can also open their saved journeys or switch between dark and light themes from the header.

### Saved Journeys Drawer
![TripEvo Saved Journeys](docs/screenshots/02-saved-itineraries.png)

Authenticated travelers can access their previously generated itineraries from a slide-out drawer. Each card shows the destination, budget tier, trip duration, and estimated cost, and loads directly into the planner.

### Vibe & Experience Personalization
![TripEvo Vibe Selection](docs/screenshots/03-vibe-preferences.png)

Before generating a schedule, travelers choose destination-specific experiences across nature, food, wellness, adventure, and nightlife, or skip straight to the planner. Selections shape the activities, pacing, and recommendations across every day.

### Generated Itinerary & Interactive Map
![TripEvo Itinerary & Map](docs/screenshots/04-itinerary-map.png)

Each generated trip opens with an interactive map pinned to the active day's stops alongside quick actions to share, save, regenerate, or print as a PDF. Switching days smoothly pans and updates the map markers and stop details.

### Day-by-Day Breakdown & Discovery
![TripEvo Day Breakdown & Discovery](docs/screenshots/05-day-breakdown-discovery.png)

The left column presents timed daily activities, reorder controls, and per-day budget estimates, while the right column surfaces matched hotel, experience, and cafe options alongside live destination social trends.

### Visa & Weather Intelligence
![TripEvo Weather & Visa](docs/screenshots/07-weather-visa-forecast.png)

Travelers can check entry and visa requirements by nationality for their destination and review multi-day weather conditions aligned with their travel window.

### Group Co-Planning Expedition Room
![TripEvo Group Co-Planning](docs/screenshots/06-group-coplanning.png)

Every itinerary includes a dedicated room code and invite link for group collaboration. Friends can filter discussions by day, pitch new stops, vote on proposals, and sync approved ideas onto the itinerary.

---

## Tech Stack

- **Framework:** Next.js 14 (App Router), React 18, TypeScript
- **Styling:** Tailwind CSS, Lucide Icons
- **AI & Search:** Groq SDK (`openai/gpt-oss-120b`), Google Generative AI (`@google/generative-ai`), Tavily, Apify
- **Maps & Location:** Leaflet, OpenStreetMap, Photon, Nominatim, Open-Meteo
- **Auth & Database:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`)

---

## Local Development

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Create a `.env.local` file in the project root with the following variables:

```env
GROQ_API_KEY=
GEMINI_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
TAVILY_API_KEY=
APIFY_API_TOKEN=

# Optional affiliate tracking IDs
NEXT_PUBLIC_BOOKING_AID=
NEXT_PUBLIC_GYG_PARTNER_ID=
NEXT_PUBLIC_VCOMMISSION_TRACKER=
```

### 3. Run the Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Production Build

```bash
pnpm build
pnpm start
```

---

## Project Structure

```text
├── docs/
│   └── screenshots/          # Application screenshots
├── public/                   # Static assets
├── supabase/
│   └── migrations/           # Database schema migrations
├── src/
│   ├── app/                  # Next.js App Router pages and API routes
│   │   ├── api/              # Backend route handlers (itineraries, vibes, visa, trends, autocomplete)
│   │   ├── auth/             # Auth callback handler
│   │   ├── itinerary-generate/ # Dedicated itinerary generation & map workspace
│   │   ├── login/            # Authentication page and actions
│   │   └── share/[token]/    # Public shareable itinerary & co-planning page
│   ├── backend/
│   │   ├── db/               # Supabase client/server helpers
│   │   ├── services/         # AI generation, trends, and caching services
│   │   └── utils/            # Affiliate and cost estimation utilities
│   ├── frontend/
│   │   └── components/       # UI components (search, preferences, itinerary, collab, auth)
│   ├── lib/                  # Weather and geocoding helpers
│   └── types/                # Shared TypeScript definitions
├── next.config.mjs
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```
