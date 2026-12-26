/** Formata um valor de RPM no padrão brasileiro: 12000 -> "12.000". */
export function formatRpm(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
