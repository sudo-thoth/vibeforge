import { callOpenAIJSON } from "@/lib/openai";
import { runResearchAgent } from "@/lib/agents/researchAgent";
import { pmPrompt } from "@/lib/prompts/pmPrompt";
import type { InterviewQuestion, InterviewResponse, ResearchBrief, UserAnswer } from "@/types";

interface PMRequest {
  idea: string;
  answers: UserAnswer[];
  askedQuestionIds: string[];
  followUpCount: number;
  maxFollowUps: number;
  continueDeeper?: boolean;
  buildIntent?: boolean;
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 32);
}

function baseQuestions(idea: string): InterviewQuestion[] {
  const topic = idea.trim() || "this product";
  return [
    {
      id: "primary-user",
      question: `Who is the primary user for ${topic}?`,
      whyItMatters: "The main user determines workflows, data, tone, and which features should be first-class.",
      suggestedAnswers: ["Busy professionals", "Small business owners", "Students", "A solo founder using it personally"]
    },
    {
      id: "core-outcome",
      question: "What is the most important outcome the user should achieve in the first session?",
      whyItMatters: "A clear first-session win keeps the generated app focused instead of becoming a generic dashboard.",
      suggestedAnswers: ["Track a new record", "Get a recommendation", "Plan a schedule", "Compare progress"]
    },
    {
      id: "must-have-features",
      question: "Which three features are must-haves for the first version?",
      whyItMatters: "This sets scope for the Developer Agent and prevents unnecessary screens from crowding the app.",
      suggestedAnswers: ["Dashboard, history, reminders", "Search, save, export", "Planner, analytics, AI tips"]
    },
    {
      id: "data-model",
      question: "What data should the app save or remember between visits?",
      whyItMatters: "Persistent data shapes state management, forms, charts, and version-safe behavior.",
      suggestedAnswers: ["User entries", "Goals and preferences", "Favorites", "No saved data"]
    },
    {
      id: "integrations",
      question: "Should the app use any external API or AI capability?",
      whyItMatters: "Integrations affect environment variables, loading states, fallback data, and export instructions.",
      suggestedAnswers: ["OpenAI recommendations", "Weather/location data", "Payments", "No external API"]
    },
    {
      id: "visual-style",
      question: "What should the interface feel like?",
      whyItMatters: "The UI Agent uses this to select density, contrast, typography scale, and component emphasis.",
      suggestedAnswers: ["Clean and professional", "Dark and technical", "Bright and playful", "Minimal mobile-first"]
    },
    {
      id: "success-metric",
      question: "How would you know this generated app is successful?",
      whyItMatters: "Success criteria guide QA and evaluation instead of only checking whether code was produced.",
      suggestedAnswers: ["Users complete a workflow quickly", "Data is easy to understand", "It looks deployable", "It supports revisions"]
    }
  ];
}

function isVagueAnswer(answer: string) {
  const normalized = answer.trim().toLowerCase();
  if (normalized.length < 10) {
    return true;
  }

  return ["idk", "not sure", "whatever", "anything", "you decide", "maybe", "yes", "no"].includes(normalized);
}

function followUpQuestion(lastAnswer: UserAnswer, count: number): InterviewQuestion {
  return {
    id: `follow-up-${slug(lastAnswer.questionId)}-${count + 1}`,
    question: `Can you make that more specific for "${lastAnswer.question}"?`,
    whyItMatters: "Specific product constraints help the agents preserve intent when generating code and revisions.",
    suggestedAnswers: [
      "Give one concrete example",
      "Name the user scenario",
      "List the top constraint",
      "State what should not be built"
    ],
    followUpOf: lastAnswer.questionId,
    isFollowUp: true
  };
}

function answerCorpus(answers: UserAnswer[]) {
  return answers
    .map((answer) => `${answer.question}\n${answer.answer}\n${answer.attachments?.map((file) => `${file.name} ${file.summary ?? ""} ${file.text ?? ""}`).join("\n") ?? ""}`)
    .join("\n")
    .toLowerCase();
}

function hasCoverage(corpus: string, terms: string[]) {
  return terms.some((term) => corpus.includes(term.toLowerCase()));
}

