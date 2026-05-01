"use client";

import type { BuildVersion, StoredProject } from "@/types";
import { sanitizeProjectForStorage } from "@/lib/sanitizeProject";

const PROJECT_KEY = "vibeforge.project.v1";

export function createProject(idea: string): StoredProject {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    idea,
    createdAt: now,
    updatedAt: now,
    answers: [],
    revisionMessages: [],
    versions: []
  };
}

export function loadProject(): StoredProject | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(PROJECT_KEY);
    if (!raw) {
      return null;
    }

    const project = sanitizeProjectForStorage(JSON.parse(raw) as StoredProject);
    try {
      window.localStorage.setItem(PROJECT_KEY, JSON.stringify(project));
    } catch (error) {
      console.error("VibeForge could not compact the saved project.", error);
    }
    return project;
  } catch {
    return null;
  }
}

export function saveProject(project: StoredProject) {
  if (typeof window === "undefined") {
    return;
  }

  const updatedProject = sanitizeProjectForStorage({
    ...project,
    updatedAt: new Date().toISOString()
  });

  try {
    window.localStorage.setItem(PROJECT_KEY, JSON.stringify(updatedProject));
  } catch (error) {
    console.error("VibeForge could not save the project to localStorage.", error);
  }
}

export function nextVersionNumber(versions: BuildVersion[]) {
  return versions.length === 0 ? 1 : Math.max(...versions.map((version) => version.versionNumber)) + 1;
}

export function getActiveVersion(project: StoredProject | null): BuildVersion | null {
  if (!project || project.versions.length === 0) {
    return null;
  }

  return (
    project.versions.find((version) => version.id === project.activeVersionId) ??
    project.versions[project.versions.length - 1]
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
