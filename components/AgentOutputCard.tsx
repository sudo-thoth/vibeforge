"use client";

import { ClipboardList } from "lucide-react";
import type { AgentName } from "@/types";

interface AgentOutputCardProps {
  title: AgentName;
  summary?: string;
}

export function AgentOutputCard({ title, summary }: AgentOutputCardProps) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-indigo-600" />
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{summary || "Waiting for this agent to run."}</p>
    </article>
  );
}
