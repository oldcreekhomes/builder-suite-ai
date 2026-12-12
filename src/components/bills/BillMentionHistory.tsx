import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { User, Calendar } from 'lucide-react';
import { format } from 'date-fns';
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
  return <div aria-label="Notification history">
    <label className="text-sm font-medium mb-2 block text-muted-foreground">Notification history</label>
    <div className="space-y-2">{data.map(m => {
      const author = `${m.author?.first_name || ''} ${m.author?.last_name || ''}`.trim() || 'Team member';
      const status = m.notification_sent_at ? 'Email sent' : m.notification_status === 'failed' ? 'Email not sent' : 'Sending email…';
      return <div key={m.id} className="bg-muted/50 rounded-md p-3 text-sm border border-border/50">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 text-muted-foreground"><User className="h-3 w-3" /><span className="font-medium">{author}</span><span className="text-xs">· {status}</span></div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground"><Calendar className="h-3 w-3" /><span>{format(new Date(m.created_at), 'MM/dd/yyyy')}</span></div>
        </div>
        <p className="whitespace-pre-wrap">{m.note_text}</p>
        {!m.notification_sent_at && m.notification_status === 'failed' && <Button variant="outline" size="sm" className="mt-2" disabled={retry.isPending} onClick={() => retry.mutate(m.id)}>Retry notification</Button>}
      </div>;
    })}</div>
  </div>;
}
