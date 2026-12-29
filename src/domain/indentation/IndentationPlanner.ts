import { LineRange, ParsedDocument, SourceToken, TextEdit } from "../formatting/Model";

type Frame = { close: string; line: number };
const OPENERS = new Map([["{", "}"], ["[", "]"], ["(", ")"], ["#[", "]"]]);
const CLOSERS = new Set(["}", "]", ")"]);

/** Plans leading indentation with full-document context and original line scope. */
export class IndentationPlanner {
  /** Preserves protected payloads and rejects ambiguous delimiter/continuation layouts. */
  plan(source: string, document: ParsedDocument, ranges?: readonly LineRange[]): TextEdit[] {
    const code = getLayoutTokens(document);
    const stack: Frame[] = [];
    const edits: TextEdit[] = [];
    let tokenIndex = 0;
    let lineNumber = 1;
    let lineStart = 0;
    const continuations = document.continuations.filter((range) => /[\r\n]/.test(source.slice(range.start, range.end)));

    while (lineStart < source.length) {
      const newline = source.indexOf("\n", lineStart);
      const lineEnd = newline === -1 ? source.length : newline;
      const line = source.slice(lineStart, lineEnd);
      const leading = /^[ \t]*/.exec(line)?.[0] ?? "";
      const contentStart = lineStart + leading.length;
      const lineTokens: SourceToken[] = [];
      while (tokenIndex < code.length && code[tokenIndex]!.start < lineEnd) {
        lineTokens.push(code[tokenIndex++]!);
      }

      const first = lineTokens[0];
      const insideGrouping = stack.some((frame) => frame.close === ")" || frame.close === "]");
      if (first && continuations.some((range) => range.start < lineStart && range.end >= first.start &&
          (!insideGrouping || range.kind === "chain"))) {
        throw new Error("Unsupported AST expression continuation outside a delimited expression.");
      }

      // Closing delimiters share the indentation of their opening construct.
      const leadingStack = [...stack];
      const closingLines = new Set<number>();
      for (const token of lineTokens) {
        if (!CLOSERS.has(token.text)) break;
        const frame = leadingStack.pop();
        if (frame?.close !== token.text) {
          throw new Error("Unbalanced leading delimiters.");
        }
        closingLines.add(frame.line);
      }
      // In `call([ ... ], $other)` the still-open call must not re-indent `]`.
      const depth = indentationDepth(leadingStack.filter((frame) =>
        frame.close === "}" || !closingLines.has(frame.line)));
      const protectedStart = document.protectedRanges.some((range) =>
        lineStart > range.start && lineStart < range.end ||
        contentStart > range.start && contentStart < range.end);
      const selected = ranges === undefined || ranges.some((range) =>
        lineNumber >= range.startLine && lineNumber <= range.endLine);
      const blank = /^[ \t\r]*$/.test(line);
      const replacement = blank ? "" : "    ".repeat(depth);
      if (selected && !protectedStart && leading !== replacement) {
        edits.push({ start: lineStart, end: contentStart, replacement });
      }

      for (const token of lineTokens) {
        const close = OPENERS.get(token.text);
        if (close) stack.push({ close, line: lineNumber });
        else if (CLOSERS.has(token.text) && stack.pop()?.close !== token.text) {
          throw new Error("Unbalanced delimiters.");
        }
      }
      if (newline === -1) break;
      lineStart = newline + 1;
      lineNumber += 1;
    }
    if (stack.length > 0) throw new Error("Unclosed delimiters.");
    return edits;
  }
}

/** Groups continuation delimiters on one line while counting each actual block. */
function indentationDepth(stack: readonly Frame[]): number {
  const lines = new Map<number, number>();
  for (const frame of stack) {
    const blocks = lines.get(frame.line) ?? 0;
    lines.set(frame.line, blocks + (frame.close === "}" ? 1 : 0));
  }
  return [...lines.values()].reduce((depth, blocks) => depth + Math.max(1, blocks), 0);
}

/** Treats an entire literal as one expression token and excludes comment contents. */
function getLayoutTokens(document: ParsedDocument): SourceToken[] {
  const code: SourceToken[] = [];
  for (const token of document.tokens) {
    if (token.whitespace || token.kind === "T_OPEN_TAG" || token.kind === "T_CLOSE_TAG") continue;
    const protectedRange = document.protectedRanges.find((range) => token.start >= range.start && token.start < range.end);
    if (!protectedRange) code.push(token);
    else if (protectedRange.kind === "literal" && token.start === protectedRange.start) {
      code.push({ ...token, end: protectedRange.end, kind: "literal", text: "<literal>" });
    }
  }
  return code;
}
