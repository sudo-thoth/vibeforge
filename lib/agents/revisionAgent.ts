import { runApiAgent } from "@/lib/agents/apiAgent";
import { runArchitectureAgent } from "@/lib/agents/architectureAgent";
import { runDeveloperAgent } from "@/lib/agents/developerAgent";
import { runEvaluationAgent } from "@/lib/agents/evaluationAgent";
import { planResearchGapQuestions } from "@/lib/agents/pmAgent";
import { runQaAgent } from "@/lib/agents/qaAgent";
import { runResearchAgent } from "@/lib/agents/researchAgent";
import { sanitizeAnswersForStorage } from "@/lib/sanitizeProject";
import { runSpecAgent } from "@/lib/agents/specAgent";
import { runUiAgent } from "@/lib/agents/uiAgent";
import type { AgentName, AttachmentContext, BuildVersion, InterviewQuestion, PipelineOutput, UserAnswer } from "@/types";

export function isVagueRevisionRequest(request: string) {
  const normalized = request.trim().toLowerCase();
  if (normalized.length < 12) {
    return true;
  }

  return [
    "make it better",
    "improve it",
    "change it",
    "make nicer",
    "make it nicer",
    "make it darker",
    "make it lighter",
    "fix it"
  ].includes(normalized);
}

export function clarificationForRevision(request: string) {
  const normalized = request.trim().toLowerCase();
  if (normalized.includes("dark")) {
    return "Which parts should become darker: the whole app, the preview dashboard only, or specific panels/buttons?";
  }
  if (normalized.includes("better") || normalized.includes("nicer")) {
    return "What should improve most: visual polish, workflow clarity, data behavior, or generated copy?";
  }
  return "What exact behavior, screen, or style should change while preserving the current features?";
}

function historicalRevisionText(previousVersions: BuildVersion[]) {
  return previousVersions
    .map((version) => `Version ${version.versionNumber}: ${version.userRequest}\nSummary: ${version.changeSummary}`)
    .join("\n\n");
}

function attachmentText(attachments: AttachmentContext[]) {
  if (attachments.length === 0) {
    return "No uploaded reference files.";
  }

  return attachments
    .map((file) => {
      const excerpt = file.text ? `\nExcerpt:\n${file.text.slice(0, 1600)}` : "";
      return `${file.kind.toUpperCase()} reference: ${file.name} (${file.type || "unknown type"}, ${file.size} bytes).${excerpt}`;
    })
    .join("\n\n");
}

function revisionIdeaFor(previous: BuildVersion, request: string, previousVersions: BuildVersion[], attachments: AttachmentContext[]) {
  const revisionHistory = historicalRevisionText(previousVersions);
  return `${previous.output.idea}

CURRENT REVISION REQUEST:
${request}

HISTORICAL VERSION REQUESTS AND SUMMARIES:
${revisionHistory || "No prior revision history."}

UPLOADED USER CONTEXT:
${attachmentText(attachments)}

Rebuild the application from the original brief plus the full revision history. Treat the current revision request as authoritative when it conflicts with earlier output. Re-run product discovery, domain research, specification, UI planning, architecture, API planning, development, QA, and evaluation.`;
}

function revisionAnswersFor(previous: BuildVersion, request: string, versionNumber: number, previousVersions: BuildVersion[], attachments: AttachmentContext[]): UserAnswer[] {
  return [
    ...previous.output.answers,
    ...previousVersions
      .filter((version) => version.id !== previous.id)
      .map((version) => ({
        questionId: `historic-version-${version.versionNumber}`,
        question: `Historical version ${version.versionNumber} request and outcome`,
        answer: `${version.userRequest}\n${version.changeSummary}`,
        timestamp: version.timestamp
      })),
    {
      questionId: `revision-${versionNumber}`,
      question: "Current revision request",
      answer: request,
      timestamp: new Date().toISOString(),
      attachments
    }
  ];
}

