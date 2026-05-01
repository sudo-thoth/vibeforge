import { NextRequest, NextResponse } from "next/server";
import { ensureGeneratedProjectSupportFiles } from "@/lib/generatedFiles";
import { createProjectZip } from "@/lib/zip";
import type { GeneratedFile } from "@/types";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      files?: GeneratedFile[];
      projectName?: string;
    };

    if (!body.files?.length) {
      return NextResponse.json({ error: "Files are required for export." }, { status: 400 });
    }

    const zipBuffer = await createProjectZip(ensureGeneratedProjectSupportFiles(body.files));
    const filename = `${(body.projectName || "vibeforge-app")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}.zip`;

    return new NextResponse(new Uint8Array(zipBuffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`
      }
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Export failed." }, { status: 500 });
  }
}
