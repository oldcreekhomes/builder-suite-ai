// @ts-ignore bun test runner
import { expect, test } from 'bun:test';
import { parseLotSelection, splitLotAmounts, lotSelectionLabel, selectLotByClick } from './lotSplit';
const lots = Array.from({ length: 19 }, (_, i) => ({ id: `lot-${i + 1}`, lot_number: i + 1 }));
test('click 13 then Shift-click 19 selects exactly lots 13 through 19', () => {
  const first = selectLotByClick(lots, [], 'lot-13', null, false);
  expect(selectLotByClick(lots, first, 'lot-19', 'lot-13', true)).toEqual(lots.slice(12).map(l => l.id));
});
test('plain clicks on 13 and 19 select only those two lots and toggle independently', () => {
  const first = selectLotByClick(lots, [], 'lot-13', null, false);
  const second = selectLotByClick(lots, first, 'lot-19', 'lot-13', false);
  expect(second).toEqual(['lot-13', 'lot-19']);
  expect(selectLotByClick(lots, second, 'lot-13', 'lot-19', false)).toEqual(['lot-19']);
});
test('reverse Shift-click preserves unrelated lots and works across columns', () => {
  expect(selectLotByClick(lots, ['lot-2', 'lot-19'], 'lot-13', 'lot-19', true)).toEqual(['lot-2', ...lots.slice(12).map(l => l.id)]);
  expect(selectLotByClick(lots, ['lot-9'], 'lot-13', 'lot-9', true)).toEqual(lots.slice(8, 13).map(l => l.id));
});
test('Shift-click without an anchor selects just the clicked lot', () => {
  expect(selectLotByClick(lots, [], 'lot-13', null, true)).toEqual(['lot-13']);
});
test('Nob Hill range 13-19 selects exactly seven lots and never allocates to lots 1-12', () => {
  expect(parseLotSelection('13-19', lots)).toEqual({ ids: ['lot-13', 'lot-14', 'lot-15', 'lot-16', 'lot-17', 'lot-18', 'lot-19'] });
});
test('Nob Hill $16,693 split across seven lots preserves every cent', () => {
  expect(splitLotAmounts(16693, 7)).toEqual([2384.71, 2384.71, 2384.71, 2384.71, 2384.71, 2384.71, 2384.74]);
  expect(splitLotAmounts(16693, 7).reduce((s, a) => s + Math.round(a * 100), 0)).toBe(1669300);
});
test('mixed ranges deduplicate actual job lots and reject missing lots', () => {
  expect(parseLotSelection('13–15, 15, 19', lots).ids).toEqual(['lot-13', 'lot-14', 'lot-15', 'lot-19']);
  expect(parseLotSelection('13-20', lots).error).toBeDefined();
  expect(parseLotSelection('19-13', lots).error).toBeDefined();
  expect(parseLotSelection('1-3', [lots[0], lots[2]]).error).toBeDefined();
});
test('empty selection cannot split; one selected lot retains full total', () => {
  expect(splitLotAmounts(16693, 0)).toEqual([]);
  expect(splitLotAmounts(16693, 1)).toEqual([16693]);
});
test('subset membership is distinct from all project lots', () => {
  expect(lotSelectionLabel(parseLotSelection('13-19', lots).ids, lots)).toBe('Lots 13–19');
  expect(lotSelectionLabel(lots.map(l => l.id), lots)).toBe('All 19 lots');
  expect(lotSelectionLabel(['lot-2', 'lot-19'], lots)).toBe('2 of 19 lots');
});
