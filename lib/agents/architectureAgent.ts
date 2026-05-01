import { callOpenAIJSON } from "@/lib/openai";
import { architecturePrompt } from "@/lib/prompts/architecturePrompt";
import type { ArchitecturePlan, ProductSpec, UiPlan } from "@/types";

export async function runArchitectureAgent(spec: ProductSpec, uiPlan: UiPlan): Promise<ArchitecturePlan> {
  const fallback: ArchitecturePlan = {
    frontend: [
      "Vite React TypeScript single-page app",
      "Tailwind utility classes for responsive layout",
      "Componentized domain workspace, editable form, saved item cards, search/filter controls, and integration status sections"
    ],
    state: [
      "Zustand store for domain records, selected filters, loading, and errors",
      "LocalStorage persistence for demo-ready continuity"
    ],
    dataModel: [
      `Domain entities for ${spec.appName} with id, status, timestamp, notes, and fields inferred from product requirements`,
      ...spec.features.slice(0, 6).map((feature) => `Feature-backed data shape: ${feature}`)
    ],
    integrations: [
      "Axios-based integration service with env keys and mock fallback data",
      "OpenAI proxy support for generated recommendations when configured"
    ],
    risks: [
      "Frontend-only API keys are unsuitable for secret server keys",
      "Generated apps should move sensitive integrations behind backend routes before production"
    ]
  };

  const result = await callOpenAIJSON<ArchitecturePlan>(
    architecturePrompt,
    {
      spec,
      uiPlan,
      requiredShape: fallback
    },
    fallback
  );

  return {
    ...fallback,
    ...result
  };
}
