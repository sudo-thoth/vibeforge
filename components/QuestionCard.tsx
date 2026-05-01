"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { PromptComposer } from "@/components/PromptComposer";
import type { AttachmentContext, InterviewQuestion } from "@/types";

interface QuestionCardProps {
  question: InterviewQuestion;
  onSubmit: (answer: string, attachments: AttachmentContext[]) => void;
  disabled?: boolean;
}

export function QuestionCard({ question, onSubmit, disabled }: QuestionCardProps) {
  const [answer, setAnswer] = useState("");

  function submit(nextAnswer = answer, attachments: AttachmentContext[] = []) {
    if (!nextAnswer.trim() && attachments.length === 0) {
      return;
    }

    onSubmit(nextAnswer.trim(), attachments);
    setAnswer("");
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            {question.isFollowUp ? "PM follow-up" : "PM question"}
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-950">{question.question}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{question.whyItMatters}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {question.suggestedAnswers.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => setAnswer(suggestion)}
            disabled={disabled}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <PromptComposer
          value={answer}
          onChange={setAnswer}
          onSubmit={submit}
          disabled={disabled}
          placeholder="Type anything..."
          submitLabel="Answer"
          accent="emerald"
        />
      </div>
    </div>
  );
}
