"use client";

import { Lightbulb } from "lucide-react";
import { PromptComposer } from "@/components/PromptComposer";
import type { AttachmentContext } from "@/types";

interface IdeaInputProps {
  idea: string;
  onIdeaChange: (idea: string) => void;
  onStart: (idea: string, attachments: AttachmentContext[]) => void;
  disabled?: boolean;
  variant?: "compact" | "wide";
}

export function IdeaInput({ idea, onIdeaChange, onStart, disabled, variant = "compact" }: IdeaInputProps) {
  const isWide = variant === "wide";

  return (
    <section className={`rounded-lg border border-slate-200 bg-white shadow-sm ${isWide ? "p-6" : "p-4"}`}>
      <div className="flex items-center gap-2">
        <div className={`${isWide ? "h-11 w-11" : "h-9 w-9"} flex shrink-0 items-center justify-center rounded-md bg-indigo-50 text-indigo-600`}>
          <Lightbulb className={isWide ? "h-6 w-6" : "h-5 w-5"} />
        </div>
        <div>
          <h1 className={`${isWide ? "text-2xl" : "text-lg"} font-semibold text-slate-950`}>VibeForge</h1>
          <p className={`${isWide ? "text-base" : "text-sm"} text-slate-500`}>AI software company simulator</p>
        </div>
      </div>

      <div className={isWide ? "mt-6" : "mt-4"}>
        <label className="mb-2 block text-sm font-medium text-slate-700">Product idea</label>
        <PromptComposer
          value={idea}
          onChange={onIdeaChange}
          onSubmit={onStart}
          disabled={disabled}
          placeholder="Build me a gym tracking app, or attach files/screenshots for context..."
          submitLabel="Start PM"
          accent="indigo"
          multiline
          clearOnSubmit={false}
          layout={isWide ? "auto" : "stacked"}
          rows={isWide ? 6 : 5}
        />
        <p className={`${isWide ? "mt-3 text-sm" : "mt-2 text-xs"} leading-5 text-slate-500`}>
          Attach specs, screenshots, notes, or use the microphone to dictate the initial V1 prompt.
        </p>
      </div>
    </section>
  );
}
