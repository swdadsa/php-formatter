import { ParsedDocument, SyntaxFact } from "../formatting/Model";
import { Block, LayoutFacts, LayoutUnit } from "./LayoutModel";
import { SyntaxIndex } from "./SyntaxIndex";

/** Derives roles from syntax relationships, preserving the distinction between names and keywords. */
export function annotateSyntax(source: string, document: ParsedDocument, units: readonly LayoutUnit[]): LayoutFacts {
  const index = new SyntaxIndex(document);
  const facts: LayoutFacts = { roles: new Map(), blocks: new Map(), statements: new Set(), lowercase: new Set(), typeRanges: [], caseStarts: new Set(), matchArms: new Set(), headerRanges: [], alternativeBranches: new Set(), headerGroups: new Map(), names: new Set(), headerBreaks: new Set(), headerJoins: new Set(), doWhileTails: new Set() };
  const within = (start: number, end: number) => units.filter((unit) => !unit.opaque && unit.start >= start && unit.start < end);
  const markLast = (start: number, end: number, value: string, role: Parameters<typeof facts.roles.set>[1]) => {
    const token = within(start, end).filter((unit) => unit.text.toLowerCase() === value.toLowerCase()).pop();
    if (token) facts.roles.set(token.start, role);
  };
  for (const node of document.syntax) {
    const parent = node.parent === null ? undefined : document.syntax[node.parent];
    if (node.kind === "do") {
      const body = index.child(node, "body");
      const tail = body && within(body.end, node.end).find((unit) => unit.kind === "T_WHILE");
      if (tail) facts.doWhileTails.add(tail.start);
    }
    const attributes = index.children(node, "attrGroups");
    const declarationStart = Math.min(node.start, ...attributes.map((attr) => attr.start));
    if (["program", "namespace"].includes(parent?.kind ?? "") && node.edge === "children") {
      facts.headerGroups.set(declarationStart, ["namespace", "declare"].includes(node.kind) ? node.kind : node.kind === "usegroup" ? `use:${node.attributes.type ?? "class"}` : "remainder");
    }
    if ((node.edge === "children" && ["program", "block", "namespace"].includes(parent?.kind ?? "") ||
         node.edge === "body" && ["class", "interface", "trait", "enum"].includes(parent?.kind ?? "")) && node.kind !== "block" && node.kind !== "case") {
      facts.statements.add(declarationStart);
      if (attributes.length > 0) facts.statements.add(node.start);
    }
    if (node.kind === "attrgroup" && parent?.kind !== "parameter") facts.statements.add(node.start);
    if (["traitalias", "traitprecedence"].includes(node.kind)) facts.statements.add(node.start);
    const left = index.child(node, "left");
    const right = index.child(node, "right");
    if (left && right && ["bin", "assign", "assignref"].includes(node.kind)) {
      markLast(left.start, right.start, String(node.attributes.type ?? node.attributes.operator ?? "="), "binary");
      if (node.kind === "assignref") markLast(left.start, right.start, "&", "reference");
    }
    if (["unary", "pre", "silent"].includes(node.kind)) {
      const operator = within(node.start, node.end)[0];
      if (operator) facts.roles.set(operator.start, "prefix");
    }
    if (node.kind === "post") {
      const operator = within(node.start, node.end).find((unit) => ["++", "--"].includes(unit.text));
      if (operator) facts.roles.set(operator.start, "postfix");
    }
    if (["boolean", "nullkeyword", "typereference"].includes(node.kind)) {
      const token = within(node.start, node.end)[0];
      if (token && /^[A-Za-z]+$/.test(token.text)) facts.lowercase.add(token.start);
    }
    const type = index.child(node, "type");
    if (type && ["parameter", "function", "method", "closure", "arrowfunc", "property", "propertystatement"].includes(node.kind)) {
      facts.typeRanges.push(type);
      for (const unit of within(type.start, type.end)) {
        if (["|", "&"].includes(unit.text)) facts.roles.set(unit.start, "typeSeparator");
      }
      if (node.attributes.nullable === true) markLast(node.start, type.start, "?", "nullable");
      if (["function", "method", "closure", "arrowfunc"].includes(node.kind)) markLast(node.start, type.start, ":", "typeColon");
    }
    if (node.kind === "parameter") {
      const name = index.child(node, "name");
      if (name && node.attributes.byref === true) markLast(node.start, name.start, "&", "reference");
    }
    if (["function", "method", "closure"].includes(node.kind) && node.attributes.byref === true) {
      const firstParen = within(node.start, node.end).find((unit) => unit.text === "(");
      if (firstParen) markLast(node.start, firstParen.start, "&", "reference");
    }
    if (node.kind === "variable" && node.attributes.byref === true) {
      const amp = within(node.start, node.end).find((unit) => unit.text === "&");
      if (amp) facts.roles.set(amp.start, "reference");
    }
    if (node.kind === "namedargument") {
      const value = index.child(node, "value");
      if (value) markLast(node.start, value.start, ":", "namedColon");
    }
    if (node.kind === "enum") {
      const valueType = index.child(node, "valueType");
      if (valueType) markLast(node.start, valueType.start, ":", "typeColon");
    }
    if (node.kind === "declaredirective") {
      within(node.start, node.end).filter((unit) => unit.text === "=").forEach((unit) => facts.roles.set(unit.start, "typeSeparator"));
    }
    if (node.kind === "block" && source[node.start] === "{" && !facts.blocks.has(node.start)) {
      facts.blocks.set(node.start, { open: node.start, close: node.end - 1, kind: "control" });
    }
    if (node.kind === "retif") {
      const test = index.child(node, "test");
      const yes = index.child(node, "trueExpr");
      const no = index.child(node, "falseExpr");
      if (test && no) {
        markLast(test.start, yes?.start ?? no.start, "?", "ternary");
        markLast(yes?.start ?? test.start, no.start, ":", "ternary");
      }
    }
    if (node.kind === "case") {
      facts.caseStarts.add(node.start);
      const body = index.child(node, "body");
      if (body) markLast(node.start, body.start + 1, ":", "caseColon");
    }
    if (node.kind === "matcharm") facts.matchArms.add(node.start);
    if (node.attributes.shortForm === true && node.kind !== "array" && node.kind !== "echo") {
      if (node.edge === "alternate") facts.alternativeBranches.add(node.start);
      for (const branch of [index.child(node, "body"), index.child(node, "alternate")]) {
        if (branch?.kind === "block" && source[branch.start] === ":") facts.roles.set(branch.start, "alternativeColon");
      }
      const alternate = index.child(node, "alternate");
      if (alternate?.kind === "block") {
        const elseToken = within(node.start, alternate.start).filter((unit) => unit.kind === "T_ELSE").pop();
        if (elseToken) facts.alternativeBranches.add(elseToken.start);
      }
    }
    annotateBlock(node, index, source, within, facts);
  }
  // PHP reserves these tokens syntactically; identifier/name facts protect contextual uses.
  const names = document.syntax.filter((node) => ["identifier", "name", "attribute", "namedargument"].includes(node.kind));
  for (const unit of units) {
    const protectedName = names.some((node) => {
      if (node.kind === "identifier" && node.attributes.name !== unit.text) return false;
      const nameEnd = typeof node.attributes.name === "string" ? node.start + node.attributes.name.length : node.end;
      return unit.start >= node.start && unit.end <= (["attribute", "namedargument"].includes(node.kind) ? nameEnd : node.end);
    });
    if (protectedName) facts.names.add(unit.start);
    if (!unit.opaque && /^T_(?:IF|ELSE|ELSEIF|WHILE|DO|FOR|FOREACH|AS|SWITCH|CASE|DEFAULT|BREAK|CONTINUE|RETURN|THROW|TRY|CATCH|FINALLY|FUNCTION|FN|CLASS|INTERFACE|TRAIT|EXTENDS|IMPLEMENTS|PUBLIC|PROTECTED|PRIVATE|STATIC|ABSTRACT|FINAL|READONLY|CONST|NEW|CLONE|NAMESPACE|USE|INSTEADOF|ECHO|PRINT|DECLARE|END\w+|YIELD|YIELD_FROM|MATCH|LOGICAL_\w+|INSTANCEOF|ARRAY|LIST|ISSET|EMPTY|UNSET|EVAL|INCLUDE|INCLUDE_ONCE|REQUIRE|REQUIRE_ONCE|GLOBAL|VAR|EXIT|ENUM)$/.test(unit.kind) && !protectedName) facts.lowercase.add(unit.start);
  }
  return facts;
}

