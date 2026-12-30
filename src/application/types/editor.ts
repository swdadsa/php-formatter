import { LineRange } from "../../domain/formatting/Model";

export type FormatterSettings = {
  enabled: boolean;
  gitChangedLinesOnly: boolean;
  formatOnSave: boolean;
  customRulesEnabled: boolean;
  debug: boolean;
  showNotifications: boolean;
};

/** Captures editor state before any asynchronous work begins. */
export type EditorSnapshot = {
  filePath: string;
  source: string;
  version: number;
  languageId: string;
  scheme: string;
  trusted: boolean;
  workspaceRoots?: readonly string[];
};

export type EditorFormatRequest = {
  snapshot: EditorSnapshot;
  settings: FormatterSettings;
  reason: "provider" | "save" | "command";
  selectionRanges?: readonly LineRange[];
};
