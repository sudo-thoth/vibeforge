import { callOpenAIJSON } from "@/lib/openai";
import { specPrompt } from "@/lib/prompts/specPrompt";
import type { ProductSpec, ResearchBrief, UserAnswer } from "@/types";

function titleFromIdea(idea: string) {
  const cleaned = idea
    .replace(/^build\s+(me\s+)?/i, "")
    .replace(/\bapp\b/gi, "")
    .trim();

  if (!cleaned) {
    return "Generated Product";
  }

  return cleaned
    .split(/\s+/)
    .slice(0, 4)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function answerText(answers: UserAnswer[], id: string, fallback: string) {
  return answers.find((answer) => answer.questionId === id)?.answer || fallback;
}

export async function runSpecAgent(idea: string, answers: UserAnswer[], researchBrief?: ResearchBrief): Promise<ProductSpec> {
  const appName = titleFromIdea(idea);
  const domain = researchBrief?.domain || appName;
  const workflows = researchBrief?.workflows?.length
    ? researchBrief.workflows.slice(0, 6)
    : [
        "Open the main workspace and review current status",
        "Create or update a saved item",
        "Search, filter, and act on saved items",
        "Review history and next actions"
      ];
  const features = researchBrief?.expectedFeatures?.length
    ? researchBrief.expectedFeatures.slice(0, 8)
    : [
        `Create and edit ${domain} entries`,
        `Review ${domain} status`,
        "Search and filter saved entries",
        "Useful empty, loading, and error states"
      ];
  const fallback: ProductSpec = {
    appName,
    oneLiner: `${appName} is a focused ${domain.toLowerCase()} app shaped around the user's requested workflow.`,
    targetUsers: [answerText(answers, "primary-user", "People who need a focused workflow"), "Power users who value fast feedback"],
    coreProblem: `Users need a purpose-built ${domain.toLowerCase()} workflow instead of a generic analytics dashboard.`,
    primaryWorkflow: workflows,
    features,
    nonGoals: ["Native mobile app unless requested", "Complex authentication unless requested", "Hardcoded user data that cannot be edited"],
    successCriteria: [
      `A user can complete the main ${domain.toLowerCase()} workflow without setup`,
      "The generated UI uses domain-specific terminology from the prompt and research",
      "The app remains useful without external API keys",
      "All generated code can be exported and run as a Vite project"
    ]
  };

  const result = await callOpenAIJSON<ProductSpec>(
    specPrompt,
    {
      idea,
      answers,
      researchBrief,
      requiredShape: fallback
    },
    fallback
  );

  return {
    ...fallback,
    ...result,
    appName: result.appName || fallback.appName,
    features: result.features?.length ? result.features : fallback.features
  };
}
