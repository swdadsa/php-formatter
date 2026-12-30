/** Identifies an original-source interval in UTF-16 code units. */
export type SourceRange = { start: number; end: number };

/** Distinguishes opaque literal expressions from trivia without inspecting their contents. */
export type ProtectedRange = SourceRange & { kind: "literal" | "comment" };

/** Connects expression children across an operator or keyword without guessing its spelling. */
export type ExpressionContinuation = SourceRange & { kind: "expression" | "chain" };

/** Records source-level syntax relationships without exposing third-party AST objects. */
export type SyntaxFact = SourceRange & {
  id: number;
  kind: string;
  parent: number | null;
  edge: string;
  attributes: Readonly<Record<string, string | boolean>>;
};

/** Represents a replacement against the immutable input snapshot. */
export type TextEdit = SourceRange & { replacement: string };

/** Selects complete original lines; both endpoints are one-based and inclusive. */
export type LineRange = { startLine: number; endLine: number };

/** Hides parser-specific token identities behind a minimal lexical contract. */
export type SourceToken = SourceRange & {
  kind: string;
  text: string;
  whitespace: boolean;
};

/** Contains syntax facts needed by pure formatting policies. */
export type ParsedDocument = {
  tokens: readonly SourceToken[];
  protectedRanges: readonly ProtectedRange[];
  syntaxFeatures: readonly string[];
  continuations: readonly ExpressionContinuation[];
  syntax: readonly SyntaxFact[];
  semanticKey: string;
};

/** Makes parse rejection explicit without leaking parser exceptions. */
export type ParseResult =
  | { ok: true; document: ParsedDocument }
  | { ok: false; message: string; code?: "PHP_PARSE_ERROR"; line?: number };

/** Keeps failure and skip outcomes distinct from an unchanged successful format. */
export type FormatResult = {
  status: "formatted" | "unchanged" | "skipped";
  text: string;
  edits: readonly TextEdit[];
  diagnostics: readonly string[];
};

/** Defines a pure planner operating against one source snapshot. */
export interface FormattingPlanner {
  readonly profile?: "psr12";
  plan(source: string, document: ParsedDocument, ranges?: readonly LineRange[], options?: { allowStructuralRanges?: boolean }): TextEdit[];
}
