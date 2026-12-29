import { SourceRange, SourceToken } from "../formatting/Model";

/** A lexical unit whose internal bytes are never whitespace-formatted. */
export type LayoutUnit = SourceToken & { opaque?: "literal" | "comment" };

export type TokenRole = "binary" | "prefix" | "postfix" | "reference" | "nullable" |
  "typeSeparator" | "typeColon" | "namedColon" | "ternary" | "caseColon" | "alternativeColon";

/** Describes structural braces; ordinary grouping delimiters are matched lexically. */
export type Block = {
  open: number;
  close: number;
  kind: "declaration" | "function" | "closure" | "control" | "namespace" | "switch" | "match";
  multilineHeader?: boolean;
  headerOpen?: number;
};

/** Contains deterministic layout annotations keyed by original source offsets. */
export type LayoutFacts = {
  roles: Map<number, TokenRole>;
  blocks: Map<number, Block>;
  statements: Set<number>;
  lowercase: Set<number>;
  typeRanges: SourceRange[];
  caseStarts: Set<number>;
  matchArms: Set<number>;
  headerRanges: SourceRange[];
  alternativeBranches: Set<number>;
  headerGroups: Map<number, string>;
  names: Set<number>;
  headerBreaks: Set<number>;
  headerJoins: Set<number>;
  doWhileTails: Set<number>;
};
