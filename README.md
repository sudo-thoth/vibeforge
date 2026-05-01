# VibeForge

VibeForge is an AI software company simulator built with Next.js, React, TypeScript, Tailwind CSS, the OpenAI API, JSZip, and local browser persistence.

## Run

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Environment

- `OPENAI_API_KEY`: Enables real AI agent output. Without it, VibeForge uses deterministic local fallbacks so the product still runs.
- `OPENAI_MODEL`: Optional model override.
- `VERCEL_DEPLOY_HOOK_URL`: Optional deploy hook. When present, the deploy route posts to it.

Generated apps include `.env.example` entries for OpenWeather, OpenAI proxy, Spoonacular, Mapbox, and Stripe. Missing API keys automatically fall back to mock data inside the generated app.
