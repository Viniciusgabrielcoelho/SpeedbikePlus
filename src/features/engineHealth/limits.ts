/**
 * Limites e constantes da função 3 (Saúde do Motor).
 * App-only: apenas interpreta `TelemetrySample`; nenhum comando ao módulo.
 *
 * Fórmula geral do duty cycle do injetor (injeção por ciclo):
 *   dutyCyclePct = injectionMs * rpm * injectionsPerRev / 600
 * Derivação: rpm * injectionsPerRev injeções por minuto, cada uma com
 * injectionMs ms ligada ⇒ tempo ligado/min = rpm * injectionsPerRev * injectionMs;
 * dividindo por 60_000 ms/min e multiplicando por 100 ⇒ / 600.
 * Motor 4T com uma injeção a cada duas voltas (injectionsPerRev = 0.5):
 *   dutyCyclePct = injectionMs * rpm / 1200.
 *
 * Temperatura: NÃO existe limite universal. Depende do sensor (ECT/head temp,
 * calibração NTC, ponto de medição) e da moto. Os valores abaixo são apenas os
 * defaults editáveis herdados de useSafetyAlerts.ts (95/87 warning, 105/97
 * danger) e devem ser ajustados pelo usuário à leitura real do sensor.
 * Tensão: limiares de bateria 12,0 V (motor desligado), 12,8 V (motor ligado
 * sem carregar) e 15,0 V (sobretensão) também são defaults editáveis.
 */

export interface EngineHealthLimits {
  /** Duty cycle: warning quando > dutyWarningPct (padrão 85%). */
  dutyWarningPct: number;
  /** Duty cycle: danger quando > dutyDangerPct (padrão 95%). */
  dutyDangerPct: number;
  /** Histerese do duty cycle em pontos percentuais. */
  dutyHysteresisPct: number;
  /** Tempo sustentado acima do limiar de duty antes de alertar (ms). */
  dutySustainMs: number;
  /** Temperatura: warning quando >= tempWarningC. Sensor-dependente. */
  tempWarningC: number;
  /** Temperatura: danger quando >= tempDangerC. Sensor-dependente. */
  tempDangerC: number;
  /** Histerese de temperatura; off = limiar - histerese (95-8=87, 105-8=97). */
  tempHysteresisC: number;
  /** Tempo sustentado de temperatura (0 = imediato, como no alerta legado). */
  tempSustainMs: number;
  /** Bateria com motor desligado: warning abaixo deste valor (V). */
  batteryOffLowV: number;
  /** Bateria com motor rodando sem carregar: warning abaixo deste valor (V). */
  batteryRunningLowV: number;
  /** Sobretensão: warning acima deste valor (V). */
  batteryOverV: number;
  /** Histerese de tensão (V). */
  batteryHysteresisV: number;
  /** Tempo sustentado de tensão (ms), sempre exigido para evitar queda de partida. */
  batterySustainMs: number;
  /** Cooldown entre emissões do mesmo nível (ms); escalação fura o cooldown. */
  cooldownMs: number;
}

export const DEFAULT_ENGINE_HEALTH_LIMITS: EngineHealthLimits = {
  dutyWarningPct: 85,
  dutyDangerPct: 95,
  dutyHysteresisPct: 3,
  dutySustainMs: 1000,
  tempWarningC: 95,
  tempDangerC: 105,
  tempHysteresisC: 8,
  tempSustainMs: 0,
  batteryOffLowV: 12.0,
  batteryRunningLowV: 12.8,
  batteryOverV: 15.0,
  batteryHysteresisV: 0.3,
  batterySustainMs: 1500,
  cooldownMs: 60_000,
};

