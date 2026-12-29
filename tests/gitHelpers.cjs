const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

/** Executes fixture-only Git mutations without a shell or global configuration changes. */
function git(directory, ...args) {
  return execFileSync("git", ["-c", "user.name=Formatter Test", "-c", "user.email=formatter@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: directory, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))) });
}

/** Isolates every repository fixture and removes only its own temporary directory. */
async function repository(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "formatter-git-test-"));
  const root = await fs.realpath(directory);
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  git(root, "init", "-b", "main");
  return root;
}

/** Writes generated fixtures; source code files themselves are edited with apply_patch. */
async function write(root, relative, source) {
  const file = path.join(root, relative);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, source);
  return file;
}

module.exports = { fs, os, path, git, repository, write };
