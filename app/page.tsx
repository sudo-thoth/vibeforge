"use client";

import { useEffect, useMemo, useState } from "react";
import { AgentOutputCard } from "@/components/AgentOutputCard";
import { AgentTimeline } from "@/components/AgentTimeline";
import { BuildSummary } from "@/components/BuildSummary";
import { IdeaInput } from "@/components/IdeaInput";
import { InterviewPanel } from "@/components/InterviewPanel";
import { PreviewPane } from "@/components/PreviewPane";
import { RevisionChat } from "@/components/RevisionChat";
import {
  sanitizeProjectForStorage,
  sanitizeRevisionMessagesForStorage
} from "@/lib/sanitizeProject";
import { VersionHistory } from "@/components/VersionHistory";
import {
  createProject,
  downloadBlob,
  getActiveVersion,
  loadProject,
  nextVersionNumber as computeNextVersionNumber,
  saveProject
} from "@/lib/storage";
import type {
  AgentName,
  AgentTimelineItem,
  AttachmentContext,
  BuildVersion,
  InterviewQuestion,
  InterviewResponse,
  RevisionChatMessage,
  StoredProject,
  UserAnswer
} from "@/types";

const agentConfig: Array<{ name: AgentName; color: string }> = [
  { name: "PM Agent", color: "#0f766e" },
  { name: "Spec Agent", color: "#4f46e5" },
  { name: "UI Agent", color: "#c2410c" },
  { name: "Architecture Agent", color: "#7c3aed" },
  { name: "API Agent", color: "#0284c7" },
  { name: "Developer Agent", color: "#111827" },
  { name: "QA Agent", color: "#16a34a" },
  { name: "Evaluation Agent", color: "#be123c" }
];

function initialTimeline(): AgentTimelineItem[] {
  return agentConfig.map((agent) => ({
    ...agent,
    status: "idle"
  }));
}

function timelineFromVersion(version: BuildVersion): AgentTimelineItem[] {
  return agentConfig.map((agent) => ({
    ...agent,
    status: "complete",
    summary: version.output.agentSummaries[agent.name]
  }));
}

function markTimelineStep(items: AgentTimelineItem[], index: number) {
  return items.map((item, itemIndex) => {
    if (itemIndex < index) {
      return { ...item, status: "complete" as const };
    }
    if (itemIndex === index) {
      return { ...item, status: "running" as const };
    }
    return { ...item, status: "idle" as const };
  });
}

