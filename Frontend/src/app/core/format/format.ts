// Ecuador uses the US dollar.
const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });

/** `25` → "$25,00"; `1234.5` → "$1.234,50". */
export function formatUsd(amount: number): string {
  return usd.format(amount);
}

/** `45` → "45 min"; `60` → "1 h"; `90` → "1 h 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${rest} min`;
  }
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
