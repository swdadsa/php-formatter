import { FormatResult } from "../../domain/formatting/Model";
import { FormatDocumentRequest } from "../useCases/FormatDocument";

/** Mirrors only the cancellation capability needed at the editor boundary. */
export interface CancellationLike {
  readonly isCancellationRequested: boolean;
  onCancellationRequested(listener: () => void): { dispose(): void };
}

/** Moves Git and synchronous parsing off the editor extension-host thread. */
export interface BackgroundFormatter {
  format(request: FormatDocumentRequest, cancellation: CancellationLike, timeoutMs: number): Promise<FormatResult>;
}
