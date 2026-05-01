import { spawn, type ChildProcess } from "child_process";
import { mkdir, stat, writeFile } from "fs/promises";
import net from "net";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { ensureGeneratedProjectSupportFiles } from "@/lib/generatedFiles";
import type { GeneratedFile } from "@/types";

export const maxDuration = 300;

type PreviewProcess = {
  child: ChildProcess;
  directory: string;
  port: number;
  url: string;
  logs: string[];
};

const globalPreviewState = globalThis as typeof globalThis & {
  __vibeforgePreviewServers?: Map<string, PreviewProcess>;
};

const previewServers = globalPreviewState.__vibeforgePreviewServers ?? new Map<string, PreviewProcess>();
globalPreviewState.__vibeforgePreviewServers = previewServers;

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 60) || "generated-app"
  );
}

function safeTargetPath(root: string, filePath: string) {
  const normalized = path.posix.normalize(filePath.replaceAll("\\", "/"));
  if (normalized.startsWith("../") || normalized === ".." || path.isAbsolute(normalized)) {
    throw new Error(`Unsafe generated file path: ${filePath}`);
  }

  const target = path.join(root, normalized);
  const relative = path.relative(root, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Unsafe generated file path: ${filePath}`);
  }

  return target;
}

async function exists(target: string) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

async function writeGeneratedFiles(root: string, files: GeneratedFile[]) {
  await mkdir(root, { recursive: true });

  for (const file of files) {
    const target = safeTargetPath(root, file.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content, "utf8");
  }
}

function runCommand(command: string, args: string[], cwd: string, timeoutMs: number) {
  return new Promise<{ ok: boolean; logs: string[] }>((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, CI: "1" },
      shell: false
    });
    const logs: string[] = [];
    const timer = setTimeout(() => {
      child.kill();
      logs.push(`Timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      resolve({ ok: false, logs });
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      logs.push(chunk.toString());
    });
    child.stderr.on("data", (chunk: Buffer) => {
      logs.push(chunk.toString());
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      logs.push(error.message);
      resolve({ ok: false, logs });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, logs });
    });
  });
}

function isPortAvailable(port: number) {
  return new Promise<boolean>((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "127.0.0.1");
  });
}

async function findPort(start: number) {
  for (let port = start; port < start + 80; port += 1) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }

  throw new Error("No local preview port is available.");
}

async function waitForServer(url: string, logs: string[]) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: "HEAD", cache: "no-store" });
      if (response.ok) {
        return true;
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
  }

  logs.push("Vite did not become ready within 25 seconds.");
  return false;
}

function startVite(directory: string, port: number): PreviewProcess {
  const logs: string[] = [];
  const child = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: directory,
    env: { ...process.env, BROWSER: "none" },
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });

  child.stdout?.on("data", (chunk: Buffer) => {
    logs.push(chunk.toString());
    if (logs.length > 80) {
      logs.shift();
    }
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    logs.push(chunk.toString());
    if (logs.length > 80) {
      logs.shift();
    }
  });
  child.unref();

  return {
    child,
    directory,
    port,
    url: `http://127.0.0.1:${port}`,
    logs
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      files?: GeneratedFile[];
      projectName?: string;
      versionNumber?: number;
      versionId?: string;
    };

    if (!body.files?.length) {
      return NextResponse.json({ error: "Generated files are required." }, { status: 400 });
    }

    const projectName = body.projectName || "generated-app";
    const versionNumber = body.versionNumber ?? 1;
    const key = `${slugify(projectName)}-v${versionNumber}-${body.versionId || "active"}`;
    const existing = previewServers.get(key);

    if (existing && !existing.child.killed) {
      await writeGeneratedFiles(existing.directory, ensureGeneratedProjectSupportFiles(body.files));
      return NextResponse.json({
        url: existing.url,
        directory: existing.directory,
        commands: [
          `cd "${existing.directory}"`,
          "npm install",
          `npm run dev -- --host 127.0.0.1 --port ${existing.port}`
        ],
        message: `Local preview is already running at ${existing.url}.`,
        logs: existing.logs.slice(-12).join("")
      });
    }

    const previewsRoot = path.join(process.cwd(), ".vibeforge-previews");
    const directory = path.join(previewsRoot, key);
    await writeGeneratedFiles(directory, ensureGeneratedProjectSupportFiles(body.files));

    const nodeModulesPath = path.join(directory, "node_modules");
    let installLogs: string[] = [];
    if (!(await exists(nodeModulesPath))) {
      const install = await runCommand("npm", ["install"], directory, 120000);
      installLogs = install.logs;
      if (!install.ok) {
        return NextResponse.json(
          {
            error: "npm install failed for the generated app.",
            directory,
            commands: [`cd "${directory}"`, "npm install", "npm run dev"],
            logs: installLogs.join("")
          },
          { status: 500 }
        );
      }
    }

    const port = await findPort(5173 + Math.max(0, versionNumber - 1));
    const preview = startVite(directory, port);
    previewServers.set(key, preview);
    const ready = await waitForServer(preview.url, preview.logs);

    if (!ready) {
      return NextResponse.json(
        {
          error: "Local preview server started but did not become ready.",
          directory,
          commands: [`cd "${directory}"`, "npm install", `npm run dev -- --host 127.0.0.1 --port ${port}`],
          logs: [...installLogs, ...preview.logs].join("")
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      url: preview.url,
      directory,
      commands: [`cd "${directory}"`, "npm install", `npm run dev -- --host 127.0.0.1 --port ${port}`],
      message: `Generated app is running locally at ${preview.url}.`,
      logs: [...installLogs.slice(-8), ...preview.logs.slice(-12)].join("")
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Local preview failed." },
      { status: 500 }
    );
  }
}
