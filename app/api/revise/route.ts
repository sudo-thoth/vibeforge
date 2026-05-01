import { NextRequest, NextResponse } from "next/server";
import {
  clarificationForRevision,
  isVagueRevisionRequest,
  planRevisionDueDiligenceQuestion,
  runRevisionAgent
} from "@/lib/agents/revisionAgent";
import type { AttachmentContext, BuildVersion } from "@/types";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      request?: string;
      previousVersion?: BuildVersion;
      previousVersions?: BuildVersion[];
      attachments?: AttachmentContext[];
      answeredRevisionQuestionIds?: string[];
      versionNumber?: number;
      clarificationProvided?: boolean;
    };

    if (!body.request?.trim()) {
      return NextResponse.json({ error: "Revision request is required." }, { status: 400 });
    }

    if (!body.previousVersion) {
      return NextResponse.json({ error: "Previous version is required." }, { status: 400 });
    }

    if (!body.clarificationProvided && isVagueRevisionRequest(body.request)) {
      return NextResponse.json({
        needsClarification: true,
        clarificationQuestion: clarificationForRevision(body.request),
        clarificationQuestionId: "revision-vague-clarification"
      });
    }

    const versionNumber = body.versionNumber ?? body.previousVersion.versionNumber + 1;
    const dueDiligenceQuestion = await planRevisionDueDiligenceQuestion({
      previous: body.previousVersion,
      request: body.request,
      versionNumber,
      previousVersions: body.previousVersions ?? [body.previousVersion],
      attachments: body.attachments ?? [],
      answeredQuestionIds: body.answeredRevisionQuestionIds ?? []
    });

    if (dueDiligenceQuestion) {
      return NextResponse.json({
        needsClarification: true,
        clarificationQuestion: `${dueDiligenceQuestion.question}\n\nWhy it matters: ${dueDiligenceQuestion.whyItMatters}`,
        clarificationQuestionId: dueDiligenceQuestion.id,
        suggestedAnswers: dueDiligenceQuestion.suggestedAnswers
      });
    }

    const version = await runRevisionAgent({
      previous: body.previousVersion,
      request: body.request,
      versionNumber,
      previousVersions: body.previousVersions ?? [body.previousVersion],
      attachments: body.attachments ?? []
    });
    return NextResponse.json({ needsClarification: false, version });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Revision Agent failed to revise the app." }, { status: 500 });
  }
}
