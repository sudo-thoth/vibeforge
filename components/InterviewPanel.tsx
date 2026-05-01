"use client";

import { useState } from "react";
import { Bot, Hammer, MessageSquareMore } from "lucide-react";
import { QuestionCard } from "@/components/QuestionCard";
import type { AttachmentContext, InterviewQuestion, UserAnswer } from "@/types";

interface InterviewPanelProps {
  currentQuestion?: InterviewQuestion;
  pendingQuestion?: InterviewQuestion;
  answers: UserAnswer[];
  noMoreMessage?: string;
  needsDeeperPermission?: boolean;
  isBusy?: boolean;
  onAnswer: (question: InterviewQuestion, answer: string, attachments: AttachmentContext[]) => void;
  onContinue: () => void;
  onBuild: (finalNote?: string) => void;
  onGoDeeper: () => void;
}

export function InterviewPanel({
  currentQuestion,
  pendingQuestion,
  answers,
  noMoreMessage,
  needsDeeperPermission,
  isBusy,
  onAnswer,
  onContinue,
  onBuild,
  onGoDeeper
}: InterviewPanelProps) {
  const [finalNote, setFinalNote] = useState("");

  return (
    <section className="rounded-lg border border-slate-200 bg-white/90 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-amber-50 text-amber-700">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-950">PM interview</h2>
            <p className="text-sm text-slate-500">One question at a time</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {answers.length} answered
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {currentQuestion && (
          <QuestionCard
            question={currentQuestion}
            disabled={isBusy}
            onSubmit={(answer, attachments) => onAnswer(currentQuestion, answer, attachments)}
          />
        )}

        {pendingQuestion && !currentQuestion && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-4">
            <div className="flex items-start gap-3">
              <MessageSquareMore className="mt-0.5 h-5 w-5 text-indigo-700" />
              <div>
                <p className="text-sm font-semibold text-indigo-900">
                  Do you want me to continue asking questions or start building?
                </p>
                <p className="mt-1 text-sm text-indigo-700">Next queued question: {pendingQuestion.question}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onContinue}
                disabled={isBusy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100"
              >
                Continue asking
                <MessageSquareMore className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onBuild()}
                disabled={isBusy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Start building
                <Hammer className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {needsDeeperPermission && !currentQuestion && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">
              I can ask deeper follow-ups, or I can start building with what I have.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onGoDeeper}
                disabled={isBusy}
                className="inline-flex flex-1 items-center justify-center rounded-md border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-100"
              >
                Ask deeper follow-ups
              </button>
              <button
                type="button"
                onClick={() => onBuild()}
                disabled={isBusy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Start building
                <Hammer className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {noMoreMessage && !currentQuestion && !pendingQuestion && !needsDeeperPermission && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">{noMoreMessage}</p>
            <textarea
              value={finalNote}
              onChange={(event) => setFinalNote(event.target.value)}
              rows={3}
              disabled={isBusy}
              className="mt-3 w-full resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              placeholder="Add final constraints, preferences, or edge cases..."
            />
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => onBuild(finalNote)}
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Start building
                <Hammer className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {!currentQuestion && !pendingQuestion && !noMoreMessage && !needsDeeperPermission && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
            <p className="text-sm text-slate-500">Enter an idea to start the PM interview.</p>
          </div>
        )}
      </div>
    </section>
  );
}
