import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Card, Screen } from '../components';
import { HistoryEntryRow } from '../features/history/HistoryEntryRow';
import { HistoryFilters } from '../features/history/HistoryFilters';
import {
  entryCountByType,
  groupEntriesByDay,
  type HistoryFilter,
} from '../features/history/historyMeta';
import { useHistoryStore } from '../store/useHistoryStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

export function HistoryScreen() {
  const entries = useHistoryStore(state => state.entries);
  const hidden = useHistoryStore(state => state.hidden);
  const setHidden = useHistoryStore(state => state.setHidden);
  const clearHistory = useHistoryStore(state => state.clearHistory);

  const [filter, setFilter] = useState<HistoryFilter>('all');

  const counts = entryCountByType(entries);
  const filteredEntries =
    filter === 'all'
      ? entries
      : entries.filter(entry => entry.type === filter);
  const groups = groupEntriesByDay(filteredEntries);

  const confirmClear = () => {
    Alert.alert(
      'Limpar histórico',
      'Todos os registros serão removidos deste dispositivo. Essa ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpar',
          style: 'destructive',
          onPress: () => {
            clearHistory();
            setFilter('all');
          },
        },
      ],
    );
  };

  return (
    <Screen scroll>
      <View style={screenStyles.rowBetween}>
        <View style={styles.headerText}>
          <Text style={screenStyles.title}>Histórico</Text>
          <Text style={screenStyles.subtitle}>
            {entries.length} registro(s) neste dispositivo.
          </Text>
        </View>
        <Button
          label="Limpar"
          variant="ghost"
          disabled={entries.length === 0}
          onPress={confirmClear}
        />
      </View>

      <Card>
        <View style={styles.toggleRow}>
          <View
            style={[styles.iconWrap, hidden && styles.iconWrapActive]}>
            <MaterialCommunityIcons
              name={hidden ? 'eye-off-outline' : 'eye-outline'}
              size={24}
              color={hidden ? colors.primary : colors.muted}
            />
          </View>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Ocultar histórico</Text>
            <Text style={styles.toggleDescription}>
              Esconde os registros desta tela. Os dados continuam salvos.
            </Text>
          </View>
          <Switch
            value={hidden}
            onValueChange={setHidden}
            trackColor={{ false: colors.border, true: colors.primaryMuted }}
            thumbColor={hidden ? colors.primary : colors.muted}
          />
        </View>
      </Card>

      {hidden ? (
        <Card>
          <View style={styles.hiddenBox}>
            <MaterialCommunityIcons
              name="eye-off-outline"
              size={38}
              color={colors.muted}
            />
            <Text style={styles.hiddenTitle}>Histórico oculto</Text>
            <Text style={styles.hiddenText}>
              Reative para voltar a ver conexões, comandos, mapas, segurança e
              manutenções.
            </Text>
            <Button
              label="Mostrar histórico"
              variant="secondary"
              onPress={() => setHidden(false)}
            />
          </View>
        </Card>
      ) : (
        <>
          {entries.length > 0 ? (
            <HistoryFilters
              active={filter}
              counts={counts}
              onChange={setFilter}
            />
          ) : null}

          {entries.length === 0 ? (
            <Card>
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="history"
                  size={38}
                  color={colors.muted}
                />
                <Text style={styles.emptyTitle}>Nada por aqui</Text>
                <Text style={styles.emptyText}>
                  Conexões, comandos, trocas de mapa, bloqueios e manutenções
                  aparecem aqui.
                </Text>
              </View>
            </Card>
          ) : filteredEntries.length === 0 ? (
            <Card>
              <Text style={screenStyles.muted}>
                Nenhum registro deste tipo por enquanto.
              </Text>
              <Button
                label="Ver todos os registros"
                variant="secondary"
                onPress={() => setFilter('all')}
              />
            </Card>
          ) : (
            groups.map(group => (
              <View key={group.key} style={styles.group}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupLabel}>{group.label}</Text>
                  <Text style={styles.groupCount}>
                    {group.entries.length}
                  </Text>
                </View>
                <Card>
                  {group.entries.map((entry, index) => (
                    <HistoryEntryRow
                      key={entry.id}
                      entry={entry}
                      divider={index < group.entries.length - 1}
                    />
                  ))}
                </Card>
              </View>
            ))
          )}

          <Text style={screenStyles.note}>
            O histórico é local, salvo neste dispositivo e limitado aos 200
            registros mais recentes.
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.primaryMuted,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    ...typography.body,
    fontWeight: '600',
  },
  toggleDescription: {
    ...typography.caption,
    lineHeight: 17,
  },
  hiddenBox: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  hiddenTitle: {
    ...typography.subtitle,
  },
  hiddenText: {
    ...typography.caption,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyTitle: {
    ...typography.subtitle,
  },
  emptyText: {
    ...typography.caption,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  group: {
    gap: spacing.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  groupLabel: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  groupCount: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
});
