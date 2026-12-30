const zone = 'Europe/Rome';
const make = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('it-IT', { timeZone: zone, ...options });

const long = make({ day: 'numeric', month: 'long', year: 'numeric' });
const short = make({ day: 'numeric', month: 'short' });
const moment = make({ day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const month = make({ month: 'long' });

export const longDate = (iso: string) => long.format(new Date(iso));
export const shortDate = (iso: string) => short.format(new Date(iso));
export const dateTime = (iso: string) => moment.format(new Date(iso)).replace(', ', ' alle ').replace(' alle ore ', ' alle ');
export const monthName = (yyyymm: string) => month.format(new Date(`${yyyymm}-15T12:00:00Z`));
export const number = (value: number) => new Intl.NumberFormat('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions).format(value);
