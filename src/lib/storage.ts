import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), "storage", "media");
const bucket = "uploads";

function remote() {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) return null;
  return new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
}

function resolveKey(key: string) {
  if (!/^[a-zA-Z0-9/_-]+\.[a-z0-9]+$/.test(key) || key.includes("..")) {
    throw new Error("Invalid storage key.");
  }
  const full = path.resolve(root, key);
  if (!full.startsWith(path.resolve(root))) throw new Error("Invalid storage key.");
  return full;
}

export async function putObject(key: string, body: Buffer) {
  const client = remote();
  if (client) {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body }));
    return;
  }
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function getObject(key: string) {
  const client = remote();
  if (client) {
    try {
      const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const bytes = await response.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  }
  try {
    return await readFile(resolveKey(key));
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  const client = remote();
  if (client) {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return;
  }
  await rm(resolveKey(key), { force: true });
}

export function mediaPath(key: string) {
  return `/media/file/${key}`;
}
