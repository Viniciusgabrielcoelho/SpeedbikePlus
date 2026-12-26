/** Tipos de manutenção acompanhados pela agenda da moto. */
export type MaintenanceTypeId =
  | 'oil'
  | 'sparkPlug'
  | 'brakes'
  | 'chain'
  | 'filters'
  | 'valves'
  | 'lubrication';

export type MaintenanceStatus = 'ok' | 'soon' | 'overdue';

/** Agenda ativa de um tipo de manutenção para uma moto. */
export interface MaintenanceSchedule {
  id: string;
  motorcycleId: string;
  type: MaintenanceTypeId;
  /** Última manutenção feita (data ISO YYYY-MM-DD). */
  lastDate: string;
  lastOdometer: number;
  /** Próxima manutenção prevista. */
  nextDate: string;
  nextOdometer: number;
  note?: string;
  updatedAt: string;
}

/** Registro histórico de uma manutenção feita. */
export interface MaintenanceRecord {
  id: string;
  motorcycleId: string;
  type: MaintenanceTypeId;
  date: string;
  odometer: number;
  note?: string;
  createdAt: string;
}

export interface NewMaintenanceInput {
  motorcycleId: string;
  type: MaintenanceTypeId;
  /** Data ISO YYYY-MM-DD. */
  date: string;
  odometer: number;
  note?: string;
}
