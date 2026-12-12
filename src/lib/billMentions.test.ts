// @ts-ignore
import { expect, test } from 'bun:test';
import { insertMention, memberName, mentionAtCaret, mentionToken } from './billMentions';
const matt = { id: 'matt', first_name: 'Matt', last_name: 'Gray', email: 'matt@example.test' };
test('typing @ offers a team member at the caret', () => { expect(mentionAtCaret('Please review @Ma', 17)).toEqual({ start: 14, query: 'Ma' }); });
test('ordinary email addresses do not activate team tagging', () => { expect(mentionAtCaret('matt@example.test', 17)).toBeNull(); });
test('choosing a member preserves text after the caret', () => { expect(insertMention('Ask @Ma about this', 4, 7, '@Matt Gray')).toEqual({ value: 'Ask @Matt Gray about this', caret: 15 }); });
test('same-name teammates are tagged by email rather than notifying both', () => { expect(mentionToken(matt, [matt, { ...matt, id: 'second', email: 'second@example.test' }])).toBe('@matt@example.test'); });
test('a uniquely named member is tagged by full name', () => { expect(mentionToken(matt, [matt])).toBe('@Matt Gray'); });
test('unnamed members use their email', () => { expect(memberName({ ...matt, first_name: '', last_name: '' })).toBe('matt@example.test'); });

test('adding a staged note preserves the existing attributed history', async () => {
  const { appendBillNote, formatBillNote } = await import('./billNoteUtils');
  const old = 'Jole Ann | 12/12/2026: Invoice is on hold';
  const saved = appendBillNote(old, formatBillNote('Matt Gray', '@Jole Ann please review'));
  expect(saved).toMatch(/^Matt Gray \| \d{2}\/\d{2}\/\d{4}: @Jole Ann please review/);
  expect(saved.endsWith('\n\n' + old)).toBe(true);
});