/** Associates actual body braces with their declaration/control owners. */
function annotateBlock(node: SyntaxFact, index: SyntaxIndex, source: string,
  within: (start: number, end: number) => LayoutUnit[], facts: LayoutFacts): void {
  let kind: Block["kind"] | undefined;
  let start = node.start;
  let end = node.end;
  if (["class", "interface", "trait", "enum"].includes(node.kind)) kind = node.attributes.isAnonymous ? "closure" : "declaration";
  else if (node.kind === "namespace" && node.attributes.withBrackets) kind = "namespace";
  else if (node.kind === "match") kind = "match";
  else if (node.kind === "traituse" && index.children(node, "adaptations").length > 0) kind = "control";
  else {
    const body = index.child(node, "body");
    if (body?.kind === "block" && source[body.start] === "{") {
      start = body.start;
      end = body.end;
      kind = ["function", "method"].includes(node.kind) ? "function" : node.kind === "closure" ? "closure" : node.kind === "switch" ? "switch" : "control";
    }
    const alternate = index.child(node, "alternate");
    if (alternate?.kind === "block" && source[alternate.start] === "{") {
      facts.blocks.set(alternate.start, { open: alternate.start, close: alternate.end - 1, kind: "control" });
    }
  }
  if (!kind) return;
  const candidates = within(start, end);
  let open = candidates.find((unit) => unit.text === "{");
  const last = candidates.filter((unit) => unit.text === "}").pop();
  if (["declaration", "closure"].includes(kind) && ["class", "interface", "trait", "enum"].includes(node.kind)) {
    const children = index.children(node, "body");
    open = candidates.filter((unit) => unit.text === "{" && (!children[0] || unit.start < children[0].start)).pop();
  }
  if (!open || !last) return;
  if (["class", "interface", "enum"].includes(node.kind)) {
    for (const edge of ["extends", "implements"]) {
      const names = index.children(node, edge);
      const first = names[0];
      const lastName = names[names.length - 1];
      if (!first || !lastName) continue;
      const keyword = within(node.start, first.start).filter((unit) => unit.text.toLowerCase() === edge).pop();
      if (!keyword) continue;
      if (edge === "extends" && node.kind === "class") facts.headerJoins.add(first.start);
      else if (/[\r\n]/.test(source.slice(keyword.end, lastName.end))) names.forEach((name) => facts.headerBreaks.add(name.start));
    }
  }
  const parameters = index.children(node, "arguments");
  const headerEnd = index.child(node, "type")?.start ?? open.start;
  const firstParen = within(node.start, headerEnd).find((unit) => unit.text === "(");
  const multilineHeader = !!firstParen && /\r?\n/.test(source.slice(firstParen.end, Math.max(firstParen.end, parameters[parameters.length - 1]?.end ?? firstParen.end)));
  facts.blocks.set(open.start, { open: open.start, close: last.start, kind, multilineHeader, headerOpen: firstParen?.start });
  if (["declaration", "function"].includes(kind)) facts.headerRanges.push({ start: node.start, end: open.start });
}
