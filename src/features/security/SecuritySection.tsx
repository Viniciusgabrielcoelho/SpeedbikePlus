import React from 'react';
import { useSecurityStore } from '../../store/useSecurityStore';
import { PinSetupCard } from './PinSetupCard';
import { VehicleLockCard } from './VehicleLockCard';

/**
 * Seção de segurança da tela de Configurações.
 * Sem senha: criação do PIN. Com senha: bloqueio/desbloqueio do veículo.
 */
export function SecuritySection() {
  const pinHash = useSecurityStore(state => state.pinHash);
  return pinHash ? <VehicleLockCard /> : <PinSetupCard />;
}
