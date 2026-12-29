import { FormatSource } from "./application/useCases/FormatSource";
import { IndentationPlanner } from "./domain/indentation/IndentationPlanner";
import { PhpParserAdapter } from "./infrastructure/phpParser/PhpParserAdapter";
import { Psr12Planner } from "./domain/layout/Psr12Planner";
import { GitRepository } from "./infrastructure/git/GitRepository";
import { FormatDocument } from "./application/useCases/FormatDocument";

/** Wires the standalone formatting core without editor, Git or filesystem dependencies. */
export function createFormatter(): FormatSource {
  return new FormatSource(new PhpParserAdapter(), new Psr12Planner());
}

/** Retains the isolated first-milestone planner for focused regression verification. */
export function createIndentationFormatter(): FormatSource {
  return new FormatSource(new PhpParserAdapter(), new IndentationPlanner());
}

/** Wires Git-buffer inspection without adding editor APIs to the formatting workflow. */
export function createDocumentFormatter(): FormatDocument {
  return new FormatDocument(createFormatter(), new GitRepository());
}
