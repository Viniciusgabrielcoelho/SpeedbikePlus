/** Formatação pt-BR sem depender de Intl (Hermes pode não trazer todos os locales). */

export function formatNumber(value: number): string {
  const rounded = Math.round(value);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatDateTime(iso: string | null): string {
  if (!iso) {
    return 'Nenhuma conexão registrada';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Nenhuma conexão registrada';
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} às ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}
