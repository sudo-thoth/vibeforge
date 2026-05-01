import type {
  AttachmentContext,
  BuildVersion,
  PipelineOutput,
  RevisionChatMessage,
  StoredProject,
  UserAnswer
} from "@/types";

const STORED_TEXT_LIMIT = 1800;

export function sanitizeAttachmentForStorage(attachment: AttachmentContext): AttachmentContext {
  const text =
    attachment.kind === "text" && attachment.text
      ? attachment.text.length > STORED_TEXT_LIMIT
        ? `${attachment.text.slice(0, STORED_TEXT_LIMIT)}...`
        : attachment.text
      : undefined;

  return {
    id: attachment.id,
    name: attachment.name,
    type: attachment.type,
    size: attachment.size,
    kind: attachment.kind,
    text,
    summary:
      attachment.summary ||
      (attachment.kind === "image"
        ? "Image reference uploaded by the user. Image bytes are omitted from saved browser storage."
        : "Reference file uploaded by the user.")
  };
}

export function sanitizeAnswersForStorage(answers: UserAnswer[]): UserAnswer[] {
  return answers.map((answer) => ({
    ...answer,
    attachments: answer.attachments?.map(sanitizeAttachmentForStorage)
  }));
}

export function sanitizeRevisionMessagesForStorage(messages: RevisionChatMessage[]): RevisionChatMessage[] {
  return messages.map((message) => ({
    ...message,
    attachments: message.attachments?.map(sanitizeAttachmentForStorage)
  }));
}

function sanitizePipelineOutputForStorage(output: PipelineOutput, files: BuildVersion["files"]): PipelineOutput {
  return {
    ...output,
    answers: sanitizeAnswersForStorage(output.answers),
    generatedCode: "",
    files: files.map((file) => ({
      path: file.path,
      content: ""
    }))
  };
}

export function sanitizeBuildVersionForStorage(version: BuildVersion): BuildVersion {
  return {
    ...version,
    generatedCode: "",
    output: sanitizePipelineOutputForStorage(version.output, version.files)
  };
}

export function sanitizeProjectForStorage(project: StoredProject): StoredProject {
  return {
    ...project,
    answers: sanitizeAnswersForStorage(project.answers),
    revisionMessages: project.revisionMessages
      ? sanitizeRevisionMessagesForStorage(project.revisionMessages)
      : [],
    versions: project.versions.map(sanitizeBuildVersionForStorage)
  };
}
