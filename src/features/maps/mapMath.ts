import type { MapMode } from '../../store/useMapsStore';
import { colors } from '../../theme';
import type { TwoStepSettings } from '../../types';

export type QuickFunctionType = 'rpmLimit' | 'twoStep' | 'lambdaOff';

export interface QuickFunctionOptions {
  rpmMax: number;
  twoStep: TwoStepSettings;
  /** Faixa de RPM selecionada na grade (índice da linha da matriz). */
  rpmBandIndex: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Formata valores do acerto com vírgula decimal (pt-BR). */
export function formatMapValue(
  value: number,
  mode: MapMode,
  withUnit = false,
): string {
  const text = value.toFixed(1).replace('.', ',');
  if (!withUnit) {
    return text;
  }
  return mode === 'injection' ? `${text} %` : `${text}°`;
}

export function matrixRange(matrix: number[][]): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  matrix.forEach(row =>
    row.forEach(value => {
      if (value < min) {
        min = value;
      }
      if (value > max) {
        max = value;
      }
    }),
  );
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: 0, max: 1 };
  }
  if (max === min) {
    return { min, max: min + 1 };
  }
  return { min, max };
}

/**
 * Aplica uma função rápida na matriz do mapa.
 *
 * - rpmLimit: zera tudo acima do RPM máximo configurado (corte).
 * - twoStep: corte de largada (injeção) / retardo (ignição) a partir do RPM
 *   do two-step configurado em Ajustes.
 * - lambdaOff: enriquece (injeção) ou adianta (ignição) a faixa de RPM
 *   selecionada, simulando a sonda desligada naquela faixa.
 */
export function applyQuickFunction(
  matrix: number[][],
  rpmBands: number[],
  type: QuickFunctionType,
  mode: MapMode,
  options: QuickFunctionOptions,
): number[][] {
  return matrix.map((row, rpmIndex) => {
    const rpm = rpmBands[rpmIndex] ?? 0;

    switch (type) {
      case 'rpmLimit':
        return rpm >= options.rpmMax ? row.map(() => 0) : [...row];
      case 'twoStep':
        if (!options.twoStep.enabled) {
          return [...row];
        }
        return rpm >= options.twoStep.rpm
          ? row.map(cell =>
              mode === 'injection'
                ? 0
                : Math.max(-10, Number((cell - 15).toFixed(1))),
            )
          : [...row];
      case 'lambdaOff':
        if (rpmIndex !== options.rpmBandIndex) {
          return [...row];
        }
        return row.map(cell =>
          mode === 'injection'
            ? Math.min(40, Number((cell + 8).toFixed(1)))
            : Math.min(45, Number((cell + 3).toFixed(1))),
        );
      default:
        return [...row];
    }
  });
}

function parseHex(hex: string): number[] {
  const clean = hex.replace('#', '');
  return [0, 2, 4].map(index => parseInt(clean.slice(index, index + 2), 16));
}

export function mixHex(from: string, to: string, t: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const channels = a.map((value, index) =>
    Math.round(value + (b[index] - value) * t),
  );
  return `#${channels
    .map(channel => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * Gradiente frio → quente usado na grade (valores maiores mais quentes).
 * Rampa em quatro estágios: fundo escuro → verde → âmbar → vermelho.
 */
export function heatColor(value: number, min: number, max: number): string {
  const t = max === min ? 0.5 : clamp((value - min) / (max - min), 0, 1);
  const cold = mixHex(colors.surfaceAlt, colors.surfaceRaised, 0.55);
  const low = mixHex(colors.surfaceAlt, colors.primary, 0.38);
  if (t < 0.32) {
    return mixHex(cold, low, t / 0.32);
  }
  if (t < 0.64) {
    return mixHex(low, colors.primary, (t - 0.32) / 0.32);
  }
  if (t < 0.86) {
    return mixHex(colors.primary, colors.warning, (t - 0.64) / 0.22);
  }
  return mixHex(colors.warning, colors.danger, (t - 0.86) / 0.14);
}

export function heatLegend(min: number, max: number, steps = 5): string[] {
  return Array.from({ length: steps }, (_, index) => {
    const t = steps === 1 ? 0 : index / (steps - 1);
    return heatColor(min + (max - min) * t, min, max);
  });
}

/** Cor de texto legível sobre a cor de fundo da célula. */
export function readableTextColor(background: string): string {
  const [r, g, b] = parseHex(background);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? colors.onPrimary : colors.text;
}
