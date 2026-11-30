import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), "storage", "media");

function resolveKey(key: string) {
  if (!/^[a-zA-Z0-9/_-]+\.[a-z0-9]+$/.test(key) || key.includes("..")) {
    throw new Error("Invalid storage key.");
  }
  const full = path.resolve(root, key);
  if (!full.startsWith(path.resolve(root))) throw new Error("Invalid storage key.");
  return full;
}

export async function putObject(key: string, body: Buffer) {
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function getObject(key: string) {
  try {
    return await readFile(resolveKey(key));
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  await rm(resolveKey(key), { force: true });
}

export function mediaPath(key: string) {
  return `/media/file/${key}`;
}
