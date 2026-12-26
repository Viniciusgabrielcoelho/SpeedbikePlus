/**
 * Modelos Honda mais comuns no Brasil, agrupados por família.
 * Usado pelo seletor de modelo da garagem.
 */
export interface HondaModelFamily {
  family: string;
  models: string[];
}

export const HONDA_MODEL_FAMILIES: HondaModelFamily[] = [
  {
    family: 'Linha CG / Fan / Titan',
    models: [
      'FAN 125',
      'FAN 150',
      'TITAN 150',
      'CG 160 TITAN',
      'CG 160 CARGO',
      'CG 160 FAN',
      'CG 160 START',
      'START 150',
    ],
  },
  {
    family: 'Linha Biz / Pop',
    models: ['BIZ 125', 'BIZ 110', 'POP 100i', 'POP 110'],
  },
  {
    family: 'Linha Bros / XRE',
    models: ['NXR 160 BROS', 'BROS 150', 'XRE 190', 'XRE 300'],
  },
  {
    family: 'Linha CB',
    models: ['CB250', 'CB300', 'CB300F'],
  },
  {
    family: 'Trail / Adventure',
    models: ['TORNADO 300', 'FALCON', 'SAHARA 300 ADV', 'CRF 250F'],
  },
  {
    family: 'Scooter / Cub',
    models: ['ELITE 125', 'ADV 150', 'PCX 160'],
  },
];

export const OTHER_MODEL = 'Outra';

export const HONDA_MODELS: string[] = HONDA_MODEL_FAMILIES.flatMap(
  family => family.models,
);

export function isKnownHondaModel(model: string): boolean {
  return HONDA_MODELS.includes(model);
}
