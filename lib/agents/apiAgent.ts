import { callOpenAIJSON } from "@/lib/openai";
import { apiPrompt } from "@/lib/prompts/apiPrompt";
import type { ApiIntegration, ProductSpec, UserAnswer } from "@/types";

const supported: ApiIntegration[] = [
  {
    name: "OpenWeather",
    envVar: "VITE_OPENWEATHER_API_KEY",
    purpose: "Weather-aware planning, outdoor conditions, and location context.",
    setupInstructions: "Create an OpenWeather API key and add VITE_OPENWEATHER_API_KEY to the generated app environment.",
    fallbackBehavior: "Use static weather conditions and clearly label them as demo data.",
    clientSafe: false
  },
  {
    name: "OpenAI",
    envVar: "VITE_OPENAI_PROXY_URL",
    purpose: "AI recommendations, summaries, and coaching through a server-side proxy.",
    setupInstructions: "Create a small backend proxy that stores OPENAI_API_KEY server-side, then set VITE_OPENAI_PROXY_URL.",
    fallbackBehavior: "Use deterministic recommendation templates.",
    clientSafe: false
  },
  {
    name: "Spoonacular",
    envVar: "VITE_SPOONACULAR_API_KEY",
    purpose: "Food, nutrition, recipe, and meal-planning data.",
    setupInstructions: "Create a Spoonacular API key and add VITE_SPOONACULAR_API_KEY to the generated app environment.",
    fallbackBehavior: "Use bundled recipe and nutrition examples.",
    clientSafe: false
  },
  {
    name: "Mapbox",
    envVar: "VITE_MAPBOX_ACCESS_TOKEN",
    purpose: "Maps, geocoding, routes, and location search.",
    setupInstructions: "Create a Mapbox access token and add VITE_MAPBOX_ACCESS_TOKEN to the generated app environment.",
    fallbackBehavior: "Use a text-only location list and demo coordinates.",
    clientSafe: true
  },
  {
    name: "Stripe",
    envVar: "VITE_STRIPE_PUBLISHABLE_KEY",
    purpose: "Checkout handoff, paid plans, and subscription upgrade surfaces.",
    setupInstructions: "Use a Stripe publishable key in the frontend and a server endpoint for payment intents or checkout sessions.",
    fallbackBehavior: "Show a disabled demo checkout state.",
    clientSafe: true
  }
];

function selectFallbackIntegrations(spec: ProductSpec, answers: UserAnswer[]): ApiIntegration[] {
  const haystack = `${spec.appName} ${spec.oneLiner} ${spec.features.join(" ")} ${answers
    .map((answer) => answer.answer)
    .join(" ")}`.toLowerCase();
  const selected = new Map<string, ApiIntegration>();

  if (/(weather|outdoor|run|travel|forecast|condition)/.test(haystack)) {
    selected.set("OpenWeather", supported[0]);
  }
  if (/(ai|recommend|coach|summar|generate|assistant|insight|plan)/.test(haystack)) {
    selected.set("OpenAI", supported[1]);
  }
  if (/(food|meal|recipe|nutrition|diet|grocery)/.test(haystack)) {
    selected.set("Spoonacular", supported[2]);
  }
  if (/(map|location|nearby|route|venue|city|place|gym)/.test(haystack)) {
    selected.set("Mapbox", supported[3]);
  }
  if (/(pay|subscription|checkout|billing|invoice|stripe|commerce)/.test(haystack)) {
    selected.set("Stripe", supported[4]);
  }

  if (selected.size === 0) {
    selected.set("OpenAI", supported[1]);
  }

  return Array.from(selected.values());
}

export async function runApiAgent(spec: ProductSpec, answers: UserAnswer[]): Promise<ApiIntegration[]> {
  const fallback = { integrations: selectFallbackIntegrations(spec, answers) };
  const result = await callOpenAIJSON<{ integrations: ApiIntegration[] }>(
    apiPrompt,
    {
      spec,
      answers,
      supported,
      requiredShape: fallback
    },
    fallback
  );

  const validNames = new Set(supported.map((integration) => integration.name));
  const integrations = Array.isArray(result.integrations) ? result.integrations : fallback.integrations;

  return integrations
    .filter((integration) => validNames.has(integration.name))
    .map((integration) => ({
      ...supported.find((item) => item.name === integration.name)!,
      ...integration
    }));
}
