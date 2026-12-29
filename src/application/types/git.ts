import { LineRange } from "../../domain/formatting/Model";

/** Captures one immutable baseline decision for a specific editor-buffer snapshot. */
export type GitChangeResult =
  | { kind: "existing"; repositoryRoot: string; baselineRevision: string; relativePath: string; ranges: readonly LineRange[] }
  | { kind: "new"; repositoryRoot: string; relativePath: string; baselineRevision: string | null }
  | { kind: "skipped"; code: string; message: string };

export type GitDocumentRequest = {
  filePath: string;
  source: string;
  workspaceRoots?: readonly string[];
};

/** Candidate discovery includes clean tracked files; buffer inspection determines actual changes. */
export type PhpCandidateResult = {
  files: readonly string[];
  diagnostics: readonly string[];
};
