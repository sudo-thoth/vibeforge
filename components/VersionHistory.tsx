"use client";

import { Clock3, RotateCcw, ScanEye } from "lucide-react";
import type { BuildVersion } from "@/types";

interface VersionHistoryProps {
  versions: BuildVersion[];
  activeVersionId?: string;
  onPreview: (versionId: string) => void;
  onRestore: (version: BuildVersion) => void;
}

export function VersionHistory({ versions, activeVersionId, onPreview, onRestore }: VersionHistoryProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-950">Version history</h2>
        <span className="text-xs font-medium text-slate-500">{versions.length} saved</span>
      </div>

      <div className="mt-4 space-y-3">
        {versions.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
            Every generated build and revision will appear here.
          </div>
        ) : (
          versions
            .slice()
            .sort((a, b) => b.versionNumber - a.versionNumber)
            .map((version) => (
              <article
                key={version.id}
                className={`rounded-lg border p-3 ${
                  activeVersionId === version.id ? "border-indigo-300 bg-indigo-50" : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Version {version.versionNumber}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <Clock3 className="h-3.5 w-3.5" />
                      {new Date(version.timestamp).toLocaleString()}
                    </p>
                  </div>
                  {activeVersionId === version.id && (
                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm leading-5 text-slate-600">{version.changeSummary}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onPreview(version.id)}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ScanEye className="h-4 w-4" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestore(version)}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Restore
                  </button>
                </div>
              </article>
            ))
        )}
      </div>
    </section>
  );
}
