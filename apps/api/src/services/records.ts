import { del, get, put } from "@vercel/blob";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";

const dataDirectory = new URL("../../../../.arch402/", import.meta.url);
const blobOptions = { access: "private" as const };

export async function readRecord(path: string) {
  if (process.env.VERCEL) {
    const record = await get(path, { ...blobOptions, useCache: false });
    return record?.statusCode === 200 ? new Response(record.stream).text() : undefined;
  }
  try {
    return await readFile(new URL(path, dataDirectory), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return undefined;
  }
}

export async function writeRecord(path: string, value: string, overwrite = false) {
  if (process.env.VERCEL) {
    await put(path, value, {
      ...blobOptions, allowOverwrite: overwrite, addRandomSuffix: false, contentType: "text/plain",
    });
    return;
  }
  const file = new URL(path, dataDirectory);
  await mkdir(new URL(".", file), { recursive: true });
  await writeFile(file, value, { flag: overwrite ? "w" : "wx" });
}

export async function deleteRecord(path: string) {
  if (process.env.VERCEL) {
    await del(path);
    return;
  }
  await unlink(new URL(path, dataDirectory));
}
