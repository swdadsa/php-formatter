import { ParseResult } from "../../domain/formatting/Model";

/** Parses the entire source snapshot without formatting or writing it. */
export interface PhpParser {
  parse(source: string): ParseResult;
}
