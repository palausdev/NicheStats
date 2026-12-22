---
name: claude-ai
description: Añadir o cambiar funciones de IA en NicheStats usando el CLI de Claude Code con la suscripción del usuario (askClaude, prompts JSON en español, que Claude mire miniaturas, trabajos largos con progreso). Úsala para cualquier análisis, resumen o generación con IA en la app.
---

# IA con la suscripción de Claude

La app **no usa API key de Anthropic**. `src/server/claude.ts` lanza el CLI de Claude Code en modo headless:

```ts
import { askClaude, parseJsonReply } from './claude';

const r = await askClaude(prompt, {
  system: 'Eres … Respondes en español. Respondes solo con JSON válido.',
  timeoutMs: 180_000,
  // Para que lea imágenes: descárgalas a una carpeta temporal
  tools: ['Read'],
  cwd: dirConLasImagenes,
});
const data = parseJsonReply<MiTipo>(r.text); // tolera ```json y texto alrededor
```

- Autenticación: la sesión de Claude Code (`claude auth login`). La app **nunca** pide, lee ni guarda credenciales; `claudeLoggedIn()` se lo pregunta a `claude auth status`. El CLI se autodetecta (PATH, `~/.local/bin`, el que trae la app de escritorio) o se fija con `CLAUDE_BIN`.
- `askClaude` limpia del entorno `ANTHROPIC_*` y `CLAUDE_CODE_*` (heredados de otra sesión) para que solo cuente la sesión del CLI.
- Sin herramientas por defecto (`--tools ""`). Para imágenes, solo `Read` con `cwd` apuntando a la carpeta temporal; bórrala al terminar.

## Cómo escribir los prompts

- En español, con los **datos reales** (cifras con `num()`, ids de vídeo entre corchetes para poder enlazarlos).
- Pide **«Devuelve SOLO un JSON:»** con la forma exacta y los nombres de campo en español (`titulo`, `angulo`, `miniatura`, `formula`, `basadoEn`…).
- Pide que diga cuándo un dato es débil (pocas muestras) y que no invente.
- Para listas que se enlazan con datos, pide ids (`"basadoEn": ["ids de vídeo"]`) y resuélvelos tú contra tus mapas.

## Tiempos y progreso

- Una respuesta corta tarda 10-30 s; con imágenes o mucho contexto, 1-3 min.
- Si pasa de ~20 s, no bloquees la petición HTTP: arranca un trabajo (`startIdeaBoard` en `ideaBoard.ts`), devuelve su id y consúltalo por sondeo (`/api/jobs/[id]`) mostrando pasos en la interfaz.

## Errores

- `friendly()` traduce los fallos de autenticación (sin sesión o caducada) a mensajes con la solución.
- Si Claude no devuelve JSON, `parseJsonReply` lanza un error: muéstralo y deja reintentar.

## Dónde se usa

Estrategia del panel (`boardAI`), análisis de canal (`channelAI`), panel desde una idea (búsquedas → filtro de relevancia → miniaturas e ideas), ideas del proyecto (`generateProjectIdeas`) y resumen de comentarios (`commentsInsight`).
