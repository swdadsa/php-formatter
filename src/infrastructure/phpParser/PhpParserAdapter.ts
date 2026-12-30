import { Engine } from "php-parser";
import { PhpParser } from "../../application/ports/PhpParser";
import { ExpressionContinuation, ParseResult, ProtectedRange, SourceToken } from "../../domain/formatting/Model";
import { buildSemanticKey, extractSyntaxFacts } from "./SyntaxFacts";
import { locateTokens } from "./TokenizeSource";
import { literalEnd } from "./LiteralBoundary";

type SyntaxNode = {
  kind?: string;
  loc?: { start: { offset: number; line: number }; end: { offset: number; line: number } };
  [key: string]: unknown;
};

const PROTECTED_KINDS = new Set(["string", "encapsed", "nowdoc", "commentline", "commentblock"]);
const CONTROL_KINDS = new Set(["if", "while", "for", "foreach", "do"]);

/** Translates php-parser syntax and tokens into editor-independent source facts. */
export class PhpParserAdapter implements PhpParser {
  /** Rejects parse errors and translates lexical boundaries and structural facts. */
  parse(source: string): ParseResult {
    try {
      const engine = new Engine({
        parser: { extractDoc: true, suppressErrors: false, version: "8.3" },
        ast: { withPositions: true },
      });
      const ast = engine.parseCode(source, "document.php");
      const protectedRanges: ProtectedRange[] = [];
      const syntaxFeatures = new Set<string>();
      const continuations: ExpressionContinuation[] = [];
      const tokens = locateTokens(source, engine.tokenGetAll(source));
      inspectSyntax(ast as unknown as SyntaxNode, protectedRanges, syntaxFeatures, continuations, tokens);
      if (tokens.map((token) => token.text).join("") !== source) {
        return { ok: false, message: "Parser token offsets do not reconstruct the source." };
      }
      const openings = tokens.filter((token) => token.kind === "T_OPEN_TAG");
      if (openings.length !== 1 || !/^<\?php(?:\s|$)/i.test(openings[0]?.text ?? "") ||
          tokens.some((token) => token.kind === "T_INLINE_HTML" || token.kind === "T_OPEN_TAG_WITH_ECHO") ||
          source.startsWith("#!")) {
        syntaxFeatures.add("nonstandard-php-boundaries");
      }
      // Literal and comment tokens also protect parser locations omitted from node traversal.
      for (const token of tokens) {
        if (["T_COMMENT", "T_DOC_COMMENT", "T_CONSTANT_ENCAPSED_STRING"].includes(token.kind)) {
          protectedRanges.push({
            start: token.start,
            end: token.end,
            kind: token.kind === "T_CONSTANT_ENCAPSED_STRING" ? "literal" : "comment",
          });
        }
      }
      return { ok: true, document: {
        tokens, protectedRanges, syntaxFeatures: [...syntaxFeatures], continuations,
        syntax: extractSyntaxFacts(ast), semanticKey: buildSemanticKey(ast),
      } };
    } catch (error) {
      // Parser exception messages embed source tokens; never forward them across this boundary.
      const value = error && typeof error === "object" ? (error as { lineNumber?: unknown }).lineNumber : undefined;
      const line = typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
      return { ok: false, code: "PHP_PARSE_ERROR", line,
        message: `[PHP_PARSE_ERROR] PHP syntax could not be parsed${line === undefined ? "." : ` at line ${line}.`}` };
    }
  }
}

/** Collects syntax boundaries while keeping parser nodes inside infrastructure. */
function inspectSyntax(value: unknown, protectedRanges: ProtectedRange[], syntaxFeatures: Set<string>, continuations: ExpressionContinuation[], tokens: SourceToken[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) inspectSyntax(item, protectedRanges, syntaxFeatures, continuations, tokens);
    return;
  }
  const node = value as SyntaxNode;
  if (node.kind) syntaxFeatures.add(node.kind);
  const left = node.left as SyntaxNode | undefined;
  const right = node.right as SyntaxNode | undefined;
  if (left?.loc && right?.loc) {
    const operator = String(node.type ?? node.operator ?? "").toLowerCase();
    const beforeRight = tokens.filter((token) => !token.whitespace && token.start >= left.loc!.start.offset && token.end <= right.loc!.start.offset);
    const operatorIndex = beforeRight.map((token) => token.text.toLowerCase()).lastIndexOf(operator);
    const previous = beforeRight[operatorIndex - 1];
    // php-parser may extend child locations past low-precedence `and`/`xor`.
    continuations.push({ start: previous?.end ?? left.loc.start.offset, end: right.loc.start.offset, kind: "expression" });
  }
  const expr = node.expr as SyntaxNode | undefined;
  if (node.kind === "return" && node.loc && expr?.loc) {
    const keyword = tokens.find((token) => token.start === node.loc!.start.offset);
    const next = keyword && tokens.find((token) => token.start >= keyword.end && !token.whitespace && !["T_COMMENT", "T_DOC_COMMENT"].includes(token.kind));
    if (keyword && next) continuations.push({ start: keyword.end, end: next.start, kind: "expression" });
  }
  if (node.kind === "retif") {
    const test = node.test as SyntaxNode | undefined;
    const no = node.falseExpr as SyntaxNode | undefined;
    if (test?.loc && no?.loc) continuations.push({ start: test.loc.start.offset, end: no.loc.start.offset, kind: "expression" });
  }
  const receiver = node.what as SyntaxNode | undefined;
  const member = node.offset as SyntaxNode | undefined;
  if (["propertylookup", "nullsafepropertylookup", "staticlookup"].includes(node.kind ?? "") && receiver?.loc && member?.loc) {
    continuations.push({ start: receiver.loc.end.offset, end: member.loc.start.offset, kind: "chain" });
  }
  if (node.kind && PROTECTED_KINDS.has(node.kind) && node.loc) {
    protectedRanges.push({
      start: node.loc.start.offset,
      end: node.kind.startsWith("comment") ? node.loc.end.offset : literalEnd(node.loc.start.offset, tokens),
      kind: node.kind.startsWith("comment") ? "comment" : "literal",
    });
    return;
  }
  if (node.shortForm === true && node.kind !== "array") {
    syntaxFeatures.add("alternative-syntax");
  }
  if (node.kind && CONTROL_KINDS.has(node.kind)) {
    const body = node.body as SyntaxNode | undefined;
    if (body && body.kind !== "block") syntaxFeatures.add("unbraced-control");
    const alternate = node.alternate as SyntaxNode | undefined;
    if (alternate && alternate.kind !== "block" && alternate.kind !== "if") {
      syntaxFeatures.add("unbraced-alternate");
    }
  }
  for (const [key, child] of Object.entries(node)) {
    if (!["loc", "leadingComments", "trailingComments"].includes(key)) {
      inspectSyntax(child, protectedRanges, syntaxFeatures, continuations, tokens);
    }
  }
}
