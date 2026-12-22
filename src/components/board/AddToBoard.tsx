import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Plus, SquareKanban } from 'lucide-react';
import { api } from '@/lib/api';
import type { Board, ChannelCardData } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

/** Añade un canal (como tarjeta) al panel indicado, colocándolo a la derecha del contenido existente. */
export async function addChannelToBoard(boardId: string, input: string, role: 'target' | 'competitor' = 'competitor') {
  const [card, board] = await Promise.all([
    api<ChannelCardData>(`/api/boards/${boardId}/card`, { body: { input, role } }),
    api<Board>(`/api/boards/${boardId}`),
  ]);
  if (board.nodes.some((n) => n.type === 'channel' && n.data.channelId === card.channelId)) {
    toast.info(`${card.title} ya está en «${board.name}»`);
    return board;
  }
  const chans = board.nodes.filter((n) => n.type === 'channel');
  const col = chans.length % 4;
  const row = Math.floor(chans.length / 4);
  const node = { id: `ch-${card.channelId}`, type: 'channel' as const, position: { x: 80 + col * 340, y: 80 + row * 360 }, data: card };
  const patch: Partial<Board> = { nodes: [...board.nodes, node] };
  if (role === 'target') patch.targetChannelId = card.channelId;
  const updated = await api<Board>(`/api/boards/${boardId}`, { method: 'PUT', body: patch });
  toast.success(`${card.title} añadido a «${board.name}»`, { action: { label: 'Abrir', onClick: () => (location.href = `/boards/${boardId}`) } });
  return updated;
}

export function AddToBoardDialog({ channelId, title, open, onOpenChange }: { channelId: string; title: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [boards, setBoards] = useState<{ id: string; name: string; channels: number }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    if (open) api('/api/boards').then(setBoards).catch(() => setBoards([]));
  }, [open]);

  async function add(boardId: string, role: 'target' | 'competitor') {
    setBusy(boardId + role);
    try {
      await addChannelToBoard(boardId, channelId, role);
      onOpenChange(false);
    } finally {
      setBusy(null);
    }
  }
  async function createAndAdd() {
    setBusy('new');
    try {
      const b = await api<Board>('/api/boards', { body: { name: name || `Competencia de ${title}` } });
      await addChannelToBoard(b.id, channelId, 'target');
      onOpenChange(false);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Añadir «{title}» a un panel</DialogTitle>
          <DialogDescription>Como canal objetivo (el tuyo o el que quieres analizar) o como competidor.</DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1.5 overflow-auto">
          {boards === null && <div className="py-6 text-center text-sm text-muted-foreground">Cargando…</div>}
          {boards?.map((b) => (
            <div key={b.id} className="flex items-center gap-2 rounded-lg border p-2">
              <SquareKanban className="size-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{b.name}</div>
                <div className="text-xs text-muted-foreground">{b.channels} canales</div>
              </div>
              <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => add(b.id, 'target')}>
                {busy === b.id + 'target' ? <Loader2 className="size-3 animate-spin" /> : 'Objetivo'}
              </Button>
              <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => add(b.id, 'competitor')}>
                {busy === b.id + 'competitor' ? <Loader2 className="size-3 animate-spin" /> : 'Competidor'}
              </Button>
            </div>
          ))}
          {boards?.length === 0 && <div className="py-2 text-sm text-muted-foreground">Aún no tienes paneles.</div>}
        </div>
        <div className="flex gap-2 border-t pt-3">
          <Input placeholder={`Competencia de ${title}`} value={name} onChange={(e) => setName(e.target.value)} />
          <Button disabled={!!busy} onClick={createAndAdd}>
            {busy === 'new' ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Nuevo panel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
