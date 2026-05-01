import { NextRequest, NextResponse } from "next/server";
import { getNextInterviewQuestion } from "@/lib/agents/pmAgent";
import type { UserAnswer } from "@/types";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      idea?: string;
      answers?: UserAnswer[];
      askedQuestionIds?: string[];
      followUpCount?: number;
      maxFollowUps?: number;
      continueDeeper?: boolean;
      buildIntent?: boolean;
    };

    if (!body.idea?.trim()) {
      return NextResponse.json({ error: "Idea is required." }, { status: 400 });
    }

    const response = await getNextInterviewQuestion({
      idea: body.idea,
      answers: body.answers ?? [],
      askedQuestionIds: body.askedQuestionIds ?? [],
      followUpCount: body.followUpCount ?? 0,
      maxFollowUps: body.maxFollowUps ?? 3,
      continueDeeper: body.continueDeeper,
      buildIntent: body.buildIntent
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "PM Agent failed to continue the interview." }, { status: 500 });
  }
}
