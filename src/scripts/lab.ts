import { run, toLines } from '../lib/lab/shell.js';

const root = document.querySelector<HTMLElement>('[data-lab]')!;
const lesson = root.dataset.lab!;
const screen = root.querySelector<HTMLElement>('[data-uscita]')!;
const input = root.querySelector<HTMLInputElement>('#comando')!;
const files: Record<string, string[]> = {};
const history: string[] = [];
let position = 0;
const MAX_LINES = 2000;

function print(text: string, className = '') {
  const line = document.createElement('div');
  line.textContent = text || ' ';
  if (className) line.className = className;
  screen.append(line);
  while (screen.childElementCount > MAX_LINES) screen.firstElementChild!.remove();
  screen.scrollTop = screen.scrollHeight;
}

root.querySelector('[data-comando]')!.addEventListener('submit', (event) => {
  event.preventDefault();
  const line = input.value.trim();
  input.value = '';
  if (!line) return;
  history.push(line);
  position = history.length;
  if (line === 'clear') return screen.replaceChildren();
  print(`$ ${line}`, 'prompt');
  try {
    for (const row of run(line, files)) print(row);
  } catch (error) {
    print((error as Error).message, 'errore');
  }
});

input.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  position = Math.max(0, Math.min(history.length, position + (event.key === 'ArrowUp' ? -1 : 1)));
  input.value = history[position] ?? '';
});

for (const item of root.querySelectorAll<HTMLElement>('[data-domanda]')) {
  item.querySelector('[data-risposta]')!.addEventListener('submit', async (event) => {
    event.preventDefault();
    const field = item.querySelector<HTMLInputElement>('[name=risposta]')!;
    const button = item.querySelector<HTMLButtonElement>('button')!;
    const result = item.querySelector<HTMLElement>('[data-esito]')!;
    button.disabled = true;
    try {
      const response = await fetch('/api/risposta/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lezione: lesson, domanda: item.dataset.domanda, risposta: field.value }),
      });
      if (response.status === 401) throw new Error('La sessione è scaduta: accedi di nuovo.');
      if (!response.ok) throw new Error('Il server non ha risposto. Riprova fra poco.');
      const { giusta, spiegazione } = await response.json();
      result.classList.toggle('no', !giusta);
      result.textContent = giusta ? `Giusto. ${spiegazione}` : 'Non è questa. Controlla il comando o apri l’aiuto.';
      if (giusta) {
        field.readOnly = true;
        button.hidden = true;
        item.querySelector('details')?.remove();
      }
    } catch (error) {
      result.classList.add('no');
      result.textContent = error instanceof TypeError ? 'Connessione assente. Riprova.' : (error as Error).message;
    } finally {
      button.disabled = false;
    }
  });
}

try {
  await Promise.all(
    root.dataset.file!.split(',').map(async (name) => {
      const response = await fetch(`/api/lab/${lesson.split('/')[0]}/${name}`);
      if (!response.ok) throw new Error();
      files[name] = toLines(await response.text());
    }),
  );
  print(`File disponibili: ${Object.keys(files).join(', ')}. Scrivi help per i comandi.`);
  input.disabled = false;
  input.placeholder = '';
} catch {
  print('I file del laboratorio non si sono caricati. Ricarica la pagina.', 'errore');
}
