"use client";

import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import type { AgentTimelineItem } from "@/types";

interface AgentTimelineProps {
  items: AgentTimelineItem[];
}

function statusIcon(status: AgentTimelineItem["status"]) {
  if (status === "running") {
    return <Loader2 className="h-4 w-4 animate-spin" />;
  }
  if (status === "complete") {
    return <CheckCircle2 className="h-4 w-4" />;
  }
  if (status === "error") {
    return <XCircle className="h-4 w-4" />;
  }
  return <Circle className="h-4 w-4" />;
}

export function AgentTimeline({ items }: AgentTimelineProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-950">Agent timeline</h2>
        <span className="text-xs font-medium text-slate-500">Pipeline</span>
      </div>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <div key={item.name} className="flex gap-3">
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
              style={{ background: item.color }}
            >
              {statusIcon(item.status)}
            </div>
            <div className="min-w-0 flex-1 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600">
                  {item.status}
                </span>
              </div>
              {item.summary && <p className="mt-1 text-xs leading-5 text-slate-500">{item.summary}</p>}
              {item.status === "running" && (
                <div className="mt-2 flex items-center gap-1 text-xs font-medium text-slate-500">
                  Agent thinking
                  <span className="thinking-dot">.</span>
                  <span className="thinking-dot">.</span>
                  <span className="thinking-dot">.</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
