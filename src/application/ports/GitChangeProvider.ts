import { GitChangeResult, GitDocumentRequest, PhpCandidateResult } from "../types/git";

/** Supplies Git scope for the caller's source, without reading current file contents as a substitute. */
export interface GitChangeProvider {
  inspect(request: GitDocumentRequest): Promise<GitChangeResult>;
}

/** Enumerates PHP candidates within explicitly supplied workspace roots. */
export interface PhpCandidateProvider {
  listPhpCandidates(workspaceRoots: readonly string[], cancelled?: () => boolean): Promise<PhpCandidateResult>;
}
