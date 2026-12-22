import { useEffect, useState } from 'react';
import { ArrowRight, Plus, Sparkles, SquareKanban, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { Board } from '@/lib/types';
import { ago } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Empty, PageHeader } from '@/components/app/shared';

type Row = Omit<Board, 'nodes' | 'edges'> & { channels: number; notes: number };

export default function BoardsList() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    api<Row[]>('/api/boards').then(setRows);
  }, []);

  async function create() {
    const b = await api<Board>('/api/boards', { body: { name } });
    location.href = `/boards/${b.id}`;
  }
  async function remove(id: string, n: string) {
    if (!confirm(`¿Borrar el panel «${n}»? No se puede deshacer.`)) return;
    await api(`/api/boards/${id}`, { method: 'DELETE' });
    setRows((r) => r?.filter((x) => x.id !== id) ?? null);
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Paneles de competencia" description="Cada panel es un lienzo infinito: añade tu canal como objetivo, tus competidores, notas y outliers, y genera el análisis de dónde tirar.">
        <form
          data-tour="boards-new"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <Input placeholder="Nombre del panel" value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
          <Button type="submit">
            <Plus className="size-4" /> Nuevo panel
          </Button>
        </form>
      </PageHeader>
      <a href="/boards/new" data-tour="boards-idea" className="group mb-6 flex items-center gap-4 rounded-xl border border-[#9085e9]/40 bg-gradient-to-r from-[#9085e9]/15 to-transparent p-5 transition-colors hover:border-[#9085e9]/70">
        <div className="flex size-11 items-center justify-center rounded-lg bg-[#9085e9]/25 text-violet">
          <Sparkles className="size-5" />
        </div>
        <div className="flex-1">
          <div className="font-semibold">Crear panel desde una idea</div>
          <div className="text-sm text-muted-foreground">Describe lo que quieres hacer y elige largos o Shorts: te monto la competencia, sus outliers, fórmulas de miniatura e ideas de vídeo.</div>
        </div>
        <ArrowRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1" />
      </a>
      {rows?.length === 0 && (
        <Empty icon={<SquareKanban className="size-8" />} title="Aún no tienes paneles">
          Crea uno y añade canales desde aquí, desde el Niche Finder o desde el análisis de un canal.
        </Empty>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows?.map((b) => (
          <Card key={b.id} className="group relative transition-colors hover:border-foreground/25">
            <a href={`/boards/${b.id}`} className="absolute inset-0" aria-label={b.name} />
            <CardContent>
              <div className="mb-8 flex h-24 items-center justify-center rounded-lg bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:14px_14px]">
                <SquareKanban className="size-8 text-muted-foreground" />
              </div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium">{b.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {b.channels} canales · {b.notes} notas · editado {ago(b.updatedAt)}
                  </div>
                </div>
                <Button size="icon-sm" variant="ghost" className="relative z-10 opacity-0 group-hover:opacity-100" onClick={() => remove(b.id, b.name)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
