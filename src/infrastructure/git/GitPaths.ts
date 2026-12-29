import { lstat, realpath } from "node:fs/promises";
import * as path from "node:path";
import { GitFailure } from "./GitProcess";

/** Tests canonical containment without prefix collisions or platform-specific separators. */
export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

/** Resolves regular PHP files while refusing symlinks and absent/deleted disk paths. */
export async function canonicalPhpFile(filePath: string): Promise<string> {
  if (!path.isAbsolute(filePath) || !/\.php$/i.test(filePath) || filePath.includes("\0")) throw new GitFailure("unsafe-path", "A regular absolute PHP file path is required.");
  let stat;
  try { stat = await lstat(filePath); } catch { throw new GitFailure("missing-file", "PHP file is missing or inaccessible."); }
  if (!stat.isFile() || stat.isSymbolicLink()) throw new GitFailure("unsafe-path", "Symlinks and non-regular files are not formatted.");
  return realpath(filePath);
}
