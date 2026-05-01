import { callOpenAIMultimodalJSON } from "@/lib/openai";
import { researchPrompt } from "@/lib/prompts/researchPrompt";
import type { AttachmentContext, BuildVersion, ResearchBrief, UserAnswer } from "@/types";

const stopWords = new Set([
  "build",
  "make",
  "create",
  "app",
  "application",
  "tracker",
  "dashboard",
  "system",
  "please",
  "user",
  "users",
  "should",
  "could",
  "would",
  "with",
  "that",
  "this",
  "from",
  "have",
  "need",
  "needs",
  "include",
  "including",
  "feature",
  "features"
]);

function sourceText(input: {
  idea: string;
  answers: UserAnswer[];
  revisionRequest?: string;
  previousVersions?: BuildVersion[];
  attachments?: AttachmentContext[];
}) {
  return [
    input.idea,
    input.revisionRequest,
    ...input.answers.map((answer) => `${answer.question} ${answer.answer}`),
    ...(input.previousVersions ?? []).map((version) => `${version.userRequest} ${version.changeSummary}`),
    ...(input.attachments ?? []).map((file) => `${file.name} ${file.summary ?? ""} ${file.text ?? ""}`)
  ]
    .filter(Boolean)
    .join("\n");
}

function titleCase(value: string) {
  return value
    .replace(/[^a-zA-Z0-9 /-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function unique(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function keywordPhrases(text: string) {
  const matches = text
    .toLowerCase()
    .match(/[a-z][a-z0-9/-]*(?:\s+[a-z][a-z0-9/-]*){0,2}/g) ?? [];

  return unique(
    matches
      .map((match) =>
        match
          .split(/\s+/)
          .filter((word) => word.length > 2 && !stopWords.has(word))
          .join(" ")
      )
      .filter((match) => match.length > 3)
  );
}

function sentenceFragments(text: string) {
  return unique(
    text
      .split(/[\n.;]+/)
      .map((part) => part.replace(/^[-*\d.\s]+/, "").trim())
      .filter((part) => part.length > 12)
  );
}

function deriveDomain(text: string) {
  const first = text
    .split(/\n+/)[0]
    ?.replace(/^["']?i\s+tried.*$/i, "")
    .replace(/^build\s+(me\s+)?/i, "")
    .replace(/\b(app|application)\b/gi, "")
    .trim();

  if (first && first.length > 4) {
    return titleCase(first.split(/[.;]/)[0].slice(0, 80));
  }

  const phrase = keywordPhrases(text)[0];
  return phrase ? titleCase(phrase) : "Custom Web Application";
}

function deriveFeatures(text: string) {
  const fragments = sentenceFragments(text).filter((fragment) =>
    /(track|log|add|edit|delete|show|view|alert|notify|search|upload|attach|schedule|calendar|database|autocomplete|autofill|check|export|deploy|preview|chat|revise|history)/i.test(fragment)
  );

  return unique(fragments.map((fragment) => fragment.slice(0, 120))).slice(0, 8);
}

function deriveFields(text: string) {
  const explicit = text.match(/(?:fields?|details?|things?|data)\s+(?:like|such as|including)\s+([^.\n]+)/gi) ?? [];
  const explicitTerms = explicit.flatMap((match) =>
    match
      .replace(/^[^:]*?(like|such as|including)\s+/i, "")
      .split(/,| and |\/|;/)
      .map(titleCase)
  );
  const keywordTerms = keywordPhrases(text)
    .filter((phrase) => /(name|title|type|status|date|time|amount|unit|note|description|image|photo|profile|schedule|category|priority|alert|warning|database|brand|formal|generic)/i.test(phrase))
    .map(titleCase);

  return unique([...explicitTerms, ...keywordTerms]).slice(0, 10);
}

function deriveWorkflows(text: string, domain: string, features: string[]) {
  const fragments = sentenceFragments(text).filter((fragment) =>
    /(when|after|before|then|allow|click|open|start|add|edit|delete|review|mark|search|choose|upload|revise|restore|export|deploy)/i.test(fragment)
  );

  const workflows = unique([...fragments, ...features]).slice(0, 6);
  if (workflows.length > 0) {
    return workflows;
  }

  return [`Create a ${domain} item`, `Review current ${domain} status`, `Update or complete a saved item`];
}

function fallbackResearch(input: {
  idea: string;
  answers: UserAnswer[];
  revisionRequest?: string;
  previousVersions?: BuildVersion[];
  attachments?: AttachmentContext[];
}): ResearchBrief {
  const text = sourceText(input);
  const domain = deriveDomain(text);
  const features = deriveFeatures(text);
  const fields = deriveFields(text);
  const terms = keywordPhrases(text).map(titleCase).slice(0, 14);
  const workflows = deriveWorkflows(text, domain, features);

  return {
    domain,
    terminology: terms.length ? terms : [domain, "Item", "Status", "Schedule", "History"],
    expectedFeatures: features.length
      ? features
      : [`Create and edit ${domain} entries`, `Review ${domain} status`, `Search and filter saved entries`, "Useful empty, loading, and error states"],
    dataFields: fields.length ? fields : ["Name", "Status", "Details", "Notes", "Scheduled date"],
    workflows,
    safetyNotes: ["Keep external API keys in environment variables and use fallbacks when missing"],
    visualReferences: (input.attachments ?? []).map((file) => `User supplied ${file.kind} reference: ${file.name}`)
  };
}

export async function runResearchAgent(input: {
  idea: string;
  answers: UserAnswer[];
  revisionRequest?: string;
  previousVersions?: BuildVersion[];
  attachments?: AttachmentContext[];
}): Promise<ResearchBrief> {
  const attachments = input.attachments ?? [];
  const fallback = fallbackResearch(input);
  const imageDataUrls = attachments
    .filter((file) => file.kind === "image" && file.dataUrl)
    .map((file) => file.dataUrl!);
  const textPayload = JSON.stringify(
    {
      idea: input.idea,
      answers: input.answers,
      revisionRequest: input.revisionRequest,
      previousVersions: input.previousVersions?.map((version) => ({
        versionNumber: version.versionNumber,
        userRequest: version.userRequest,
        changeSummary: version.changeSummary,
        productSpec: version.output.productSpec,
        researchBrief: version.output.researchBrief
      })),
      attachments: attachments.map((file) => ({
        name: file.name,
        type: file.type,
        kind: file.kind,
        text: file.text?.slice(0, 7000),
        summary: file.summary
      })),
      requiredShape: fallback
    },
    null,
    2
  );

  const result = await callOpenAIMultimodalJSON<ResearchBrief>(researchPrompt, textPayload, imageDataUrls, fallback);

  return {
    ...fallback,
    ...result,
    terminology: result.terminology?.length ? result.terminology : fallback.terminology,
    expectedFeatures: result.expectedFeatures?.length ? result.expectedFeatures : fallback.expectedFeatures,
    dataFields: result.dataFields?.length ? result.dataFields : fallback.dataFields,
    workflows: result.workflows?.length ? result.workflows : fallback.workflows,
    safetyNotes: result.safetyNotes?.length ? result.safetyNotes : fallback.safetyNotes,
    visualReferences: result.visualReferences?.length ? result.visualReferences : fallback.visualReferences
  };
}
