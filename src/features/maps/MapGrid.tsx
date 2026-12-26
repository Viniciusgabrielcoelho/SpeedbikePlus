import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MapMode } from '../../store/useMapsStore';
import { colors, radius, spacing, typography } from '../../theme';
import {
  formatMapValue,
  heatColor,
  heatLegend,
  matrixRange,
  readableTextColor,
} from './mapMath';

export interface GridCell {
  rpmIndex: number;
  loadIndex: number;
}

interface MapGridProps {
  rpmBands: number[];
  loadBands: number[];
  values: number[][];
  mode: MapMode;
  editable: boolean;
  activeRpmIndex: number;
  selectedCell: GridCell | null;
  onSelectRpm: (index: number) => void;
  onSelectCell: (cell: GridCell) => void;
  /** Unidade exibida na legenda quando difere do padrão do modo. */
  unit?: string;
}

const COLUMN_WIDTH = 56;
const CELL_HEIGHT = 40;
const GAP = 4;

export function MapGrid({
  rpmBands,
  loadBands,
  values,
  mode,
  editable,
  activeRpmIndex,
  selectedCell,
  onSelectRpm,
  onSelectCell,
  unit,
}: MapGridProps) {
  const range = matrixRange(values);
  const legend = heatLegend(range.min, range.max, 9);
  const activeRpm = rpmBands[activeRpmIndex];
  const formatWithUnit = (value: number) =>
    unit ? `${formatMapValue(value, mode)} ${unit}` : formatMapValue(value, mode, true);

  return (
    <View style={styles.wrapper}>
      <View style={styles.hintRow}>
        <MaterialCommunityIcons
          name="gesture-swipe-horizontal"
          size={14}
          color={colors.muted}
        />
        <Text style={styles.hint}>
          Arraste para ver todas as faixas de RPM →
        </Text>
      </View>

      <View style={styles.panel}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}>
          <View>
            <View style={styles.row}>
              <View style={[styles.headerCell, styles.cornerCell]}>
                <Text style={styles.cornerTitle}>RPM →</Text>
                <Text style={styles.cornerSub}>TPS ↓</Text>
              </View>
              {rpmBands.map((rpm, rpmIndex) => {
                const active = rpmIndex === activeRpmIndex;
                return (
                  <Pressable
                    key={rpm}
                    accessibilityRole="button"
                    accessibilityLabel={`Selecionar faixa de ${rpm} RPM`}
                    accessibilityState={{ selected: active }}
                    onPress={() => onSelectRpm(rpmIndex)}
                    style={[styles.headerCell, active && styles.headerCellActive]}>
                    <Text
                      style={[
                        styles.headerText,
                        active && styles.headerTextActive,
                      ]}>
                      {rpm}
                    </Text>
                    <View
                      style={[
                        styles.headerTick,
                        active && styles.headerTickActive,
                      ]}
                    />
                  </Pressable>
                );
              })}
            </View>

            {loadBands.map((load, loadIndex) => (
              <View key={load} style={styles.row}>
                <View style={styles.rowLabel}>
                  <Text style={styles.rowLabelText}>{load}%</Text>
                </View>
                {rpmBands.map((rpm, rpmIndex) => {
                  const value = values[rpmIndex]?.[loadIndex] ?? 0;
                  const background = heatColor(value, range.min, range.max);
                  const selected =
                    selectedCell?.rpmIndex === rpmIndex &&
                    selectedCell?.loadIndex === loadIndex;
                  const inActiveColumn = rpmIndex === activeRpmIndex;
                  return (
                    <Pressable
                      key={`${rpm}-${load}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${rpm} RPM, ${load}% TPS: ${formatMapValue(
                        value,
                        mode,
                        true,
                      )}`}
                      accessibilityState={{ selected }}
                      onPress={() => onSelectCell({ rpmIndex, loadIndex })}
                      style={({ pressed }) => [
                        styles.cell,
                        { backgroundColor: background },
                        inActiveColumn && styles.cellActiveColumn,
                        selected && styles.cellSelected,
                        pressed && styles.cellPressed,
                      ]}>
                      <Text
                        style={[
                          styles.cellText,
                          { color: readableTextColor(background) },
                        ]}>
                        {formatMapValue(value, mode)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendHeader}>
          <MaterialCommunityIcons
            name="palette-outline"
            size={14}
            color={colors.muted}
          />
          <Text style={styles.legendTitle}>Escala de calor</Text>
          <Text style={styles.legendRange}>
            {formatWithUnit(range.min)} – {formatWithUnit(range.max)}
          </Text>
        </View>
        <View style={styles.legendBar}>
          {legend.map((color, index) => (
            <View
              key={`${color}-${index}`}
              style={[styles.legendSwatch, { backgroundColor: color }]}
            />
          ))}
        </View>
        <View style={styles.legendLabels}>
          <Text style={styles.legendLabel}>{formatWithUnit(range.min)}</Text>
          <Text style={styles.legendLabel}>
            {formatWithUnit((range.min + range.max) / 2)}
          </Text>
          <Text style={styles.legendLabel}>{formatWithUnit(range.max)}</Text>
        </View>
      </View>

      <View style={styles.footerRow}>
        <View style={styles.footerChip}>
          <MaterialCommunityIcons
            name="crosshairs-gps"
            size={12}
            color={colors.primary}
          />
          <Text style={styles.footerText}>
            Faixa RPM ativa: {activeRpm !== undefined ? `${activeRpm} RPM` : '—'}
          </Text>
        </View>
        <View style={styles.footerChip}>
          <MaterialCommunityIcons
            name={editable ? 'pencil-outline' : 'eye-outline'}
            size={12}
            color={colors.muted}
          />
          <Text style={styles.footerText}>
            {editable ? 'Toque na célula para editar' : 'Somente leitura'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  hint: {
    ...typography.caption,
    fontSize: 11,
  },
  panel: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    padding: 6,
  },
  scrollContent: {
    paddingRight: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
    marginBottom: GAP,
  },
  headerCell: {
    width: COLUMN_WIDTH,
    height: 38,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  headerCellActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  headerText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.3,
  },
  headerTextActive: {
    color: colors.primary,
  },
  headerTick: {
    width: 12,
    height: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.borderStrong,
  },
  headerTickActive: {
    backgroundColor: colors.primary,
  },
  cornerCell: {
    backgroundColor: colors.surface,
    gap: 1,
  },
  cornerTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.6,
  },
  cornerSub: {
    fontSize: 8,
    fontWeight: '600',
    color: colors.muted,
    letterSpacing: 0.4,
  },
  rowLabel: {
    width: COLUMN_WIDTH,
    height: CELL_HEIGHT,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabelText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  cell: {
    width: COLUMN_WIDTH,
    height: CELL_HEIGHT,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cellActiveColumn: {
    borderColor: 'rgba(225, 29, 72, 0.4)',
  },
  cellSelected: {
    borderWidth: 2,
    borderColor: colors.text,
    zIndex: 2,
  },
  cellPressed: {
    opacity: 0.75,
  },
  cellText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  legend: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  legendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendTitle: {
    ...typography.caption,
    flex: 1,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  legendRange: {
    ...typography.caption,
    color: colors.text,
    fontVariant: ['tabular-nums'],
    fontSize: 10,
  },
  legendBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: radius.pill,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  legendSwatch: {
    flex: 1,
  },
  legendLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendLabel: {
    ...typography.caption,
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  footerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  footerText: {
    ...typography.caption,
    fontSize: 9,
    letterSpacing: 0.2,
  },
});
