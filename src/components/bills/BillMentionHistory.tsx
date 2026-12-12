import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
export function useBillMentionHistory(billId: string | undefined, open: boolean) {
  const queryClient = useQueryClient();
  const key = ['bill-mention-history', billId];
  const { data = [], isLoading, isError } = useQuery({
    queryKey: key, enabled: open && !!billId,
    queryFn: async () => {
      const { data, error } = await supabase.from('bill_note_mentions').select('*').eq('bill_id', billId!).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const ids = [...new Set(data.map(m => m.created_by).filter(Boolean))];
      const { data: authors, error: authorError } = ids.length ? await supabase.from('users').select('id,first_name,last_name').in('id', ids) : { data: [], error: null };
      if (authorError) throw authorError;
      return data.map(m => ({ ...m, author: authors.find(a => a.id === m.created_by) }));
    },
    refetchInterval: query => open && query.state.data?.some(m => ['pending', 'sending'].includes(m.notification_status)) ? 2000 : false,
  });
  const retry = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.functions.invoke('send-bill-note-mentions', { body: { mentionIds: [id] } });
      if (error) throw new Error(error.context instanceof Response ? await error.context.text() : error.message);
      const result = data?.results?.[0];
      if (result?.status === 'failed') throw new Error(result.error || 'Email could not be sent');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    onError: () => { queryClient.invalidateQueries({ queryKey: key }); toast({ title: 'Notification not sent', description: 'Your note is saved. Check the notification history and try again.', variant: 'destructive' }); },
  });
  return { mentions: data, isError, retry };
}

const norm = (t: string) => (t || '').replace(/\s+/g, ' ').trim();

/** Status line for a note: "Email sent" when it tagged someone, else "Internal note". */
export function NoteMentionStatus({ content, mentions, retry }: { content: string; mentions: any[]; retry: { isPending: boolean; mutate: (id: string) => void } }) {
  const c = norm(content);
  const matches = mentions.filter(m => { const n = norm(m.note_text); return n && (c.includes(n) || n.includes(c)); });
  if (!matches.length) return <span className="text-xs">· Internal note</span>;
  const failed = matches.filter(m => !m.notification_sent_at && m.notification_status === 'failed');
  const label = failed.length ? 'Email not sent' : matches.every(m => m.notification_sent_at) ? 'Email sent' : 'Sending email…';
  return <span className="text-xs">· {label}{failed.length > 0 && <Button variant="link" size="sm" className="h-auto p-0 ml-2" disabled={retry.isPending} onClick={() => failed.forEach(m => retry.mutate(m.id))}>Retry</Button>}</span>;
}
