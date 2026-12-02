const BURST_EMOJIS = ['🚀', '📚', '🔥', '😂', '📦', '⚡', '✨'] as const;

/**
 * Lightweight, Android-safe click-triggered emoji burst.
 * Spawns 6–7 GPU-composited floating emojis at click coordinates and auto-removes
 * them after ~720ms. Zero continuous animations; respects prefers-reduced-motion.
 */
export function triggerEmojiBurst(
  event?: { clientX?: number; clientY?: number; currentTarget?: EventTarget | null },
  customEmojis?: readonly string[]
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  let originX = window.innerWidth / 2;
  let originY = window.innerHeight / 2;

  if (event && typeof event.clientX === 'number' && typeof event.clientY === 'number' && (event.clientX > 0 || event.clientY > 0)) {
    originX = event.clientX;
    originY = event.clientY;
  } else if (event?.currentTarget instanceof HTMLElement) {
    const rect = event.currentTarget.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
  }

  const palette = customEmojis && customEmojis.length > 0 ? customEmojis : BURST_EMOJIS;
  const count = 7;

  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText =
    'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';

  for (let i = 0; i < count; i++) {
    const span = document.createElement('span');
    span.textContent = palette[i % palette.length];
    span.className = 'emoji-burst-particle';

    const angle = -Math.PI / 2 + ((i - (count - 1) / 2) / count) * Math.PI * 1.15 + (Math.random() - 0.5) * 0.25;
    const distance = 48 + Math.random() * 44;
    const dx = Math.round(Math.cos(angle) * distance);
    const dy = Math.round(Math.sin(angle) * distance - 18);
    const rot = Math.round((Math.random() - 0.5) * 34);

    span.style.left = `${originX}px`;
    span.style.top = `${originY}px`;
    span.style.setProperty('--dx', `${dx}px`);
    span.style.setProperty('--dy', `${dy}px`);
    span.style.setProperty('--rot', `${rot}deg`);
    container.appendChild(span);
  }

  document.body.appendChild(container);
  window.setTimeout(() => {
    container.remove();
  }, 750);
}
