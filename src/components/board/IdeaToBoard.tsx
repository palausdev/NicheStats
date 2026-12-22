import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleAlert, Loader2, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/app/shared';

type Format = 'long' | 'shorts' | 'both';

interface Job {
  id: string;
  status: 'running' | 'done' | 'error';
  step: number;
  steps: string[];
  detail?: string;
  boardId?: string;
  error?: string;
  startedAt: string;
}

const EXAMPLES = [
  'Canal faceless en español de historia militar: batallas poco conocidas contadas como un thriller, con mapas animados.',
  'Shorts de curiosidades de ciencia que se puedan explicar en 40 segundos con un experimento casero.',
  'Documentales de 20-30 minutos sobre cómo se vive en lugares remotos del mundo.',
];

export default function IdeaToBoard() {
  const [idea, setIdea] = useState('');
  const [format, setFormat] = useState<Format>('long');
  const [competitors, setCompetitors] = useState('6');
  const [searches, setSearches] = useState('2');
  const [language, setLanguage] = useState('auto');
  const [region, setRegion] = useState('any');
  const [keywords, setKeywords] = useState('');
  const [job, setJob] = useState<Job | null>(null);
  const [project, setProject] = useState<{ id: string; name: string; niche?: string; format: Format } | null>(null);
  const [now, setNow] = useState(Date.now());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Reanudar si se recarga la página con ?job=
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const id = sp.get('job');
    if (id) poll(id);
    // Desde el Niche Finder: «Crear panel con este nicho»
    const fromNiche = sp.get('idea');
    if (fromNiche) setIdea(fromNiche);
    const pid = sp.get('project');
    if (pid)
      api<{ project: { id: string; name: string; niche?: string; format: Format } }>(`/api/projects/${pid}`, { silent: true })
        .then(({ project: p }) => {
          setProject(p);
          if (p.niche) setIdea(p.niche);
          setFormat(p.format);
        })
        .catch(() => {});
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (job?.status !== 'running') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [job?.status]);

  async function poll(id: string) {
    try {
      const j = await api<Job>(`/api/jobs/${id}`, { silent: true });
      setJob(j);
      if (j.status === 'running') timer.current = setTimeout(() => poll(id), 1500);
      if (j.status === 'done' && j.boardId) setTimeout(() => (location.href = `/boards/${j.boardId}`), 1200);
    } catch {
      setJob(null);
      history.replaceState(null, '', location.pathname);
    }
  }

  async function start() {
    const j = await api<Job>('/api/boards/generate', {
      body: {
        idea,
        format,
        competitors: +competitors,
        searches: +searches,
        language: language === 'auto' ? undefined : language,
        region: region === 'any' ? '' : region,
        keywords: keywords.trim() || undefined,
        projectId: project?.id,
      },
    });
    history.replaceState(null, '', `?job=${j.id}${project ? `&project=${project.id}` : ''}`);
    setJob(j);
    poll(j.id);
  }

  const nSearch = keywords.trim() ? Math.min(3, keywords.split(',').filter((s) => s.trim()).length) : +searches;
  const cost = nSearch * (format === 'long' ? 2 : 1) * 102 + +competitors * 9;
  const elapsed = job ? Math.max(0, Math.round((now - +new Date(job.startedAt)) / 1000)) : 0;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Crear panel desde una idea"
        description="Cuéntame qué quieres hacer. Busco a tu competencia, saco sus vídeos outlier en el formato que elijas, Claude estudia las miniaturas que mejor han funcionado y te monto un panel con fórmulas de miniatura e ideas de vídeo listas para trabajar."
      />

      {!job || job.status === 'error' ? (
        <Card>
          <CardContent className="space-y-5">
            {job?.status === 'error' && (
              <div className="flex gap-2 rounded-lg border border-[#d03b3b]/40 bg-[#d03b3b]/10 p-3 text-sm">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" />
                <div>
                  <div className="font-medium">No se pudo crear el panel</div>
                  <div className="text-muted-foreground">{job.error}</div>
                </div>
              </div>
            )}
            {project && (
              <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                Panel para el proyecto <b>{project.name}</b>. Las ideas que salgan las podrás mandar a su Kanban.
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="idea">Tu idea</Label>
              <Textarea id="idea" rows={4} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Ej.: Canal faceless en español de historia militar, batallas poco conocidas contadas como un thriller…" />
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLES.map((e) => (
                  <button key={e} onClick={() => setIdea(e)} className="rounded-md border px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                    {e.slice(0, 60)}…
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Formato</Label>
              <ToggleGroup type="single" variant="outline" value={format} onValueChange={(v) => v && setFormat(v as Format)}>
                <ToggleGroupItem value="long" className="px-4">
                  Vídeos largos
                </ToggleGroupItem>
                <ToggleGroupItem value="shorts" className="px-4">
                  Shorts
                </ToggleGroupItem>
                <ToggleGroupItem value="both" className="px-4">
                  Ambos
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Pick label="Competidores a analizar" value={competitors} onChange={setCompetitors} options={[['4', '4'], ['6', '6'], ['8', '8'], ['10', '10']]} />
              <Pick label="Búsquedas en YouTube" value={searches} onChange={setSearches} options={[['1', '1 (rápido)'], ['2', '2 (recomendado)'], ['3', '3 (más amplio)']]} />
              <Pick label="Idioma del público" value={language} onChange={setLanguage} options={[['auto', 'El de la idea'], ['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['de', 'Alemán']]} />
              <Pick label="Región" value={region} onChange={setRegion} options={[['any', 'Global'], ['ES', 'España'], ['MX', 'México'], ['AR', 'Argentina'], ['CO', 'Colombia'], ['US', 'EE. UU.']]} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="kw">Tus búsquedas (opcional)</Label>
              <Input id="kw" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Separadas por comas. Si lo dejas vacío, Claude las saca de tu idea." />
            </div>

            <div className="flex items-center justify-between gap-4 border-t pt-4">
              <span className="text-xs text-muted-foreground">
                Coste máximo ≈ {cost} unidades de YouTube (menos si ya tienes datos guardados) · 2-4 minutos · usa tu suscripción de Claude
              </span>
              <Button size="lg" disabled={idea.trim().length < 8} onClick={start}>
                <Sparkles className="size-4" /> Crear panel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{job.status === 'done' ? '¡Panel listo!' : 'Creando tu panel…'}</CardTitle>
            <CardDescription>
              {job.status === 'done' ? 'Abriéndolo…' : `Llevamos ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}. Puedes dejar esta página abierta; el trabajo sigue aunque la recargues.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {job.steps.map((s, i) => {
              const done = job.status === 'done' || i < job.step;
              const active = job.status === 'running' && i === job.step;
              return (
                <div key={s} className={cn('flex items-start gap-3', !done && !active && 'opacity-40')}>
                  <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', done ? 'bg-[#199e70] text-white' : active ? 'bg-accent' : 'bg-muted')}>
                    {done ? <Check className="size-3" /> : active ? <Loader2 className="size-3 animate-spin" /> : <span className="text-[10px]">{i + 1}</span>}
                  </span>
                  <div>
                    <div className="text-sm font-medium">{s}</div>
                    {active && job.detail && <div className="text-xs text-muted-foreground">{job.detail}</div>}
                  </div>
                </div>
              );
            })}
            {job.status === 'done' && job.boardId && (
              <Button className="mt-2" asChild>
                <a href={`/boards/${job.boardId}`}>
                  Abrir panel <ArrowRight className="size-4" />
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
