import { ParsedDocument, SyntaxFact } from "../formatting/Model";

/** Provides relationship queries over project-owned syntax facts. */
export class SyntaxIndex {
  private readonly byParent = new Map<number, SyntaxFact[]>();

  /** Indexes direct children once so layout rules avoid traversing parser data. */
  constructor(readonly document: ParsedDocument) {
    for (const fact of document.syntax) {
      if (fact.parent === null) continue;
      const children = this.byParent.get(fact.parent) ?? [];
      children.push(fact);
      this.byParent.set(fact.parent, children);
    }
  }

  /** Returns children in source/AST order, optionally restricted to a relationship. */
  children(fact: SyntaxFact, edge?: string): SyntaxFact[] {
    return (this.byParent.get(fact.id) ?? []).filter((child) => edge === undefined || child.edge === edge);
  }

  /** Resolves a single optional relationship such as a body or return type. */
  child(fact: SyntaxFact, edge: string): SyntaxFact | undefined {
    return this.children(fact, edge)[0];
  }
}
