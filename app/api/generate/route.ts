import { NextRequest, NextResponse } from "next/server";
import { runBuildPipeline } from "@/lib/agents/pipeline";
import type { UserAnswer } from "@/types";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      idea?: string;
      answers?: UserAnswer[];
      versionNumber?: number;
    };

    if (!body.idea?.trim()) {
      return NextResponse.json({ error: "Idea is required." }, { status: 400 });
    }

    const version = await runBuildPipeline(body.idea, body.answers ?? [], body.versionNumber ?? 1);
    return NextResponse.json({ version });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Agent pipeline failed to generate the app." }, { status: 500 });
  }
}
