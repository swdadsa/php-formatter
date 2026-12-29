import * as vscode from "vscode";
import { FormatterSettings } from "../../application/types/editor";
import { EXTENSION_SECTION } from "../../constants";

/** Reads resource/language-aware settings without rewriting editor or user configuration. */
export function readSettings(document: vscode.TextDocument): FormatterSettings {
  const config = vscode.workspace.getConfiguration(EXTENSION_SECTION, { uri: document.uri, languageId: document.languageId });
  return {
    enabled: config.get<boolean>("enabled", true),
    gitChangedLinesOnly: config.get<boolean>("gitChangedLinesOnly", true),
    formatOnSave: config.get<boolean>("formatOnSave", true),
    customRulesEnabled: config.get<boolean>("customRules.enabled", false),
    debug: config.get<boolean>("debug", false),
    showNotifications: config.get<boolean>("showNotifications", false),
  };
}
