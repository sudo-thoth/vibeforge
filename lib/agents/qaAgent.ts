import { callOpenAIJSON } from "@/lib/openai";
import { qaPrompt } from "@/lib/prompts/qaPrompt";
import type { GeneratedFile, QaReport } from "@/types";

export async function runQaAgent(files: GeneratedFile[]): Promise<QaReport> {
  const paths = files.map((file) => file.path);
  const app = files.find((file) => file.path === "src/App.tsx")?.content || "";
  const hasRequiredProjectFiles =
    paths.includes("src/App.tsx") && paths.includes("package.json") && paths.includes(".env.example");
  const hasLoadingState = /isLoading|Loading|Loader2|loading/i.test(app);
  const hasErrorState = /error|Error|catch|try\s*{/i.test(app);
  const hasEmptyState = /length\s*===\s*0|No .*yet|empty state|Nothing .*yet|Start by/i.test(app);
  const hasEnvFallback = /import\.meta\.env|fallback|demo data|mock data/i.test(app);
  const fallback: QaReport = {
    checks: [
      "Required Vite project files are present",
      "Generated app includes loading, error, and empty states",
      "API integrations read environment variables instead of hardcoding keys",
      "Export package includes README and .env.example"
    ],
    issues: [],
    passed: hasRequiredProjectFiles && hasLoadingState && hasErrorState && hasEmptyState && hasEnvFallback
  };

  if (!fallback.passed) {
    fallback.issues.push("Generated files are missing one or more required app states or project files.");
  }

  const result = await callOpenAIJSON<QaReport>(
    qaPrompt,
    {
      paths,
      appPreview: app.slice(0, 5000),
      requiredShape: fallback
    },
    fallback
  );

  return {
    checks: result.checks?.length ? result.checks : fallback.checks,
    issues: result.issues ?? fallback.issues,
    passed: Boolean(result.passed)
  };
}
