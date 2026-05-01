export type AgentName =
  | "PM Agent"
  | "Spec Agent"
  | "UI Agent"
  | "Architecture Agent"
  | "API Agent"
  | "Developer Agent"
  | "QA Agent"
  | "Evaluation Agent"
  | "Revision Agent";

export type AgentStatus = "idle" | "running" | "complete" | "error";

export interface AgentTimelineItem {
  name: AgentName;
  status: AgentStatus;
  summary?: string;
  color: string;
}

export interface InterviewQuestion {
  id: string;
  question: string;
  whyItMatters: string;
  suggestedAnswers: string[];
  followUpOf?: string;
  isFollowUp?: boolean;
}

export interface UserAnswer {
  questionId: string;
  question: string;
  answer: string;
  timestamp: string;
  attachments?: AttachmentContext[];
}

export interface InterviewTurn {
  question: InterviewQuestion;
  answer?: UserAnswer;
}

export interface InterviewResponse {
  question?: InterviewQuestion;
  plannedQuestions: InterviewQuestion[];
  shouldAskBuildChoice: boolean;
  needsDeeperPermission?: boolean;
  noMoreQuestionsMessage?: string;
  followUpCount: number;
  maxFollowUps: number;
}

export interface ApiIntegration {
  name: "OpenWeather" | "OpenAI" | "Spoonacular" | "Mapbox" | "Stripe";
  envVar: string;
  purpose: string;
  setupInstructions: string;
  fallbackBehavior: string;
  clientSafe: boolean;
}

export interface AttachmentContext {
  id: string;
  name: string;
  type: string;
  size: number;
  kind: "image" | "text" | "file";
  text?: string;
  dataUrl?: string;
  summary?: string;
}

export interface RevisionChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  attachments?: AttachmentContext[];
  versionId?: string;
}

export interface ResearchBrief {
  domain: string;
  terminology: string[];
  expectedFeatures: string[];
  dataFields: string[];
  workflows: string[];
  safetyNotes: string[];
  visualReferences: string[];
}

export interface ProductSpec {
  appName: string;
  oneLiner: string;
  targetUsers: string[];
  coreProblem: string;
  primaryWorkflow: string[];
  features: string[];
  nonGoals: string[];
  successCriteria: string[];
}

export interface UiPlan {
  visualDirection: string;
  screens: string[];
  components: string[];
  interactionNotes: string[];
  accessibilityNotes: string[];
}

export interface ArchitecturePlan {
  frontend: string[];
  state: string[];
  dataModel: string[];
  integrations: string[];
  risks: string[];
}

export interface GeneratedFile {
  path: string;
  content: string;
}

export interface QaReport {
  checks: string[];
  issues: string[];
  passed: boolean;
}

export interface EvaluationReport {
  score: number;
  strengths: string[];
  improvements: string[];
  launchReadiness: string;
}

export interface PipelineOutput {
  idea: string;
  answers: UserAnswer[];
  researchBrief?: ResearchBrief;
  productSpec: ProductSpec;
  uiPlan: UiPlan;
  architecturePlan: ArchitecturePlan;
  apiIntegrations: ApiIntegration[];
  files: GeneratedFile[];
  generatedCode: string;
  qaReport: QaReport;
  evaluationReport: EvaluationReport;
  agentSummaries: Record<AgentName, string>;
}

export interface BuildVersion {
  id: string;
  versionNumber: number;
  timestamp: string;
  userRequest: string;
  changeSummary: string;
  generatedCode: string;
  files: GeneratedFile[];
  output: PipelineOutput;
}

export interface StoredProject {
  id: string;
  idea: string;
  createdAt: string;
  updatedAt: string;
  answers: UserAnswer[];
  revisionMessages?: RevisionChatMessage[];
  versions: BuildVersion[];
  activeVersionId?: string;
}

export interface RevisionResult {
  needsClarification: boolean;
  clarificationQuestion?: string;
  version?: BuildVersion;
}
