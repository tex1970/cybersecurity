// Il codice arriva dopo il cancelletto dell'indirizzo: si copia nel modulo e si toglie dalla barra.
const field = document.querySelector<HTMLInputElement>('[data-codice]')!;
if (location.hash.length > 1) {
  field.value = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
}
if (!field.value) document.querySelector<HTMLElement>('[data-senza-codice]')!.hidden = false;