export async function planRevisionDueDiligenceQuestion({
  previous,
  request,
  versionNumber,
  previousVersions = [],
  attachments = [],
  answeredQuestionIds = []
}: {
  previous: BuildVersion;
  request: string;
  versionNumber: number;
  previousVersions?: BuildVersion[];
  attachments?: AttachmentContext[];
  answeredQuestionIds?: string[];
}): Promise<InterviewQuestion | null> {
  const revisionIdea = revisionIdeaFor(previous, request, previousVersions, attachments);
  const revisionAnswers = revisionAnswersFor(previous, request, versionNumber, previousVersions, attachments);
  const gapQuestions = await planResearchGapQuestions(revisionIdea, revisionAnswers);
  return gapQuestions.find((question) => !answeredQuestionIds.includes(question.id)) ?? null;
}

export async function runRevisionAgent({
  previous,
  request,
  versionNumber,
  previousVersions = [],
  attachments = []
}: {
  previous: BuildVersion;
  request: string;
  versionNumber: number;
  previousVersions?: BuildVersion[];
  attachments?: AttachmentContext[];
}): Promise<BuildVersion> {
  const originalIdea = previous.output.idea;
  const revisionIdea = revisionIdeaFor(previous, request, previousVersions, attachments);
  const revisionAnswers = revisionAnswersFor(previous, request, versionNumber, previousVersions, attachments);

  const researchBrief = await runResearchAgent({
    idea: revisionIdea,
    answers: revisionAnswers,
    revisionRequest: request,
    previousVersions,
    attachments
  });
  const productSpec = await runSpecAgent(revisionIdea, revisionAnswers, researchBrief);
  const uiPlan = await runUiAgent(productSpec, revisionAnswers, researchBrief);
  const architecturePlan = await runArchitectureAgent(productSpec, uiPlan);
  const apiIntegrations = await runApiAgent(productSpec, revisionAnswers);
  const files = await runDeveloperAgent(productSpec, uiPlan, architecturePlan, apiIntegrations, {
    mode: "revision",
    request,
    originalIdea,
    previousAppCode:
      previous.generatedCode ||
      previous.files.find((file) => file.path === "src/App.tsx")?.content ||
      previous.output.generatedCode,
    historicalRequests: previousVersions.map(
      (version) => `Version ${version.versionNumber}: ${version.userRequest}\n${version.changeSummary}`
    ),
    attachmentNames: attachments.map((attachment) => attachment.name),
    attachmentSummaries: attachments.map((attachment) => attachment.summary || attachment.text || "").filter(Boolean),
    answeredContext: revisionAnswers.map((answer) => `${answer.question}: ${answer.answer}`)
  });
  const generatedCode = files.find((file) => file.path === "src/App.tsx")?.content || "";
  const qaReport = await runQaAgent(files);
  const storedRevisionAnswers = sanitizeAnswersForStorage(revisionAnswers);
  const baseOutput = {
    idea: originalIdea,
    answers: storedRevisionAnswers,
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
    "PM Agent": `Revision PM re-read the original prompt, ${previousVersions.length} historical version${previousVersions.length === 1 ? "" : "s"}, the current request, and ${attachments.length} uploaded file${attachments.length === 1 ? "" : "s"}.`,
    "Spec Agent": `${productSpec.features.length} features regenerated for ${productSpec.appName}.`,
    "UI Agent": `${uiPlan.screens.length} screens replanned around ${researchBrief.domain}.`,
    "Architecture Agent": "Architecture was regenerated instead of patching the prior component.",
    "API Agent": `${apiIntegrations.length} integration${apiIntegrations.length === 1 ? "" : "s"} selected with environment fallbacks.`,
    "Developer Agent": `${files.length} project files regenerated from the revised spec.`,
    "QA Agent": qaReport.passed ? "QA passed regenerated revision checks." : "QA found issues to review.",
    "Evaluation Agent": `${evaluationReport.score}/100 readiness score: ${evaluationReport.launchReadiness}`,
    "Revision Agent": `Full revision rebuild completed from current request: ${request.slice(0, 220)}${request.length > 220 ? "..." : ""}`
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
    userRequest: request,
    changeSummary: `Rebuilt the app through the full agent pipeline using the original brief, version history, current revision request, and uploaded context.`,
    generatedCode,
    files,
    output
  };
}
