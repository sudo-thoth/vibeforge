import { runApiAgent } from "@/lib/agents/apiAgent";
import { runArchitectureAgent } from "@/lib/agents/architectureAgent";
import { runDeveloperAgent } from "@/lib/agents/developerAgent";
import { runEvaluationAgent } from "@/lib/agents/evaluationAgent";
import { runQaAgent } from "@/lib/agents/qaAgent";
import { runResearchAgent } from "@/lib/agents/researchAgent";
import { sanitizeAnswersForStorage } from "@/lib/sanitizeProject";
import { runSpecAgent } from "@/lib/agents/specAgent";
import { runUiAgent } from "@/lib/agents/uiAgent";
import type { AgentName, BuildVersion, PipelineOutput, UserAnswer } from "@/types";

export async function runBuildPipeline(idea: string, answers: UserAnswer[], versionNumber: number): Promise<BuildVersion> {
  const researchBrief = await runResearchAgent({ idea, answers });
  const productSpec = await runSpecAgent(idea, answers, researchBrief);
  const uiPlan = await runUiAgent(productSpec, answers, researchBrief);
  const architecturePlan = await runArchitectureAgent(productSpec, uiPlan);
  const apiIntegrations = await runApiAgent(productSpec, answers);
  const files = await runDeveloperAgent(productSpec, uiPlan, architecturePlan, apiIntegrations, {
    mode: "initial",
    request: idea,
    originalIdea: idea,
    attachmentNames: answers.flatMap((answer) => answer.attachments ?? []).map((attachment) => attachment.name),
    attachmentSummaries: answers
      .flatMap((answer) => answer.attachments ?? [])
      .map((attachment) => attachment.summary || attachment.text || "")
      .filter(Boolean),
    answeredContext: answers.map((answer) => `${answer.question}: ${answer.answer}`)
  });
  const generatedCode = files.find((file) => file.path === "src/App.tsx")?.content || "";
  const qaReport = await runQaAgent(files);
  const storedAnswers = sanitizeAnswersForStorage(answers);
  const baseOutput = {
    idea,
    answers: storedAnswers,
    researchBrief,
    productSpec,
    uiPlan,
    architecturePlan,
    apiIntegrations,
    files,
    generatedCode,
    qaReport
  };
  const evaluationReport = await runEvaluationAgent(baseOutput);

  const agentSummaries: Record<AgentName, string> = {
    "PM Agent": `Interview captured ${answers.length} answer${answers.length === 1 ? "" : "s"}.`,
    "Spec Agent": `${productSpec.features.length} core features defined for ${productSpec.appName}. Research domain: ${researchBrief.domain}.`,
    "UI Agent": `${uiPlan.screens.length} screens and ${uiPlan.components.length} components planned.`,
    "Architecture Agent": "React, TypeScript, Tailwind, local persistence, and integration services planned.",
    "API Agent": `${apiIntegrations.length} live API integration${apiIntegrations.length === 1 ? "" : "s"} configured with fallbacks.`,
    "Developer Agent": `${files.length} project files generated.`,
    "QA Agent": qaReport.passed ? "QA passed required generated-app checks." : "QA found issues to review.",
    "Evaluation Agent": `${evaluationReport.score}/100 readiness score: ${evaluationReport.launchReadiness}`,
    "Revision Agent": "No revisions applied yet."
  };

  const output: PipelineOutput = {
    ...baseOutput,
    evaluationReport,
    agentSummaries
  };

  return {
    id: crypto.randomUUID(),
    versionNumber,
    timestamp: new Date().toISOString(),
    userRequest: idea,
    changeSummary: "Initial multi-agent build generated from product interview.",
    generatedCode,
    files,
    output
  };
}
