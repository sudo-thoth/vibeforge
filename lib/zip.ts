import JSZip from "jszip";
import type { GeneratedFile } from "@/types";

export async function createProjectZip(files: GeneratedFile[]) {
  const zip = new JSZip();

  files.forEach((file) => {
    zip.file(file.path, file.content);
  });

  return zip.generateAsync({ type: "nodebuffer" });
}
