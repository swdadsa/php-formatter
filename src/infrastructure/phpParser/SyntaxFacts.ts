import { SyntaxFact } from "../../domain/formatting/Model";

const OMITTED = new Set(["loc", "raw", "comments", "leadingComments", "trailingComments", "errors"]);

/** Converts parser nodes into a flat, immutable-source fact graph. */
export function extractSyntaxFacts(ast: unknown): SyntaxFact[] {
  const facts: SyntaxFact[] = [];
  function visit(value: unknown, parent: number | null, edge: string): void {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((child) => visit(child, parent, edge));
      return;
    }
    const node = value as Record<string, unknown>;
    let owner = parent;
    if (typeof node.kind === "string" && node.loc) {
      const loc = node.loc as { start: { offset: number }; end: { offset: number } };
      owner = facts.length;
      const attributes: Record<string, string | boolean> = {};
      for (const [key, field] of Object.entries(node)) {
        if (!["raw", "kind"].includes(key) && (typeof field === "string" || typeof field === "boolean")) attributes[key] = field;
      }
      facts.push({ id: owner, kind: node.kind, start: loc.start.offset, end: loc.end.offset, parent, edge, attributes });
    }
    for (const [key, child] of Object.entries(node)) {
      if (!OMITTED.has(key)) visit(child, owner, key);
    }
  }
  visit(ast, null, "root");
  return facts;
}

/** Ignores only parser trivia and raw spellings; executable names and values remain exact. */
export function buildSemanticKey(ast: unknown): string {
  function normalize(value: unknown): unknown {
    if (!value || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(normalize);
    return Object.fromEntries(Object.entries(value).filter(([key]) => !OMITTED.has(key))
      .sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, normalize(child)]));
  }
  return JSON.stringify(normalize(ast));
}
