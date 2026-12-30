const deck = document.querySelector<HTMLElement>('[data-deck]')!;
const stage = deck.querySelector<HTMLElement>('[data-palco]')!;
const slides = [...deck.querySelectorAll<HTMLElement>('[data-slide]')];
const counter = deck.querySelector<HTMLElement>('[data-conto]')!;
const back = deck.querySelector<HTMLButtonElement>('[data-indietro]')!;
const forward = deck.querySelector<HTMLButtonElement>('[data-avanti]')!;
let current = 0;

function show(index: number) {
  current = Math.max(0, Math.min(slides.length - 1, index));
  slides.forEach((slide, i) => slide.classList.toggle('corrente', i === current));
  counter.textContent = `${current + 1} di ${slides.length}`;
  back.disabled = current === 0;
  forward.disabled = current === slides.length - 1;
  history.replaceState(null, '', `#${current + 1}`);
}

deck.classList.add('attiva-js');
deck.querySelector<HTMLElement>('[data-comandi]')!.hidden = false;
back.addEventListener('click', () => show(current - 1));
forward.addEventListener('click', () => show(current + 1));
deck.querySelector('[data-schermo]')!.addEventListener('click', () => stage.requestFullscreen?.().catch(() => {}));
deck.querySelector('[data-mostra-note]')!.addEventListener('change', (event) =>
  deck.classList.toggle('con-note', (event.target as HTMLInputElement).checked),
);
addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const onControl = (event.target as HTMLElement).closest('a, button, input');
  if (['ArrowRight', 'PageDown'].includes(event.key) || (event.key === ' ' && !onControl)) show(current + 1);
  else if (['ArrowLeft', 'PageUp'].includes(event.key)) show(current - 1);
  else if (event.key === 'Home') show(0);
  else if (event.key === 'End') show(slides.length - 1);
  else return;
  event.preventDefault();
});
show((Number.parseInt(location.hash.slice(1), 10) || 1) - 1);
