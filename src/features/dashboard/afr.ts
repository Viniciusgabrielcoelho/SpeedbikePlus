/**
 * Conversão aproximada da sonda lambda para AFR.
 *
 * O módulo envia a leitura bruta do ADC (u16) no campo `probe` do TFAD.
 * O sensor/controlador wideband real não é identificado, então usamos o
 * mapeamento linear mais comum de controladores wideband analógicos:
 *
 *   0 V   -> 10 AFR
 *   5 V   -> 20 AFR
 *   ADC de 10 bits (0..1023)
 *
 * TODO(calibração): trocar as constantes pelos valores do controlador
 * da moto (ex.: curva da LC-2/AEM) depois de medir com referência.
 */
export const PROBE_ADC_MAX = 1023;
export const AFR_MIN = 10;
export const AFR_MAX = 20;
/** AFR estequiométrico da gasolina. */
export const AFR_STOICH = 14.7;

export function probeToAfr(raw: number): number {
  const clamped = Math.max(0, Math.min(PROBE_ADC_MAX, raw));
  return AFR_MIN + (clamped / PROBE_ADC_MAX) * (AFR_MAX - AFR_MIN);
}

/**
 * Lambda equivalente (1.00 = estequiométrico), no padrão dos widebands
 * FuelTech que exibem λ em vez de AFR. Faixa resultante: ~0.68 a 1.36.
 */
export function probeToLambda(raw: number): number {
  return probeToAfr(raw) / AFR_STOICH;
}

/** Proporção normalizada (0..1) da leitura bruta, para barras. */
export function probeRatio(raw: number): number {
  return Math.max(0, Math.min(1, raw / PROBE_ADC_MAX));
}
