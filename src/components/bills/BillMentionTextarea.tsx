import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Textarea, TextareaProps } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { insertMention, memberName, mentionAtCaret, mentionToken, MentionMember } from '@/lib/billMentions';
import { cn } from '@/lib/utils';
interface Props extends Omit<TextareaProps, 'value' | 'onChange'> {
  value: string; onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  billId?: string; projectId?: string;
}
export function BillMentionTextarea({ value, onChange, billId, projectId, ...props }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const { data: members = [], isLoading, isError } = useQuery({
    queryKey: ['bill-mention-members', billId, projectId],
    staleTime: 30000,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in to tag a team member');
      const { data: profile, error: profileError } = await supabase.from('users').select('id,home_builder_id').eq('id', user.id).single();
      if (profileError) throw profileError;
      const tenant = profile.home_builder_id || profile.id;
      let job = projectId;
      if (billId) {
        const { data: bill, error } = await supabase.from('bills').select('project_id').eq('id', billId).single();
        if (error) throw error;
        job = bill.project_id;
      }
      const { data, error } = await supabase.from('users').select('id,first_name,last_name,email').or(`id.eq.${tenant},home_builder_id.eq.${tenant}`).eq('confirmed', true).or('access_revoked.is.null,access_revoked.eq.false').is('pending_removal_at', null).order('first_name');
      if (error) throw error;
      if (!job) return data as MentionMember[];
      // First confirm access to the job; exclusions must never fail open.
      const { error: jobError } = await supabase.from('projects').select('id').eq('id', job).single();
      if (jobError) throw jobError;
      const { data: excluded, error: excludedError } = await supabase.from('project_access_exclusions').select('user_id').eq('project_id', job);
      if (excludedError) throw excludedError;
      const ids = new Set(excluded.map(e => e.user_id));
      return data.filter(m => m.id === tenant || !ids.has(m.id)) as MentionMember[];
    },
  });
  const mention = !dismissed ? mentionAtCaret(value, caret) : null;
  const choices = mention ? members.filter(m => `${memberName(m)} ${m.email}`.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 8) : [];
  const choose = (member: MentionMember) => {
    if (!mention || !ref.current) return;
    const next = insertMention(value, mention.start, caret, mentionToken(member, members));
    onChange({ target: { value: next.value }, currentTarget: { value: next.value } } as React.ChangeEvent<HTMLTextAreaElement>);
    setDismissed(true); setCaret(next.caret);
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(next.caret, next.caret); });
  };
  return <div className="space-y-1">
    <Textarea {...props} ref={ref} value={value} onChange={e => { onChange(e); setCaret(e.target.selectionStart); setDismissed(false); setActive(0); }}
      onClick={e => setCaret(e.currentTarget.selectionStart)}
      onKeyDown={e => {
        if (mention && choices.length) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(n => (n + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length); }
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); choose(choices[Math.min(active, choices.length - 1)]); }
        }
        if (mention && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDismissed(true); }
        props.onKeyDown?.(e);
      }} aria-autocomplete="list" aria-expanded={!!mention} />
    {mention && <div className="rounded-md border bg-popover p-1" role="listbox" aria-label="Tag team member">
      {isLoading ? <p className="p-2 text-sm">Loading team members…</p> : isError ? <p className="p-2 text-sm text-destructive">Could not load team members.</p> : !choices.length ? <p className="p-2 text-sm text-muted-foreground">No matching team members.</p> : choices.map((member, index) => <button key={member.id} type="button" role="option" aria-label={`${memberName(member)} ${member.email}`} aria-selected={index === active} className={cn('w-full rounded-sm px-2 py-1.5 text-left text-sm', index === active && 'bg-accent text-accent-foreground')} onMouseDown={e => e.preventDefault()} onClick={() => choose(member)}>{memberName(member)}<span className="ml-2 text-muted-foreground">{member.email}</span></button>)}
    </div>}
    <p className="text-xs text-muted-foreground">Type @ to tag a team member. Email is sent when the bill note is saved.</p>
  </div>;
}
