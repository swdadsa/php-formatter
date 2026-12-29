import { SourceToken } from "../../domain/formatting/Model";

/** Locates literal ends lexically when parser child locations extend into following expressions. */
export function literalEnd(start: number, tokens: readonly SourceToken[]): number {
  const index = tokens.findIndex((token) => token.start === start);
  const opener = tokens[index];
  if (!opener) throw new Error("Unverifiable PHP literal boundary.");
  if (opener.kind === "T_CONSTANT_ENCAPSED_STRING") return opener.end;
  if (opener.kind === "T_START_HEREDOC") {
    const end = tokens.slice(index + 1).find((token) => token.kind === "T_END_HEREDOC");
    if (end) return end.end;
  }
  if (["\"", "`"].includes(opener.text)) {
    let braces = 0;
    for (const token of tokens.slice(index + 1)) {
      if (token.kind === "T_CURLY_OPEN" || token.kind === "T_DOLLAR_OPEN_CURLY_BRACES" || token.kind === "symbol" && token.text === "{") braces += 1;
      else if (token.kind === "symbol" && token.text === "}") braces -= 1;
      else if (token.kind === "symbol" && token.text === opener.text && braces === 0) return token.end;
    }
  }
  throw new Error("Unverifiable PHP literal boundary.");
}
