import { readFileSync } from "node:fs";
import { createDocumentFormatter, createFormatter } from "../container";

/** Prints a source/Git preview without writing the PHP file or staging index content. */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const flags = args.filter((arg) => arg.startsWith("--"));
  const filenames = args.filter((arg) => !arg.startsWith("--"));
  const filename = filenames[0];
  if (!filename || filenames.length !== 1 || new Set(flags).size !== flags.length || flags.some((flag) => !["--git", "--stdin"].includes(flag))) {
    process.stderr.write("Usage: node dist/presentation/cli.js [--git] [--stdin] /absolute/path/file.php\n");
    process.exitCode = 2;
    return;
  }
  try {
    const source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(flags.includes("--stdin") ? 0 : filename));
    const result = flags.includes("--git")
      ? await createDocumentFormatter().execute({ filePath: filename, source })
      : createFormatter().execute({ source });
    process.stdout.write(result.text);
    if (result.status === "skipped") {
      process.stderr.write(result.diagnostics.join("\n") + "\n");
      process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : "Unable to read source.") + "\n");
    process.exitCode = 2;
  }
}

void main();
