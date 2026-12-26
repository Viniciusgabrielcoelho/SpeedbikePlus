/** Formatação pt-BR sem Intl (Hermes pode não trazer todos os locales). */

export function formatClock(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** RPM compacto no estilo do painel: 3.2k acima de 1000, inteiro abaixo. */
export function formatRpm(rpm: number): string {
  const safe = Math.max(0, Math.round(rpm));
  return safe >= 1000 ? `${(safe / 1000).toFixed(1)}k` : String(safe);
}

/** Índice do mapa enviado pelo módulo: 0=Original, 1=Mapa 1, 2=Mapa 2. */
export function formatMapLabel(index?: number): string {
  if (index === undefined || !Number.isInteger(index) || index < 0) {
    return '--';
  }
  if (index === 0) {
    return 'Original';
  }
  return String(index);
}
