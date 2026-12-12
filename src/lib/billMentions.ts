export interface MentionMember { id: string; first_name: string | null; last_name: string | null; email: string }
export function memberName(member: MentionMember) {
  return `${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email;
}
export function mentionToken(member: MentionMember, members: MentionMember[]) {
  const name = memberName(member);
  // Identically named people are tagged by email to keep responsibility unambiguous.
  return '@' + (members.filter(m => memberName(m).toLowerCase() === name.toLowerCase()).length > 1 ? member.email : name);
}
export function mentionAtCaret(value: string, caret: number) {
  const match = value.slice(0, caret).match(/(?:^|\s)@([^@\n,;.!?]*)$/);
  return match ? { start: caret - match[1].length - 1, query: match[1] } : null;
}
export function insertMention(value: string, start: number, caret: number, token: string) {
  return { value: value.slice(0, start) + token + (value.slice(caret).startsWith(' ') ? '' : ' ') + value.slice(caret), caret: start + token.length + 1 };
}