function gapQuestionsFromResearch(idea: string, answers: UserAnswer[], research: ResearchBrief): InterviewQuestion[] {
  const corpus = `${idea}\n${answerCorpus(answers)}`;
  const gaps: InterviewQuestion[] = [];

  const expected = research.expectedFeatures.slice(0, 6);
  const missingFeature = expected.find((feature) => !hasCoverage(corpus, feature.split(/\W+/).filter((word) => word.length > 4).slice(0, 3)));
  if (missingFeature) {
    gaps.push({
      id: `research-gap-feature-${slug(missingFeature)}`,
      question: `Research suggests apps like this often include "${missingFeature}". Should this app include it, and how?`,
      whyItMatters:
        "This closes the gap between the user interview and common expectations for this product category before code is generated.",
      suggestedAnswers: ["Yes, include it in v1", "Keep it as a secondary feature", "No, explicitly exclude it"]
    });
  }

  const missingField = research.dataFields.find((field) => !hasCoverage(corpus, field.split(/\W+/).filter((word) => word.length > 3).slice(0, 2)));
  if (missingField) {
    gaps.push({
      id: `research-gap-field-${slug(missingField)}`,
      question: `What should the app capture for "${missingField}"?`,
      whyItMatters:
        "Research-derived data fields determine forms, state shape, validation, empty states, and realistic generated UI.",
      suggestedAnswers: ["Required field", "Optional field", "Do not capture it"]
    });
  }

  const missingWorkflow = research.workflows.find((workflow) => !hasCoverage(corpus, workflow.split(/\W+/).filter((word) => word.length > 4).slice(0, 3)));
  if (missingWorkflow) {
    gaps.push({
      id: `research-gap-workflow-${slug(missingWorkflow)}`,
      question: `How should the "${missingWorkflow}" workflow behave?`,
      whyItMatters:
        "Workflow gaps are expensive to fix after generation, so the PM Agent resolves them before the build pipeline starts.",
      suggestedAnswers: ["Make it primary", "Make it available but secondary", "Skip it for the first version"]
    });
  }

  if (research.visualReferences.length > 0 && !hasCoverage(corpus, ["visual", "style", "layout", "reference", "screenshot"])) {
    gaps.push({
      id: "research-gap-visual-reference",
      question: "Which visual details from the uploaded references should the generated UI imitate?",
      whyItMatters:
        "Uploaded screenshots/files can imply layout, density, terminology, and interaction patterns that the generated UI should preserve.",
      suggestedAnswers: ["Layout and card structure", "Color and typography", "Specific screens/features"]
    });
  }

  return gaps.slice(0, 6);
}

export async function planResearchGapQuestions(idea: string, answers: UserAnswer[]) {
  const attachments = answers.flatMap((answer) => answer.attachments ?? []);
  const research = await runResearchAgent({ idea, answers, attachments });
  return gapQuestionsFromResearch(idea, answers, research);
}

export async function planInterview(idea: string): Promise<InterviewQuestion[]> {
  const fallback = { questions: baseQuestions(idea) };
  const result = await callOpenAIJSON<{ questions: InterviewQuestion[] }>(
    pmPrompt,
    {
      task: "Plan 3 to 8 product discovery questions for this idea.",
      idea,
      requiredShape: fallback
    },
    fallback
  );

  const questions = Array.isArray(result.questions) ? result.questions : fallback.questions;
  return questions.slice(0, 8).map((question, index) => ({
    id: question.id || `pm-question-${index + 1}`,
    question: question.question,
    whyItMatters: question.whyItMatters,
    suggestedAnswers: question.suggestedAnswers?.slice(0, 4) ?? [],
    followUpOf: question.followUpOf,
    isFollowUp: question.isFollowUp
  }));
}

export async function getNextInterviewQuestion(request: PMRequest): Promise<InterviewResponse> {
  const plannedQuestions = await planInterview(request.idea);
  const lastAnswer = request.answers[request.answers.length - 1];
  const currentMaxFollowUps = request.continueDeeper ? request.maxFollowUps + 10 : request.maxFollowUps;

  if (lastAnswer && isVagueAnswer(lastAnswer.answer)) {
    if (request.followUpCount >= currentMaxFollowUps) {
      return {
        plannedQuestions,
        shouldAskBuildChoice: true,
        needsDeeperPermission: true,
        followUpCount: request.followUpCount,
        maxFollowUps: currentMaxFollowUps
      };
    }

    return {
      question: followUpQuestion(lastAnswer, request.followUpCount),
      plannedQuestions,
      shouldAskBuildChoice: true,
      followUpCount: request.followUpCount + 1,
      maxFollowUps: currentMaxFollowUps
    };
  }

  const answeredIds = new Set(request.answers.map((answer) => answer.questionId));
  const askedIds = new Set(request.askedQuestionIds);
  const nextQuestion = plannedQuestions.find((question) => !answeredIds.has(question.id) && !askedIds.has(question.id));

  if (!nextQuestion) {
    const researchGapQuestions = await planResearchGapQuestions(request.idea, request.answers);
    const nextGapQuestion = researchGapQuestions.find((question) => !answeredIds.has(question.id) && !askedIds.has(question.id));

    if (nextGapQuestion) {
      return {
        question: nextGapQuestion,
        plannedQuestions: [...plannedQuestions, ...researchGapQuestions],
        shouldAskBuildChoice: true,
        followUpCount: request.followUpCount,
        maxFollowUps: currentMaxFollowUps
      };
    }

    return {
      plannedQuestions,
      shouldAskBuildChoice: true,
      noMoreQuestionsMessage: "I don't have more questions. Anything else you want to add?",
      followUpCount: request.followUpCount,
      maxFollowUps: currentMaxFollowUps
    };
  }

  if (request.buildIntent) {
    const researchGapQuestions = await planResearchGapQuestions(request.idea, request.answers);
    const nextGapQuestion = researchGapQuestions.find((question) => !answeredIds.has(question.id));

    if (nextGapQuestion) {
      return {
        question: nextGapQuestion,
        plannedQuestions: [...plannedQuestions, ...researchGapQuestions],
        shouldAskBuildChoice: true,
        followUpCount: request.followUpCount,
        maxFollowUps: currentMaxFollowUps
      };
    }
  }

  return {
    question: nextQuestion,
    plannedQuestions,
    shouldAskBuildChoice: request.answers.length > 0,
    followUpCount: request.followUpCount,
    maxFollowUps: currentMaxFollowUps
  };
}
