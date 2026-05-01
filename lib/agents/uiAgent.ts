import { callOpenAIJSON } from "@/lib/openai";
import { uiPrompt } from "@/lib/prompts/uiPrompt";
import type { ProductSpec, ResearchBrief, UiPlan, UserAnswer } from "@/types";

export async function runUiAgent(spec: ProductSpec, answers: UserAnswer[], researchBrief?: ResearchBrief): Promise<UiPlan> {
  const styleAnswer = answers.find((answer) => answer.questionId === "visual-style")?.answer;
  const visualContext = [
    styleAnswer,
    ...(researchBrief?.visualReferences ?? []),
    ...answers.map((answer) => `${answer.answer} ${answer.attachments?.map((file) => `${file.name} ${file.summary ?? ""}`).join(" ") ?? ""}`)
  ]
    .filter(Boolean)
    .join(" ");
  const wantsReferenceStyle = /(reference|screenshot|example|photo|modern|minimal|color|rounded|sleek|mobile|like this)/i.test(visualContext);
  const fallback: UiPlan = {
    visualDirection:
      styleAnswer ||
      (wantsReferenceStyle
        ? "Modern reference-inspired app UI with rounded surfaces, colorful accents, generous spacing, and domain-specific content instead of a generic analytics dashboard."
        : "Purpose-built app UI with domain-specific cards, a clear primary workflow, editable records, and restrained supporting analytics."),
    screens: researchBrief?.workflows?.length
      ? ["Home workspace", ...researchBrief.workflows.slice(0, 3), "Settings and integrations"]
      : ["Home workspace", "Create or edit item", "Saved items", "Settings and integrations"],
    components: [
      "Domain-specific hero",
      "Primary workflow cards",
      "Editable item form",
      "Saved item list",
      "Search/filter controls",
      "Integration status",
      "Empty, loading, and error states"
    ],
    interactionNotes: [
      "Primary actions are visible without scrolling and use the user's domain language",
      "Forms show saving/loading state",
      "Saved records can be edited, removed, searched, and restored from local persistence",
      "Generated insights degrade to fallback text when APIs are missing"
    ],
    accessibilityNotes: [
      "Use semantic buttons and labels",
      "Maintain readable color contrast",
      "Keep chart summaries available as text"
    ]
  };

  const result = await callOpenAIJSON<UiPlan>(
    uiPrompt,
    {
      spec,
      answers,
      researchBrief,
      requiredShape: fallback
    },
    fallback
  );

  return {
    ...fallback,
    ...result
  };
}
