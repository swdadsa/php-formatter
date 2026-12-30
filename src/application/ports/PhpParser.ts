import { ParseResult } from "../../domain/formatting/Model";

/** Parses snapshots without writing; failures must contain safe metadata, never source excerpts. */
export interface PhpParser {
  parse(source: string): ParseResult;
}
