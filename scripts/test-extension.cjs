const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");

/** Launches the installed VS Code with an isolated profile and disposable fixture workspace. */
async function runHost(mode) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "formatter-extension-test-"));
  const workspace = path.join(root, "workspace");
  try {
    await fs.mkdir(path.join(workspace, ".vscode"), { recursive: true });
    await fs.writeFile(path.join(workspace, ".vscode/settings.json"), JSON.stringify({
      "editor.formatOnSave": false, "files.autoSave": "off", "extensions.ignoreRecommendations": true,
      "[php]": { "editor.defaultFormatter": "local-tools.git-php-formatter-v2", "editor.formatOnSave": false },
    }));
    execFileSync("git", ["init", "-b", "main"], { cwd: workspace, stdio: "ignore" });
    const binary = process.env.VSCODE_EXECUTABLE || (process.platform === "darwin" ? "/usr/local/bin/code" : "code");
    const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("VSCODE_") && key !== "ELECTRON_RUN_AS_NODE")),
      FORMATTER_TEST_ROOT: workspace, FORMATTER_TEST_MODE: mode };
    let developmentPath = path.resolve(__dirname, "..");
    if (process.argv.includes("--installed")) {
      const manifest = require("../package.json");
      const archive = path.resolve(__dirname, `../${manifest.name}-${manifest.version}.vsix`);
      execFileSync(binary, ["--user-data-dir", path.join(root, "profile"), "--extensions-dir", path.join(root, "extensions"), "--install-extension", archive, "--force"], { env, stdio: "inherit", timeout: 30000 });
      const installed = (await fs.readdir(path.join(root, "extensions"))).find((name) => name.startsWith(`${manifest.publisher}.${manifest.name}-`));
      if (!installed) throw new Error("Installed VSIX directory not found");
      developmentPath = path.join(root, "extensions", installed);
      env.FORMATTER_INSTALLED_PATH = developmentPath;
    }
    await new Promise((resolve, reject) => {
      const child = spawn(binary, ["--user-data-dir", path.join(root, "profile"), "--extensions-dir", path.join(root, "extensions"),
        "--extensionDevelopmentPath=" + developmentPath, "--extensionTestsPath=" + path.resolve(__dirname, "../tests/extension-host/index.cjs"),
        "--disable-extensions", "--skip-welcome", "--skip-release-notes", "--disable-workspace-trust", "--wait", "--new-window", ...(mode === "workspace" ? [workspace] : [])],
      { stdio: "inherit", env });
      const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("Extension host exceeded 90 seconds")); }, 90000);
      child.on("error", (error) => { clearTimeout(timer); reject(error); });
      child.on("exit", (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`Extension host exited ${code}`)); });
    });
    const evidence = JSON.parse(await fs.readFile(path.join(workspace, "host-result.json"), "utf8"));
    if (!evidence.passed) throw new Error(evidence.error || "Host tests did not finish");
    console.log(`Verified Extension Host checks (${mode}): ${evidence.count}`);
  } finally { await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

/** Covers both folder windows and VS Code's distinct single-file window environment. */
async function main() { for (const mode of ["workspace", "single-file"]) await runHost(mode); }

main().catch((error) => { console.error(error); process.exitCode = 1; });
