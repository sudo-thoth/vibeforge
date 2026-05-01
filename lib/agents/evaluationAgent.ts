import { callOpenAIJSON } from "@/lib/openai";
import { evaluationPrompt } from "@/lib/prompts/evaluationPrompt";
import type { EvaluationReport, PipelineOutput } from "@/types";

export async function runEvaluationAgent(input: Omit<PipelineOutput, "evaluationReport" | "agentSummaries">): Promise<EvaluationReport> {
  const fallback: EvaluationReport = {
    score: input.qaReport.passed ? 92 : 78,
    strengths: [
      "The generated project is exportable and runnable as a React TypeScript app",
      "The preview includes real UI behavior instead of text-only output",
      "API integrations include environment variables and fallback data"
    ],
    improvements: input.qaReport.passed
      ? ["Move secret-key integrations behind backend routes before production"]
      : ["Resolve QA issues before treating the generated app as deploy-ready"],
    launchReadiness: input.qaReport.passed
      ? "Preview-ready and suitable for a Vercel prototype deployment."
      : "Needs one QA pass before deployment."
  };

  const result = await callOpenAIJSON<EvaluationReport>(
    evaluationPrompt,
    {
      idea: input.idea,
      spec: input.productSpec,
      uiPlan: input.uiPlan,
      architecturePlan: input.architecturePlan,
      apiIntegrations: input.apiIntegrations,
      qaReport: input.qaReport,
      requiredShape: fallback
    },
    fallback
  );

  return {
    ...fallback,
    ...result,
    score: Number.isFinite(result.score) ? result.score : fallback.score
  };
}