export default function Home() {
  const [project, setProject] = useState<StoredProject | null>(null);
  const [idea, setIdea] = useState("");
  const [answers, setAnswers] = useState<UserAnswer[]>([]);
  const [revisionMessages, setRevisionMessages] = useState<RevisionChatMessage[]>([]);
  const [askedQuestionIds, setAskedQuestionIds] = useState<string[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<InterviewQuestion | undefined>();
  const [pendingQuestion, setPendingQuestion] = useState<InterviewQuestion | undefined>();
  const [noMoreMessage, setNoMoreMessage] = useState<string | undefined>();
  const [needsDeeperPermission, setNeedsDeeperPermission] = useState(false);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [maxFollowUps, setMaxFollowUps] = useState(3);
  const [timeline, setTimeline] = useState<AgentTimelineItem[]>(initialTimeline);
  const [pipelineLog, setPipelineLog] = useState<string[]>([]);
  const [isInterviewBusy, setIsInterviewBusy] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isStartingLocalPreview, setIsStartingLocalPreview] = useState(false);
  const [deployMessage, setDeployMessage] = useState("");
  const [localPreviewMessage, setLocalPreviewMessage] = useState("");
  const [localPreviewUrl, setLocalPreviewUrl] = useState("");

  useEffect(() => {
    const stored = loadProject();
    if (stored) {
      setProject(stored);
      setIdea(stored.idea);
      setAnswers(stored.answers);
      setRevisionMessages(stored.revisionMessages ?? []);
      const active = getActiveVersion(stored);
      if (active) {
        setTimeline(timelineFromVersion(active));
      }
    }
  }, []);

  const activeVersion = useMemo(() => getActiveVersion(project), [project]);
  const nextVersionNumber = project ? computeNextVersionNumber(project.versions) : 1;

  function persist(nextProject: StoredProject) {
    const safeProject = sanitizeProjectForStorage(nextProject);
    setProject(safeProject);
    saveProject(safeProject);
  }

  function persistRevisionMessages(nextMessages: RevisionChatMessage[]) {
    const safeMessages = sanitizeRevisionMessagesForStorage(nextMessages);
    setRevisionMessages(safeMessages);
    if (project) {
      persist({
        ...project,
        revisionMessages: safeMessages,
        updatedAt: new Date().toISOString()
      });
    }
  }

  async function requestInterview(payload: {
    nextAnswers?: UserAnswer[];
    nextAskedIds?: string[];
    continueDeeper?: boolean;
    buildIntent?: boolean;
    ideaOverride?: string;
  }) {
    const response = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idea: payload.ideaOverride ?? idea,
        answers: payload.nextAnswers ?? answers,
        askedQuestionIds: payload.nextAskedIds ?? askedQuestionIds,
        followUpCount,
        maxFollowUps,
        continueDeeper: payload.continueDeeper,
        buildIntent: payload.buildIntent
      })
    });

    if (!response.ok) {
      throw new Error("PM Agent could not continue the interview.");
    }

    return (await response.json()) as InterviewResponse;
  }

  async function startInterview(submittedIdea = idea, attachments: AttachmentContext[] = []) {
    const trimmedIdea =
      submittedIdea.trim() ||
      (attachments.length > 0 ? "Use the attached files to define the product idea." : "");

    if (!trimmedIdea) {
      return;
    }

    const initialAnswers: UserAnswer[] =
      attachments.length > 0
        ? [
            {
              questionId: "initial-prompt-context",
              question: "Initial product idea and uploaded context",
              answer: trimmedIdea,
              timestamp: new Date().toISOString(),
              attachments
            }
          ]
        : [];

    setIdea(trimmedIdea);
    setIsInterviewBusy(true);
    setCurrentQuestion(undefined);
    setPendingQuestion(undefined);
    setNoMoreMessage(undefined);
    setNeedsDeeperPermission(false);
    setFollowUpCount(0);
    setMaxFollowUps(3);
    setAskedQuestionIds([]);
    setAnswers(initialAnswers);
    setRevisionMessages([]);
    setPipelineLog([]);
    setDeployMessage("");
    setLocalPreviewMessage("");
    setLocalPreviewUrl("");
    setTimeline(initialTimeline());

    const nextProject = {
      ...createProject(trimmedIdea),
      answers: initialAnswers
    };
    persist(nextProject);

    try {
      const response = await requestInterview({
        nextAnswers: initialAnswers,
        nextAskedIds: [],
        ideaOverride: trimmedIdea
      });
      setFollowUpCount(response.followUpCount);
      setMaxFollowUps(response.maxFollowUps);
      if (response.question) {
        setCurrentQuestion(response.question);
        setAskedQuestionIds([response.question.id]);
      }
    } finally {
      setIsInterviewBusy(false);
    }
  }

  async function answerQuestion(question: InterviewQuestion, answer: string, attachments: AttachmentContext[] = []) {
    const userAnswer: UserAnswer = {
      questionId: question.id,
      question: question.question,
      answer,
      timestamp: new Date().toISOString(),
      attachments
    };
    const nextAnswers = [...answers, userAnswer];
    setAnswers(nextAnswers);
    setCurrentQuestion(undefined);
    setPendingQuestion(undefined);
    setNoMoreMessage(undefined);
    setNeedsDeeperPermission(false);

    if (project) {
      persist({
        ...project,
        answers: nextAnswers
      });
    }

    setIsInterviewBusy(true);
    try {
      const response = await requestInterview({ nextAnswers });
      setFollowUpCount(response.followUpCount);
      setMaxFollowUps(response.maxFollowUps);

      if (response.needsDeeperPermission) {
        setNeedsDeeperPermission(true);
      } else if (response.question) {
        setPendingQuestion(response.question);
      } else {
        setNoMoreMessage(response.noMoreQuestionsMessage);
      }
    } finally {
      setIsInterviewBusy(false);
    }
  }

  function continueInterview() {
    if (!pendingQuestion) {
      return;
    }

    setCurrentQuestion(pendingQuestion);
    setAskedQuestionIds((current) => Array.from(new Set([...current, pendingQuestion.id])));
    setPendingQuestion(undefined);
    setNoMoreMessage(undefined);
  }

  async function goDeeper() {
    setIsInterviewBusy(true);
    setNeedsDeeperPermission(false);
    try {
      const response = await requestInterview({ continueDeeper: true });
      setFollowUpCount(response.followUpCount);
      setMaxFollowUps(response.maxFollowUps);
      if (response.question) {
        setCurrentQuestion(response.question);
        setAskedQuestionIds((current) => Array.from(new Set([...current, response.question!.id])));
      }
    } finally {
      setIsInterviewBusy(false);
    }
  }

  async function startBuild(finalNote?: string) {
    if (!idea.trim()) {
      return;
    }

    const trimmedFinalNote = finalNote?.trim();
    const buildAnswers = trimmedFinalNote
      ? [
          ...answers,
          {
            questionId: "final-note",
            question: "Anything else you want to add?",
            answer: trimmedFinalNote,
            timestamp: new Date().toISOString()
          }
        ]
      : answers;

    if (trimmedFinalNote) {
      setAnswers(buildAnswers);
    }

    setIsInterviewBusy(true);
    try {
      const gateResponse = await requestInterview({ nextAnswers: buildAnswers, buildIntent: true });
      setFollowUpCount(gateResponse.followUpCount);
      setMaxFollowUps(gateResponse.maxFollowUps);
      if (gateResponse.question) {
        setCurrentQuestion(gateResponse.question);
        setAskedQuestionIds((current) => Array.from(new Set([...current, gateResponse.question!.id])));
        setNoMoreMessage(undefined);
        setNeedsDeeperPermission(false);
        setPipelineLog((current) => [
          ...current,
          "Research Agent found a planning gap before build. Answer the new PM question to continue."
        ]);
        return;
      }
    } finally {
      setIsInterviewBusy(false);
    }

    setIsGenerating(true);
    setPendingQuestion(undefined);
    setCurrentQuestion(undefined);
    setNoMoreMessage(undefined);
    setNeedsDeeperPermission(false);
    setPipelineLog(["PM Agent handed the refined brief to the build pipeline."]);
    setTimeline(markTimelineStep(initialTimeline(), 0));

    let step = 0;
    const timer = window.setInterval(() => {
      step = Math.min(step + 1, agentConfig.length - 1);
      setTimeline((current) => markTimelineStep(current, step));
      setPipelineLog((current) => [...current, `${agentConfig[step].name} is working.`]);
    }, 900);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea,
          answers: buildAnswers,
          versionNumber: nextVersionNumber
        })
      });

      if (!response.ok) {
        throw new Error("Generation failed.");
      }

      const data = (await response.json()) as { version: BuildVersion };
      const currentProject = project ?? createProject(idea);
      const nextProject: StoredProject = {
        ...currentProject,
        idea,
        answers: buildAnswers,
        revisionMessages: sanitizeRevisionMessagesForStorage(revisionMessages),
        versions: [...currentProject.versions, data.version],
        activeVersionId: data.version.id,
        updatedAt: new Date().toISOString()
      };

      persist(nextProject);
      setTimeline(timelineFromVersion(data.version));
      setPipelineLog((current) => [
        ...current,
        "Developer Agent generated a full React app.",
        "QA Agent verified required generated-app states.",
        "Evaluation Agent scored launch readiness."
      ]);
    } catch (error) {
      setTimeline((current) =>
        current.map((item) => (item.status === "running" ? { ...item, status: "error" as const } : item))
      );
      setPipelineLog((current) => [
        ...current,
        error instanceof Error ? error.message : "Generation failed."
      ]);
    } finally {
      window.clearInterval(timer);
      setIsGenerating(false);
    }
  }

  function completeRevision(version: BuildVersion, messages: RevisionChatMessage[]) {
    if (!project) {
      return;
    }

    const safeMessages = sanitizeRevisionMessagesForStorage(messages);
    const nextProject: StoredProject = {
      ...project,
      versions: [...project.versions, version],
      activeVersionId: version.id,
      revisionMessages: safeMessages,
      updatedAt: new Date().toISOString()
    };

    setRevisionMessages(safeMessages);
    persist(nextProject);
    setTimeline(timelineFromVersion(version));
    setPipelineLog((current) => [...current, `Revision Agent saved version ${version.versionNumber}.`]);
  }

  function previewVersion(versionId: string) {
    if (!project) {
      return;
    }

    const nextProject = {
      ...project,
      activeVersionId: versionId,
      updatedAt: new Date().toISOString()
    };
    const version = nextProject.versions.find((candidate) => candidate.id === versionId);
    persist(nextProject);
    if (version) {
      setTimeline(timelineFromVersion(version));
    }
  }

  function restoreVersion(version: BuildVersion) {
    if (!project) {
      return;
    }

    const restored: BuildVersion = {
      ...version,
      id: crypto.randomUUID(),
      versionNumber: computeNextVersionNumber(project.versions),
      timestamp: new Date().toISOString(),
      userRequest: `Restore version ${version.versionNumber}`,
      changeSummary: `Restored version ${version.versionNumber} as a new saved version.`
    };

    const nextProject: StoredProject = {
      ...project,
      versions: [...project.versions, restored],
      activeVersionId: restored.id,
      updatedAt: new Date().toISOString()
    };

    persist(nextProject);
    setTimeline(timelineFromVersion(restored));
    setPipelineLog((current) => [...current, `Version ${version.versionNumber} restored as version ${restored.versionNumber}.`]);
  }

  async function exportProject() {
    if (!activeVersion) {
      return;
    }

    setIsExporting(true);
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: activeVersion.files,
          projectName: activeVersion.output.productSpec.appName
        })
      });

      if (!response.ok) {
        throw new Error("Export failed.");
      }

      const blob = await response.blob();
      downloadBlob(blob, `${activeVersion.output.productSpec.appName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.zip`);
    } finally {
      setIsExporting(false);
    }
  }

  async function runLocalPreview() {
    if (!activeVersion) {
      return;
    }

    setIsStartingLocalPreview(true);
    setLocalPreviewMessage("Writing files, installing dependencies, and starting a local Vite server...");
    setLocalPreviewUrl("");
    try {
      const response = await fetch("/api/local-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: activeVersion.files,
          projectName: activeVersion.output.productSpec.appName,
          versionNumber: activeVersion.versionNumber,
          versionId: activeVersion.id
        })
      });

      const data = (await response.json()) as {
        url?: string;
        directory?: string;
        message?: string;
        commands?: string[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Local preview failed.");
      }

      setLocalPreviewUrl(data.url || "");
      setLocalPreviewMessage(
        `${data.message || "Generated app is running locally."} Files are in ${data.directory}.`
      );
      setPipelineLog((current) => [
        ...current,
        `Local preview started at ${data.url}.`,
        ...(data.commands ? [`Manual command: ${data.commands.join(" && ")}`] : [])
      ]);
    } catch (error) {
      setLocalPreviewMessage(error instanceof Error ? error.message : "Local preview failed.");
    } finally {
      setIsStartingLocalPreview(false);
    }
  }

  async function deployProject() {
    if (!activeVersion) {
      return;
    }

    setIsDeploying(true);
    setDeployMessage("");
    try {
      const response = await fetch("/api/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: activeVersion.output.productSpec.appName,
          versionNumber: activeVersion.versionNumber
        })
      });

      if (!response.ok) {
        throw new Error("Deploy failed.");
      }

      const data = (await response.json()) as { hookResult: string; instructions: string[] };
      setDeployMessage(
        data.hookResult === "triggered"
          ? "Vercel deploy hook triggered. The generated app still needs its repository and environment variables configured."
          : data.instructions.join(" ")
      );
    } finally {
      setIsDeploying(false);
    }
  }

  const hasStartedProject = Boolean(project);
  const ideaComposer = (
    <IdeaInput
      idea={idea}
      onIdeaChange={setIdea}
      onStart={startInterview}
      disabled={isInterviewBusy || isGenerating}
      variant={hasStartedProject ? "compact" : "wide"}
    />
  );
  const pmInterview = (
    <InterviewPanel
      currentQuestion={currentQuestion}
      pendingQuestion={pendingQuestion}
      answers={answers}
      noMoreMessage={noMoreMessage}
      needsDeeperPermission={needsDeeperPermission}
      isBusy={isInterviewBusy || isGenerating}
      onAnswer={answerQuestion}
      onContinue={continueInterview}
      onBuild={startBuild}
      onGoDeeper={goDeeper}
    />
  );

  return (
    <main className="min-h-screen px-4 py-4 md:px-6">
      <div className="mx-auto grid max-w-[1800px] gap-4 xl:grid-cols-[330px_minmax(460px,1fr)_minmax(520px,0.95fr)]">
        <aside className="space-y-4">
          {hasStartedProject ? ideaComposer : pmInterview}
          <AgentTimeline items={timeline} />
          <VersionHistory
            versions={project?.versions ?? []}
            activeVersionId={project?.activeVersionId}
            onPreview={previewVersion}
            onRestore={restoreVersion}
          />
        </aside>

        <section className="space-y-4">
          {hasStartedProject ? pmInterview : ideaComposer}
          <RevisionChat
            activeVersion={activeVersion}
            allVersions={project?.versions ?? []}
            nextVersionNumber={nextVersionNumber}
            messages={revisionMessages}
            onMessagesChange={persistRevisionMessages}
            onRevisionComplete={completeRevision}
          />
          <BuildSummary version={activeVersion} />

          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-950">Pipeline logs</h2>
              {isGenerating && (
                <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
                  Agent thinking
                  <span className="thinking-dot">.</span>
                  <span className="thinking-dot">.</span>
                  <span className="thinking-dot">.</span>
                </div>
              )}
            </div>
            <div className="mt-3 max-h-52 space-y-2 overflow-auto rounded-md bg-slate-950 p-3 font-mono text-xs text-slate-100">
              {pipelineLog.length === 0 ? (
                <p className="text-slate-400">Pipeline waiting for build command.</p>
              ) : (
                pipelineLog.map((entry, index) => <p key={`${entry}-${index}`}>{entry}</p>)
              )}
            </div>
          </section>

          <section className="grid gap-3 lg:grid-cols-2">
            {agentConfig.map((agent) => (
              <AgentOutputCard
                key={agent.name}
                title={agent.name}
                summary={activeVersion?.output.agentSummaries[agent.name]}
              />
            ))}
          </section>
        </section>

        <PreviewPane
          version={activeVersion}
          onExport={exportProject}
          onDeploy={deployProject}
          onRunLocal={runLocalPreview}
          isExporting={isExporting}
          isDeploying={isDeploying}
          isStartingLocalPreview={isStartingLocalPreview}
          deployMessage={deployMessage}
          localPreviewMessage={localPreviewMessage}
          localPreviewUrl={localPreviewUrl}
        />
      </div>
    </main>
  );
}
