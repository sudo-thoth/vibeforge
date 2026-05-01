"use client";

import { CheckCircle2, Code2, PlugZap, ShieldCheck } from "lucide-react";
import type { BuildVersion } from "@/types";

interface BuildSummaryProps {
  version: BuildVersion | null;
}

export function BuildSummary({ version }: BuildSummaryProps) {
  if (!version) {
    return (
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-950">Build summary</h2>
        <p className="mt-3 text-sm text-slate-500">The agent outputs will appear after generation.</p>
      </section>
    );
  }

  const output = version.output;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Build summary</h2>
          <p className="text-sm text-slate-500">{output.productSpec.appName}</p>
        </div>
        <div className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">
          {output.evaluationReport.score}/100
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-slate-50 p-3">
          <Code2 className="h-4 w-4 text-indigo-600" />
          <p className="mt-2 text-sm font-semibold text-slate-800">{version.files.length} files</p>
          <p className="text-xs text-slate-500">Export package</p>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <PlugZap className="h-4 w-4 text-amber-600" />
          <p className="mt-2 text-sm font-semibold text-slate-800">{output.apiIntegrations.length} APIs</p>
          <p className="text-xs text-slate-500">With fallbacks</p>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <p className="mt-2 text-sm font-semibold text-slate-800">{output.qaReport.passed ? "Passed" : "Review"}</p>
          <p className="text-xs text-slate-500">QA status</p>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="text-sm font-semibold text-slate-900">Core features</h3>
        <div className="mt-2 space-y-2">
          {output.productSpec.features.slice(0, 5).map((feature) => (
            <div key={feature} className="flex gap-2 text-sm leading-5 text-slate-600">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {feature}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3">
        <p className="text-sm font-semibold text-slate-900">Deploy instructions</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Export the ZIP, push it to a repository, import it in Vercel, set environment variables from .env.example,
          and deploy with npm run build.
        </p>
      </div>
    </section>
  );
}
