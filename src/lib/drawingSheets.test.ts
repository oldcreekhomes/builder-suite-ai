// @ts-ignore
import { expect, test } from "bun:test";
import { cleanSheetNumber, sheetKey, sheetIdentity, nextVersionFor, disciplineFor, orderDrawingDisciplines, resolveDrawingDiscipline } from "./drawingSheets";

test("same sheet number with different formatting is the same sheet", () => {
  expect(sheetKey("A-101")).toBe(sheetKey("a 101"));
  expect(sheetKey("A-101")).not.toBe(sheetKey("A-102"));
});

test("new sheet starts at version 1", () => {
  expect(nextVersionFor(sheetIdentity("Architectural", "A-101"), new Map())).toBe(1);
});

test("re-uploading an existing sheet becomes the next version", () => {
  expect(nextVersionFor(sheetIdentity("Architectural", "A101"), new Map([["Architectural|A101", 2]]))).toBe(3);
});

test("the same sheet twice in one upload gets consecutive versions", () => {
  const id = sheetIdentity("Architectural", "A-101");
  expect(nextVersionFor(id, new Map([[id, 1]]), [id])).toBe(3);
});

test("the same sheet number in another discipline is a different sheet, not the next version", () => {
  const saved = new Map([[sheetIdentity("Civil", "1"), 5]]);
  expect(nextVersionFor(sheetIdentity("Mechanical", "1"), saved)).toBe(1);
  expect(nextVersionFor(sheetIdentity("Civil", "1"), saved)).toBe(6);
});

test("discipline comes from the sheet letter", () => {
  expect(disciplineFor("S-201")).toBe("Structural");
});

test("discipline tabs start with Civil in construction sequence and never add All", () => {
  expect(orderDrawingDisciplines(["Electrical", "Civil", "Architectural", "Mechanical"])).toEqual([
    "Civil", "Architectural", "Mechanical", "Electrical",
  ]);
  expect(orderDrawingDisciplines(["Civil", "Architectural"])).not.toContain("All");
});

test("only disciplines present in the drawing set are returned", () => {
  expect(orderDrawingDisciplines(["Plumbing", "Civil"])).toEqual(["Civil", "Plumbing"]);
});

test("an editable upload discipline overrides the sheet prefix", () => {
  expect(resolveDrawingDiscipline("A-101", "Civil")).toBe("Civil");
  expect(resolveDrawingDiscipline("A-101", null)).toBe("Architectural");
});

test("page counts are stripped from sheet numbers", () => {
  expect(cleanSheetNumber("2 of 19")).toBe("2");
  expect(cleanSheetNumber("Sheet 3 of 19")).toBe("3");
  expect(cleanSheetNumber("2/19")).toBe("2");
  expect(cleanSheetNumber("SHEET 2")).toBe("2");
});

test("real sheet codes are kept", () => {
  expect(cleanSheetNumber("A-101")).toBe("A-101");
});

test("2 of 19 and 2 are the same sheet", () => {
  expect(sheetKey("2 of 19")).toBe(sheetKey("2"));
});

test("a new version keeps the existing sheet's discipline", () => {
  expect(resolveDrawingDiscipline("A-101", null, "Civil")).toBe("Civil");
});

test("sheets with no recognized letter default to Civil, never Other", () => {
  expect(disciplineFor("3")).toBe("Civil");
  expect(resolveDrawingDiscipline("9A", "Other", null)).toBe("Civil");
});
