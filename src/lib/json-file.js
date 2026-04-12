import path from "node:path";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";

export async function ensureDirectory(directoryPath) {
  await mkdir(directoryPath, { recursive: true, mode: 0o700 });
}

export async function fileExists(filePath) {
  try {
    await readFile(filePath, "utf8");
    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

export async function readJsonFile(filePath) {
  try {
    const contents = await readFile(filePath, "utf8");
    return JSON.parse(contents);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

export async function writeJsonFile(filePath, value) {
  const directoryPath = path.dirname(filePath);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const contents = JSON.stringify(value, null, 2);

  await ensureDirectory(directoryPath);
  await writeFile(tempPath, `${contents}\n`, { mode: 0o600 });
  await rename(tempPath, filePath);
}

export async function removeFileIfPresent(filePath) {
  await rm(filePath, { force: true });
}
