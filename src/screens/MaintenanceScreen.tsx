import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  Badge,
  Button,
  Card,
  Input,
  ModalSheet,
  Screen,
} from '../components';
import { MaintenanceForm } from '../features/maintenance/MaintenanceForm';
import {
  formatIsoDate,
  formatOdometer,
  maintenanceType,
  scheduleStatus,
  STATUS_META,
} from '../features/maintenance/maintenanceMeta';
import { ScheduleCard } from '../features/maintenance/ScheduleCard';
import { TipCard } from '../features/maintenance/TipCard';
import type {
  MaintenanceRecord,
  MaintenanceSchedule,
  NewMaintenanceInput,
} from '../features/maintenance/types';
import type { RootStackParamList } from '../navigation/types';
import { useGarageStore } from '../store/useGarageStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { useMaintenanceStore } from '../store/useMaintenanceStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

const STATUS_RANK = { overdue: 0, soon: 1, ok: 2 } as const;

export function MaintenanceScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const motorcycles = useGarageStore(state => state.motorcycles);

  const schedules = useMaintenanceStore(state => state.schedules);
  const records = useMaintenanceStore(state => state.records);
  const odometers = useMaintenanceStore(state => state.odometers);
  const setOdometer = useMaintenanceStore(state => state.setOdometer);
  const registerMaintenance = useMaintenanceStore(
    state => state.registerMaintenance,
  );
  const removeSchedule = useMaintenanceStore(state => state.removeSchedule);
  const removeRecord = useMaintenanceStore(state => state.removeRecord);

  const addHistoryEntry = useHistoryStore(state => state.addEntry);

  const [selectedMotoId, setSelectedMotoId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [odometerDraft, setOdometerDraft] = useState('');

  const selectedMoto =
    motorcycles.find(motorcycle => motorcycle.id === selectedMotoId) ??
    motorcycles.find(motorcycle => motorcycle.isPrimary) ??
    motorcycles[0] ??
    null;

  const currentOdometer = selectedMoto
    ? odometers[selectedMoto.id] ?? 0
    : 0;

  const motoSchedules = selectedMoto
    ? schedules.filter(schedule => schedule.motorcycleId === selectedMoto.id)
    : [];

  const sortedSchedules = [...motoSchedules].sort((a, b) => {
    const rankDiff =
      STATUS_RANK[scheduleStatus(a, currentOdometer)] -
      STATUS_RANK[scheduleStatus(b, currentOdometer)];
    return rankDiff !== 0 ? rankDiff : a.nextDate.localeCompare(b.nextDate);
  });

  const overdueCount = motoSchedules.filter(
    schedule => scheduleStatus(schedule, currentOdometer) === 'overdue',
  ).length;
  const soonCount = motoSchedules.filter(
    schedule => scheduleStatus(schedule, currentOdometer) === 'soon',
  ).length;

  const motoRecords = selectedMoto
    ? records
        .filter(record => record.motorcycleId === selectedMoto.id)
        .slice(0, 5)
    : [];

  const highlightTip = motoSchedules.some(
    schedule =>
      schedule.type === 'oil' &&
      scheduleStatus(schedule, currentOdometer) !== 'ok',
  )
    ? 'Sua moto está próxima da troca de óleo. Agende a troca para preservar o motor.'
    : motoSchedules.some(
          schedule =>
            schedule.type === 'brakes' &&
            scheduleStatus(schedule, currentOdometer) !== 'ok',
        )
      ? 'Freios são itens de segurança: revise-os mesmo que estejam funcionando bem.'
      : undefined;

  const saveOdometer = () => {
    if (!selectedMoto) {
      return;
    }
    const km = Number(odometerDraft.replace(/\D/g, ''));
    if (!odometerDraft.trim() || !Number.isFinite(km)) {
      Alert.alert(
        'Odômetro inválido',
        'Informe a quilometragem atual da moto em números.',
      );
      return;
    }
    setOdometer(selectedMoto.id, km);
    setOdometerDraft('');
    Alert.alert(
      'Odômetro atualizado',
      `${selectedMoto.nickname}: ${formatOdometer(km)} km.`,
    );
  };

  const remindAll = () => {
    if (!selectedMoto) {
      return;
    }
    const pending = sortedSchedules.filter(
      schedule => scheduleStatus(schedule, currentOdometer) !== 'ok',
    );
    if (pending.length === 0) {
      Alert.alert(
        'Lembrete de manutenção',
        `Tudo em dia com a ${selectedMoto.nickname}. Nenhuma manutenção próxima ou vencida.`,
      );
      return;
    }
    const lines = pending.map(schedule => {
      const meta = maintenanceType(schedule.type);
      const status = scheduleStatus(schedule, currentOdometer);
      return `• ${meta.label}: ${STATUS_META[
        status
      ].label.toLowerCase()} (próxima em ${formatIsoDate(
        schedule.nextDate,
      )} ou ${formatOdometer(schedule.nextOdometer)} km)`;
    });
    Alert.alert(
      `Lembrete: ${selectedMoto.nickname}`,
      `${lines.join('\n')}\n\nEste é um lembrete local simulado.`,
    );
  };

  const remindSchedule = (schedule: MaintenanceSchedule) => {
    const meta = maintenanceType(schedule.type);
    const status = scheduleStatus(schedule, currentOdometer);
    Alert.alert(
      `Lembrete: ${meta.label}`,
      `Status: ${STATUS_META[status].label}.\nPróxima em ${formatIsoDate(
        schedule.nextDate,
      )} ou aos ${formatOdometer(schedule.nextOdometer)} km.\n\nEste é um lembrete local simulado.`,
    );
  };

  const handleRegister = (input: NewMaintenanceInput) => {
    if (!selectedMoto) {
      return;
    }
    const schedule = registerMaintenance(input);
    setFormOpen(false);
    if (!schedule) {
      return;
    }
    const meta = maintenanceType(input.type);
    addHistoryEntry({
      type: 'maintenance',
      title: `Manutenção registrada: ${meta.label}`,
      description: `${selectedMoto.nickname} • ${formatOdometer(
        input.odometer,
      )} km`,
    });
    Alert.alert(
      'Manutenção registrada',
      `Próxima ${meta.shortLabel}: ${formatIsoDate(
        schedule.nextDate,
      )} ou ${formatOdometer(schedule.nextOdometer)} km.`,
    );
  };

  const confirmRemoveSchedule = (schedule: MaintenanceSchedule) => {
    const meta = maintenanceType(schedule.type);
    Alert.alert(
      'Remover da agenda',
      `Remover a manutenção de ${meta.label.toLowerCase()}? Os registros já feitos continuam no histórico da moto.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: () => removeSchedule(schedule.id),
        },
      ],
    );
  };

  const confirmRemoveRecord = (record: MaintenanceRecord) => {
    const meta = maintenanceType(record.type);
    Alert.alert(
      'Excluir registro',
      `Excluir o registro de ${meta.label.toLowerCase()} de ${formatIsoDate(
        record.date,
      )}? A agenda atual não muda.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => removeRecord(record.id),
        },
      ],
    );
  };

  return (
    <Screen scroll>
      <View style={screenStyles.rowBetween}>
        <View style={styles.headerText}>
          <Text style={screenStyles.title}>Manutenção</Text>
          <Text style={screenStyles.subtitle}>
            Agenda por moto, com data e odômetro.
          </Text>
        </View>
        {overdueCount > 0 ? (
          <Badge label={`${overdueCount} vencida(s)`} tone="danger" />
        ) : soonCount > 0 ? (
          <Badge label={`${soonCount} próxima(s)`} tone="warning" />
        ) : null}
      </View>

      {motorcycles.length === 0 ? (
        <Card>
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons
              name="motorbike"
              size={40}
              color={colors.muted}
            />
            <Text style={styles.emptyTitle}>Nenhuma moto na garagem</Text>
            <Text style={styles.emptyText}>
              Cadastre sua moto para acompanhar a agenda de manutenção dela.
            </Text>
            <Button
              label="Ir para a Garagem"
              variant="secondary"
              onPress={() =>
                navigation.navigate('Main', { screen: 'Garage' })
              }
            />
          </View>
        </Card>
      ) : selectedMoto ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.motoRow}>
            {motorcycles.map(motorcycle => {
              const active = motorcycle.id === selectedMoto.id;
              return (
                <Pressable
                  key={motorcycle.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setSelectedMotoId(motorcycle.id);
                    setOdometerDraft('');
                  }}
                  style={({ pressed }) => [
                    styles.motoChip,
                    active && styles.motoChipActive,
                    pressed && styles.pressed,
                  ]}>
                  <MaterialCommunityIcons
                    name="motorbike"
                    size={20}
                    color={active ? colors.primary : colors.muted}
                  />
                  <View style={styles.motoChipText}>
                    <View style={styles.motoChipTitleRow}>
                      <Text
                        style={[
                          styles.motoChipLabel,
                          active && styles.motoChipLabelActive,
                        ]}
                        numberOfLines={1}>
                        {motorcycle.nickname}
                      </Text>
                      {motorcycle.isPrimary ? (
                        <MaterialCommunityIcons
                          name="star"
                          size={13}
                          color={active ? colors.primary : colors.warning}
                        />
                      ) : null}
                    </View>
                    <Text style={styles.motoChipModel} numberOfLines={1}>
                      {motorcycle.model}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Card
            title="Odômetro atual"
            subtitle={`${selectedMoto.nickname} • ${
              currentOdometer > 0
                ? `${formatOdometer(currentOdometer)} km`
                : 'ainda não informado'
            }`}>
            <View style={styles.odometerRow}>
              <Input
                label="Nova quilometragem (km)"
                value={odometerDraft}
                onChangeText={setOdometerDraft}
                placeholder={
                  currentOdometer > 0
                    ? formatOdometer(currentOdometer)
                    : 'Ex.: 12500'
                }
                keyboardType="number-pad"
                maxLength={7}
                style={styles.odometerInput}
              />
              <Button
                label="Salvar"
                onPress={saveOdometer}
                disabled={!odometerDraft.trim()}
                style={styles.odometerButton}
              />
            </View>
            <Text style={screenStyles.note}>
              O odômetro é usado para calcular quando cada manutenção vence.
            </Text>
          </Card>

          <TipCard highlight={highlightTip} />

          <Button
            label="Registrar manutenção"
            onPress={() => setFormOpen(true)}
          />
          <Button
            label="Simular lembrete de manutenção"
            variant="secondary"
            onPress={remindAll}
          />

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Agenda</Text>
              <Badge
                label={`${motoSchedules.length} item(ns)`}
                tone="neutral"
              />
            </View>

            {sortedSchedules.length === 0 ? (
              <Card>
                <View style={styles.emptyBox}>
                  <MaterialCommunityIcons
                    name="calendar-clock"
                    size={38}
                    color={colors.muted}
                  />
                  <Text style={styles.emptyTitle}>
                    Nenhuma manutenção agendada
                  </Text>
                  <Text style={styles.emptyText}>
                    Registre a primeira manutenção para criar a agenda
                    automática desta moto.
                  </Text>
                  <Button
                    label="Registrar manutenção"
                    variant="secondary"
                    onPress={() => setFormOpen(true)}
                  />
                </View>
              </Card>
            ) : (
              sortedSchedules.map(schedule => (
                <ScheduleCard
                  key={schedule.id}
                  schedule={schedule}
                  currentOdometer={currentOdometer}
                  onRemind={() => remindSchedule(schedule)}
                  onRemove={() => confirmRemoveSchedule(schedule)}
                />
              ))
            )}
          </View>

          {motoRecords.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Últimos registros</Text>
              <Card>
                {motoRecords.map((record, index) => {
                  const meta = maintenanceType(record.type);
                  return (
                    <View
                      key={record.id}
                      style={[
                        styles.recordRow,
                        index < motoRecords.length - 1 &&
                          styles.recordDivider,
                      ]}>
                      <View style={styles.recordIcon}>
                        <MaterialCommunityIcons
                          name={meta.icon}
                          size={18}
                          color={colors.primary}
                        />
                      </View>
                      <View style={styles.recordInfo}>
                        <Text style={styles.recordTitle}>{meta.label}</Text>
                        <Text style={styles.recordMeta}>
                          {formatIsoDate(record.date)} •{' '}
                          {formatOdometer(record.odometer)} km
                        </Text>
                        {record.note ? (
                          <Text style={styles.recordNote} numberOfLines={2}>
                            {record.note}
                          </Text>
                        ) : null}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Excluir registro de ${meta.label}`}
                        hitSlop={8}
                        onPress={() => confirmRemoveRecord(record)}>
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={18}
                          color={colors.muted}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </Card>
            </View>
          ) : null}

          <Text style={screenStyles.note}>
            Agenda e registros ficam salvos neste dispositivo. A manutenção é
            calculada por data e quilometragem.
          </Text>
        </>
      ) : null}

      <ModalSheet
        visible={formOpen && selectedMoto !== null}
        onClose={() => setFormOpen(false)}
        title="Registrar manutenção">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.formScroll}
          contentContainerStyle={styles.formContent}>
          {formOpen && selectedMoto ? (
            <MaintenanceForm
              key={selectedMoto.id}
              motorcycleId={selectedMoto.id}
              motorcycleName={selectedMoto.nickname}
              currentOdometer={currentOdometer}
              onSubmit={handleRegister}
              onCancel={() => setFormOpen(false)}
            />
          ) : null}
        </ScrollView>
      </ModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  motoRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  motoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxWidth: 220,
  },
  motoChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  motoChipText: {
    gap: 1,
    flexShrink: 1,
  },
  motoChipTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  motoChipLabel: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
  },
  motoChipLabelActive: {
    color: colors.primary,
  },
  motoChipModel: {
    ...typography.caption,
    fontSize: 11,
  },
  odometerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  odometerInput: {
    flex: 1,
  },
  odometerButton: {
    minWidth: 96,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.subtitle,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyTitle: {
    ...typography.subtitle,
    textAlign: 'center',
  },
  emptyText: {
    ...typography.caption,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  recordDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.md,
  },
  recordIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordInfo: {
    flex: 1,
    gap: 1,
  },
  recordTitle: {
    ...typography.body,
    fontWeight: '600',
  },
  recordMeta: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
  recordNote: {
    ...typography.caption,
    fontStyle: 'italic',
  },
  formScroll: {
    flexShrink: 1,
  },
  formContent: {
    paddingBottom: spacing.sm,
  },
  pressed: {
    opacity: 0.75,
  },
});
