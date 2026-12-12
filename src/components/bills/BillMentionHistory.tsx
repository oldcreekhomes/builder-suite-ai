import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
export function BillMentionHistory({ billId, open }: { billId?: string; open: boolean }) {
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
  if (!billId) return null;
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading notifications…</p>;
  if (isError) return <p className="text-sm text-destructive">Could not load notification history.</p>;
  if (!data.length) return null;
  return <section className="space-y-2" aria-label="Notification history"><h3 className="text-sm font-medium">Notification history</h3>{data.map(m => <div key={m.id} className="rounded-md border p-3 text-sm space-y-1">
    <div className="flex items-center justify-between gap-2"><Badge variant="secondary">@{m.tagged_name}</Badge><span>{m.notification_sent_at ? 'Email sent' : m.notification_status === 'failed' ? 'Email not sent' : 'Sending email…'}</span></div>
    <p className="text-muted-foreground">Tagged by {`${m.author?.first_name || ''} ${m.author?.last_name || ''}`.trim() || 'Team member'} · {new Date(m.created_at).toLocaleString()}</p>
    <p className="whitespace-pre-wrap">{m.note_text}</p>
    {m.notification_sent_at && <p className="text-xs text-muted-foreground">Email accepted {new Date(m.notification_sent_at).toLocaleString()}</p>}
    {!m.notification_sent_at && <Button variant="outline" size="sm" disabled={retry.isPending} onClick={() => retry.mutate(m.id)}>Retry notification</Button>}
  </div>)}</section>;
}
