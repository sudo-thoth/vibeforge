import type { GeneratedFile } from "@/types";

export function ensureGeneratedProjectSupportFiles(files: GeneratedFile[]) {
  const hasViteEnv = files.some((file) => file.path === "src/vite-env.d.ts");

  if (hasViteEnv) {
    return files;
  }

  return [
    ...files,
    {
      path: "src/vite-env.d.ts",
      content: `/// <reference types="vite/client" />
`
    }
  ];
}
