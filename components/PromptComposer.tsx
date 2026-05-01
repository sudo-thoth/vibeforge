"use client";

import { useRef, useState } from "react";
import { FileUp, Mic, Paperclip, Send, Square, X } from "lucide-react";
import type { AttachmentContext } from "@/types";

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: {
      transcript: string;
    };
  }>;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

interface PromptComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string, attachments: AttachmentContext[]) => void;
  disabled?: boolean;
  placeholder: string;
  submitLabel?: string;
  accent?: "emerald" | "indigo";
  multiline?: boolean;
  clearOnSubmit?: boolean;
  layout?: "auto" | "stacked";
  rows?: number;
}

function readFileAsDataURL(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

async function toAttachment(file: File): Promise<AttachmentContext> {
  const isImage = file.type.startsWith("image/");
  const isText =
    file.type.startsWith("text/") ||
    ["application/json", "application/xml", "application/javascript", "application/typescript"].includes(file.type) ||
    /\.(txt|md|json|csv|tsv|xml|html|css|js|jsx|ts|tsx)$/i.test(file.name);

  if (isImage) {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      type: file.type,
      size: file.size,
      kind: "image",
      dataUrl: await readFileAsDataURL(file),
      summary: "Image reference uploaded by the user for visual/UI context."
    };
  }

  if (isText && file.size <= 750000) {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      type: file.type,
      size: file.size,
      kind: "text",
      text: await readFileAsText(file),
      summary: "Text/code/reference file uploaded by the user for product context."
    };
  }

  return {
    id: crypto.randomUUID(),
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
    kind: "file",
    summary: "Binary or large file uploaded by the user. Only filename, type, and size are available to the agent."
  };
}

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  disabled,
  placeholder,
  submitLabel = "Send",
  accent = "indigo",
  multiline = false,
  clearOnSubmit = true,
  layout = "auto",
  rows = 3
}: PromptComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [attachments, setAttachments] = useState<AttachmentContext[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isReadingFiles, setIsReadingFiles] = useState(false);
  const [composerError, setComposerError] = useState("");
  const accentClasses =
    accent === "emerald"
      ? "bg-emerald-600 hover:bg-emerald-500 focus:border-emerald-500 focus:ring-emerald-100"
      : "bg-indigo-600 hover:bg-indigo-500 focus:border-indigo-500 focus:ring-indigo-100";

  function submit() {
    if (!value.trim() && attachments.length === 0) {
      return;
    }

    onSubmit(value.trim(), attachments);
    if (clearOnSubmit) {
      onChange("");
    }
    setAttachments([]);
    setComposerError("");
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) {
      return;
    }

    setIsReadingFiles(true);
    setComposerError("");
    try {
      const nextAttachments = await Promise.all(Array.from(files).map(toAttachment));
      setAttachments((current) => [...current, ...nextAttachments]);
    } catch {
      setComposerError("One or more files could not be read.");
    } finally {
      setIsReadingFiles(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function toggleVoice() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setComposerError("Voice dictation is not supported in this browser.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      if (transcript.trim()) {
        onChange(`${value}${value && !value.endsWith(" ") ? " " : ""}${transcript.trim()}`);
      }
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => {
      setIsListening(false);
      setComposerError("Voice dictation stopped before text could be captured.");
    };
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }

  const inputClass =
    "min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none transition disabled:bg-slate-100 focus:ring-2 " +
    (accent === "emerald" ? "focus:border-emerald-500 focus:ring-emerald-100" : "focus:border-indigo-500 focus:ring-indigo-100");
  const composerLayout = layout === "stacked" ? "flex flex-col gap-2" : "flex flex-col gap-2 sm:flex-row";
  const actionLayout = layout === "stacked" ? "grid grid-cols-[44px_44px_minmax(0,1fr)] gap-2" : "flex gap-2";

  return (
    <div className="space-y-2">
      <div className={composerLayout}>
        {multiline ? (
          <textarea
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            rows={rows}
            className={`${inputClass} resize-none`}
            placeholder={placeholder}
          />
        ) : (
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                submit();
              }
            }}
            disabled={disabled}
            className={inputClass}
            placeholder={placeholder}
          />
        )}
        <div className={actionLayout}>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event) => handleFiles(event.target.files)} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || isReadingFiles}
            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100"
            aria-label="Attach files"
            title="Attach files or images"
          >
            {isReadingFiles ? <FileUp className="h-4 w-4 animate-pulse" /> : <Paperclip className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={toggleVoice}
            disabled={disabled}
            className={`inline-flex items-center justify-center rounded-md border px-3 py-2 transition disabled:cursor-not-allowed disabled:bg-slate-100 ${
              isListening ? "border-rose-300 bg-rose-50 text-rose-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            aria-label={isListening ? "Stop voice dictation" : "Start voice dictation"}
            title={isListening ? "Stop voice dictation" : "Start voice dictation"}
          >
            {isListening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={disabled || (!value.trim() && attachments.length === 0)}
            className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-slate-300 ${accentClasses}`}
          >
            <span className="truncate">{submitLabel}</span>
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((attachment) => (
            <span
              key={attachment.id}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
            >
              <span className="truncate">{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))}
                className="text-slate-400 transition hover:text-slate-700"
                aria-label={`Remove ${attachment.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {composerError && <p className="text-xs font-medium text-rose-600">{composerError}</p>}
    </div>
  );
}
