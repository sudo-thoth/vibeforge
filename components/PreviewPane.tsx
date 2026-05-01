"use client";

import { useMemo, useState } from "react";
import { Check, Clipboard, Download, ExternalLink, MonitorPlay, Rocket } from "lucide-react";
import type { BuildVersion } from "@/types";

interface PreviewPaneProps {
  version: BuildVersion | null;
  onExport: () => void;
  onDeploy: () => void;
  onRunLocal: () => void;
  isExporting?: boolean;
  isDeploying?: boolean;
  isStartingLocalPreview?: boolean;
  deployMessage?: string;
  localPreviewMessage?: string;
  localPreviewUrl?: string;
}

function normalizePreviewCode(code: string) {
  return code
    .replace(/export default function App/g, "function App")
    .replace(/export default App;?/g, "")
    .replace(/import\s+["'][.][^"']+["'];?\n/g, "")
    .replaceAll("import.meta.env.", "(import.meta.env || {}).");
}

function buildSrcDoc(code: string) {
  const previewCode = normalizePreviewCode(code);
  const importMap = {
    imports: {
      react: "https://esm.sh/react@19.0.0?dev",
      "react-dom/client": "https://esm.sh/react-dom@19.0.0/client?dev",
      axios: "https://esm.sh/axios@1.7.9",
      "framer-motion": "https://esm.sh/framer-motion@12.0.0?deps=react@19.0.0",
      "lucide-react": "https://esm.sh/lucide-react@0.468.0?deps=react@19.0.0",
      recharts: "https://esm.sh/recharts@2.15.0?deps=react@19.0.0,react-dom@19.0.0",
      zustand: "https://esm.sh/zustand@5.0.0?deps=react@19.0.0"
    }
  };

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <script src="https://cdn.tailwindcss.com"></script>
    <script type="importmap">${JSON.stringify(importMap)}</script>
    <style>
      body { margin: 0; min-width: 320px; background: #f1f5f9; }
      #root { min-height: 100vh; }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
    <script type="text/babel" data-type="module" data-presets="typescript,react">
      import { createRoot } from "react-dom/client";
      ${previewCode}
      createRoot(document.getElementById("root")).render(<App />);
    </script>
  </body>
</html>`;
}

export function PreviewPane({
  version,
  onExport,
  onDeploy,
  onRunLocal,
  isExporting,
  isDeploying,
  isStartingLocalPreview,
  deployMessage,
  localPreviewMessage,
  localPreviewUrl
}: PreviewPaneProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const previewCode = version?.generatedCode || version?.files.find((file) => file.path === "src/App.tsx")?.content || "";
  const srcDoc = useMemo(() => (version ? buildSrcDoc(previewCode) : ""), [previewCode, version]);

  async function copyLocalPreviewUrl() {
    if (!localPreviewUrl) {
      return;
    }

    await navigator.clipboard.writeText(localPreviewUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1400);
  }

  return (
    <section className="flex min-h-[720px] flex-col rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Live preview</h2>
            <p className="text-sm text-slate-500">
              {version ? `Version ${version.versionNumber}` : "No app generated yet"}
            </p>
          </div>
          <ExternalLink className="h-5 w-5 text-slate-400" />
        </div>

        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-600">
          Test in the frame below first. If it is blank or you want the real Vite app, click Run Local.
          Export ZIP is for manual project download; Deploy is only for Vercel.
        </p>

        <div className="grid gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={onRunLocal}
            disabled={!version || isStartingLocalPreview}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <MonitorPlay className="h-4 w-4" />
            {isStartingLocalPreview ? "Starting" : "Run Local"}
          </button>
          <button
            type="button"
            onClick={onExport}
            disabled={!version || isExporting}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Download className="h-4 w-4" />
            {isExporting ? "Exporting" : "Export"}
          </button>
          <button
            type="button"
            onClick={onDeploy}
            disabled={!version || isDeploying}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Rocket className="h-4 w-4" />
            {isDeploying ? "Deploying" : "Deploy"}
          </button>
        </div>

        {localPreviewMessage && (
          <div className="rounded-md border border-slate-300 bg-white p-3 text-sm leading-6 text-slate-700">
            <p>{localPreviewMessage}</p>
            {localPreviewUrl && (
              <div className="mt-3 flex flex-col gap-2">
                <code className="block overflow-x-auto rounded bg-slate-100 px-3 py-2 text-xs text-slate-700">
                  {localPreviewUrl}
                </code>
                <div className="grid gap-2 sm:grid-cols-2">
                  <a
                    href={localPreviewUrl}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Open in this tab
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={copyLocalPreviewUrl}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {copiedUrl ? <Check className="h-4 w-4 text-emerald-600" /> : <Clipboard className="h-4 w-4" />}
                    {copiedUrl ? "Copied" : "Copy URL"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {deployMessage && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">
            {deployMessage}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 bg-slate-100 p-3">
        {version ? (
          <iframe
            key={version.id}
            title="Generated app preview"
            srcDoc={srcDoc}
            sandbox="allow-scripts allow-forms allow-same-origin"
            className="h-full min-h-[620px] w-full rounded-md border border-slate-300 bg-white"
          />
        ) : (
          <div className="flex h-full min-h-[620px] items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <div>
              <p className="text-sm font-semibold text-slate-700">Preview waiting for Developer Agent</p>
              <p className="mt-2 text-sm text-slate-500">Complete the interview and start the pipeline.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
