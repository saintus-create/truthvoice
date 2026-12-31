import { describe, expect, it } from "vitest";
import {
  createStatementItem,
  findPotentialDiscrepancies,
  parseStatementLines,
} from "./statementReview";

const item = (id: string, text: string) => ({ ...createStatementItem(text), id });

describe("statement review helpers", () => {
  it("splits transcript sentences and explicit lines into editable statement items", () => {
    const lines = parseStatementLines("I left at eight. I came back at ten.\nThe door was locked.");
    expect(lines.map((line) => line.text)).toEqual([
      "I left at eight.",
      "I came back at ten.",
      "The door was locked.",
    ]);
    expect(lines.every((line) => line.status === "unreviewed" && line.source === "" && line.notes === "")).toBe(true);
  });

  it("flags highly similar wording with an explicit negation difference for human review", () => {
    const result = findPotentialDiscrepancies([
      item("a", "I was at home last night."),
      item("b", "I was not at home last night."),
    ]);
    expect(result).toEqual([{ firstId: "a", secondId: "b", reasons: ["negation marker differs"] }]);
  });

  it("flags changed numeric details when the surrounding wording strongly overlaps", () => {
    const result = findPotentialDiscrepancies([
      item("a", "I arrived at the office at 8."),
      item("b", "I arrived at the office at 10."),
    ]);
    expect(result).toEqual([{ firstId: "a", secondId: "b", reasons: ["numeric detail differs"] }]);
  });

  it("normalizes simple number words and contractions before comparing", () => {
    const result = findPotentialDiscrepancies([
      item("a", "I didn't take two bags."),
      item("b", "I did take 2 bags."),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].reasons).toEqual(["negation marker differs"]);
  });

  it("does not flag unrelated or repeated lines", () => {
    const result = findPotentialDiscrepancies([
      item("a", "I was at home last night."),
      item("b", "The train left the station at 8."),
      item("c", "I was at home last night."),
    ]);
    expect(result).toEqual([]);
  });
});