/** Constantes de calibração do avaliador, configuráveis no código. */
export const ENGINE_HEALTH_TUNING = {
  /** Motor 4T: uma injeção a cada 2 rotações. */
  injectionsPerRev: 0.5,
  /** Margem de danger para bateria baixa (V): off 11,5 / rodando 12,3. */
  batteryLowDangerMarginV: 0.5,
  /** Margem de danger para sobretensão (V): 15,5. */
  batteryOverDangerMarginV: 0.5,
  /** RPM a partir do qual se considera possível motor ligado. */
  engineRunningRpm: 800,
  /** Tempo de confirmação de rotação consistente antes de classificar "ligado". */
  engineRunningConfirmMs: 1500,
  /** Variação máxima permitida de RPM na janela de confirmação (fração de max). */
  engineRpmStableFraction: 0.25,
  /** Passo máximo de tensão entre amostras para considerar leitura estável (V). */
  batteryStableMaxStepV: 0.5,
  /** Faixa plausível de temperatura do sensor (°C); fora dela = sensor suspeito. */
  tempPlausibleMinC: -40,
  tempPlausibleMaxC: 250,
  /** Tensão acima desta faixa é impossível no sistema elétrico da moto (V). */
  voltagePlausibleMaxV: 20,
  /** TPS fora de [0, 100]% é leitura impossível. */
  tpsMinValidPct: 0,
  tpsMaxValidPct: 100,
  /** TPS travado: sem variação por este tempo com RPM variando (ms). */
  tpsStuckMs: 8000,
  tpsStuckRpmVariation: 600,
  /** Dois saltos opostos >= este valor em tpsJumpWindowMs = salto implausível. */
  tpsJumpPct: 70,
  tpsJumpWindowMs: 300,
  /** Intervalo máximo entre amostras antes de descartar sustentação parcial (ms). */
  maxSampleGapMs: 2000,
} as const;

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/** Valida limites carregados ou editados, preservando ordem entre limiares. */
export function sanitizeLimits(
  input: Partial<EngineHealthLimits> | null | undefined,
): EngineHealthLimits {
  const d = DEFAULT_ENGINE_HEALTH_LIMITS;
  const raw = input ?? {};
  const limits: EngineHealthLimits = {
    dutyWarningPct: clampNumber(raw.dutyWarningPct, d.dutyWarningPct, 10, 99),
    dutyDangerPct: clampNumber(raw.dutyDangerPct, d.dutyDangerPct, 11, 100),
    dutyHysteresisPct: clampNumber(raw.dutyHysteresisPct, d.dutyHysteresisPct, 0, 20),
    dutySustainMs: clampNumber(raw.dutySustainMs, d.dutySustainMs, 0, 10_000),
    tempWarningC: clampNumber(raw.tempWarningC, d.tempWarningC, 40, 200),
    tempDangerC: clampNumber(raw.tempDangerC, d.tempDangerC, 45, 250),
    tempHysteresisC: clampNumber(raw.tempHysteresisC, d.tempHysteresisC, 0, 30),
    tempSustainMs: clampNumber(raw.tempSustainMs, d.tempSustainMs, 0, 10_000),
    batteryOffLowV: clampNumber(raw.batteryOffLowV, d.batteryOffLowV, 9, 14),
    batteryRunningLowV: clampNumber(raw.batteryRunningLowV, d.batteryRunningLowV, 9.5, 15),
    batteryOverV: clampNumber(raw.batteryOverV, d.batteryOverV, 13, 20),
    batteryHysteresisV: clampNumber(raw.batteryHysteresisV, d.batteryHysteresisV, 0, 2),
    batterySustainMs: clampNumber(raw.batterySustainMs, d.batterySustainMs, 200, 10_000),
    cooldownMs: clampNumber(raw.cooldownMs, d.cooldownMs, 0, 600_000),
  };
  if (limits.dutyDangerPct <= limits.dutyWarningPct) {
    limits.dutyDangerPct = Math.min(100, limits.dutyWarningPct + 1);
  }
  if (limits.tempDangerC <= limits.tempWarningC) {
    limits.tempDangerC = Math.min(250, limits.tempWarningC + 1);
  }
  if (limits.batteryRunningLowV <= limits.batteryOffLowV) {
    limits.batteryRunningLowV = Math.min(15, limits.batteryOffLowV + 0.1);
  }
  if (limits.batteryOverV <= limits.batteryRunningLowV) {
    limits.batteryOverV = Math.min(20, limits.batteryRunningLowV + 0.1);
  }
  return limits;
}
