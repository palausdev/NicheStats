/** Abre la ficha de un vídeo (la escucha VideoDetailHost, montado en el layout). */
export function openVideo(id: string) {
  window.dispatchEvent(new CustomEvent('video:open', { detail: { id } }));
}
