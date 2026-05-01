"use client";

import { useState } from "react";
import { Bot, Paperclip, UserRound } from "lucide-react";
import { PromptComposer } from "@/components/PromptComposer";
import type { AttachmentContext, BuildVersion, RevisionChatMessage } from "@/types";

interface RevisionChatProps {
  activeVersion: BuildVersion | null;
  allVersions: BuildVersion[];
  nextVersionNumber: number;
  messages: RevisionChatMessage[];
  onMessagesChange: (messages: RevisionChatMessage[]) => void;
  onRevisionComplete: (version: BuildVersion, messages: RevisionChatMessage[]) => void;
}

function createMessage(
  role: RevisionChatMessage["role"],
  content: string,
  attachments?: AttachmentContext[],
  versionId?: string
): RevisionChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    attachments,
    versionId,
    timestamp: new Date().toISOString()
  };
}

export function RevisionChat({
  activeVersion,
  allVersions,
  nextVersionNumber,
  messages = [],
  onMessagesChange,
  onRevisionComplete
}: RevisionChatProps) {
  const [input, setInput] = useState("");
  const [isRevising, setIsRevising] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<string | null>(null);
  const [pendingQuestionId, setPendingQuestionId] = useState<string | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentContext[]>([]);
  const [answeredQuestionIds, setAnsweredQuestionIds] = useState<string[]>([]);

  async function submit(textInput: string, attachments: AttachmentContext[]) {
    const text = textInput.trim();
    if ((!text && attachments.length === 0) || !activeVersion) {
      return;
    }

    const visibleText = text || "Use the attached reference files to revise the app.";
    const combinedAttachments = pendingRequest ? [...pendingAttachments, ...attachments] : attachments;
    const request = pendingRequest
      ? `${pendingRequest}\nRevision due-diligence answer${pendingQuestionId ? ` (${pendingQuestionId})` : ""}: ${visibleText}`
      : visibleText;
    const nextAnsweredQuestionIds = pendingQuestionId
      ? Array.from(new Set([...answeredQuestionIds, pendingQuestionId]))
      : answeredQuestionIds;
    const userMessage = createMessage("user", visibleText, attachments);
    const afterUser = [...messages, userMessage];
    onMessagesChange(afterUser);
    setInput("");
    setIsRevising(true);

    try {
      const response = await fetch("/api/revise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request,
          previousVersion: activeVersion,
          previousVersions: allVersions,
          attachments: combinedAttachments,
          answeredRevisionQuestionIds: nextAnsweredQuestionIds,
          versionNumber: nextVersionNumber,
          clarificationProvided: Boolean(pendingRequest)
        })
      });

      if (!response.ok) {
        throw new Error("Revision request failed.");
      }

      const data = (await response.json()) as {
        needsClarification?: boolean;
        clarificationQuestion?: string;
        clarificationQuestionId?: string;
        suggestedAnswers?: string[];
        version?: BuildVersion;
      };

      if (data.needsClarification) {
        setPendingRequest(request);
        setPendingQuestionId(data.clarificationQuestionId || null);
        setPendingAttachments(combinedAttachments);
        setAnsweredQuestionIds(nextAnsweredQuestionIds);
        onMessagesChange([
          ...afterUser,
          createMessage(
            "assistant",
            [
              data.clarificationQuestion || "What exactly should change?",
              data.suggestedAnswers?.length ? `Suggested answers: ${data.suggestedAnswers.join(" | ")}` : ""
            ]
              .filter(Boolean)
              .join("\n\n")
          )
        ]);
        return;
      }

      const completedVersion = data.version;
      if (completedVersion) {
        setPendingRequest(null);
        setPendingQuestionId(null);
        setPendingAttachments([]);
        setAnsweredQuestionIds([]);
        const finalMessages = [
          ...afterUser,
          createMessage("assistant", completedVersion.changeSummary, undefined, completedVersion.id)
        ];
        onRevisionComplete(completedVersion, finalMessages);
      }
    } catch (error) {
      onMessagesChange([
        ...afterUser,
        createMessage("assistant", error instanceof Error ? error.message : "Revision failed.")
      ]);
    } finally {
      setIsRevising(false);
    }
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-950">Revision studio</h2>
          <p className="text-sm text-slate-500">Re-runs PM, research, spec, UI, architecture, development, QA, and evaluation</p>
        </div>
        {isRevising && (
          <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
            Agent thinking
            <span className="thinking-dot">.</span>
            <span className="thinking-dot">.</span>
            <span className="thinking-dot">.</span>
          </div>
        )}
      </div>

      <div className="mt-4 max-h-72 space-y-3 overflow-auto rounded-md bg-slate-50 p-3">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500">
            Ask for a revision or attach app screenshots/reference files. This transcript is saved with the project.
          </p>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={`flex gap-2 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              {message.role === "assistant" && <Bot className="mt-1 h-4 w-4 shrink-0 text-indigo-600" />}
              <div
                className={`max-w-[82%] rounded-lg px-3 py-2 text-sm leading-6 ${
                  message.role === "user" ? "bg-slate-950 text-white" : "bg-white text-slate-700"
                }`}
              >
                <p>{message.content}</p>
                {message.attachments && message.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {message.attachments.map((attachment) => (
                      <span
                        key={attachment.id}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                          message.role === "user" ? "bg-white/10 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Paperclip className="h-3 w-3" />
                        {attachment.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {message.role === "user" && <UserRound className="mt-1 h-4 w-4 shrink-0 text-slate-500" />}
            </div>
          ))
        )}
      </div>

      <div className="mt-3">
        <PromptComposer
          value={input}
          onChange={setInput}
          onSubmit={submit}
          disabled={!activeVersion || isRevising}
          placeholder={pendingRequest ? "Answer the clarification..." : "Attach a UI screenshot or describe the revision..."}
          submitLabel="Revise"
          accent="indigo"
          multiline
        />
      </div>
    </section>
  );
}
