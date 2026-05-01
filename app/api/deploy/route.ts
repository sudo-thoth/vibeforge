import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      projectName?: string;
      versionNumber?: number;
    };

    let hookResult: "not_configured" | "triggered" | "failed" = "not_configured";
    const hook = process.env.VERCEL_DEPLOY_HOOK_URL;

    if (hook) {
      const response = await fetch(hook, {
        method: "POST"
      });
      hookResult = response.ok ? "triggered" : "failed";
    }

    return NextResponse.json({
      hookResult,
      instructions: [
        "Export the ZIP and push the generated app to a Git repository.",
        "Create a new Vercel project from that repository.",
        "Set the generated app environment variables from .env.example.",
        "Use npm run build as the build command and dist as the output directory.",
        "Optional: set VERCEL_DEPLOY_HOOK_URL in VibeForge to trigger a Vercel deploy hook from this button."
      ],
      projectName: body.projectName || "Generated VibeForge App",
      versionNumber: body.versionNumber
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Deploy route failed." }, { status: 500 });
  }
}
