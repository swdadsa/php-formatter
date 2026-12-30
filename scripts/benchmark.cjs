const { performance, monitorEventLoopDelay } = require("node:perf_hooks");
const { WorkerFormatter } = require("../dist/infrastructure/workers/WorkerFormatter");

/** Records repeatable synthetic workloads without reading production sources or changing files. */
async function main() {
  const worker = new WorkerFormatter();
  const token = { isCancellationRequested: false, onCancellationRequested() { return { dispose() {} }; } };
  const loop = monitorEventLoopDelay({ resolution: 10 }); loop.enable();
  const results = [];
  try {
    for (const rows of [50, 200, 500]) {
      const source = "<?php\nfunction sample() {\n" + "    $items[]=['value'=>1,'next'=>2];\n".repeat(rows) + "}\n";
      const started = performance.now();
      const result = await worker.format({ source, filePath: "/unused.php", gitChangedLinesOnly: false }, token, 5000);
      results.push({ rows, bytes: Buffer.byteLength(source), elapsedMs: Math.round(performance.now() - started), status: result.status, edits: result.edits.length });
    }
  } finally { loop.disable(); worker.dispose(); }
  console.log(JSON.stringify({ node: process.version, platform: `${process.platform}-${process.arch}`, requestDeadlineMs: 5000,
    mainLoopMaxDelayMs: Math.round(loop.max / 1e6), results }, null, 2));
}

main().catch(() => { console.error("Benchmark failed."); process.exitCode = 1; });
