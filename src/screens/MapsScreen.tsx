import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Badge, Button, Card, Screen } from '../components';
import { MapActionButton } from '../features/maps/MapActionButton';
import { MapGrid, type GridCell } from '../features/maps/MapGrid';
import { MapPickerSheet } from '../features/maps/MapPickerSheet';
import { PrivateMapsSheet } from '../features/maps/PrivateMapsSheet';
import { QuickFunctionSheet } from '../features/maps/QuickFunctionSheet';
import {
  applyQuickFunction,
  formatMapValue,
  type QuickFunctionType,
} from '../features/maps/mapMath';
import { bleService } from '../services/ble';
import { useDeviceStore } from '../store/useDeviceStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { useMapsStore, type MapMode } from '../store/useMapsStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { colors, radius, spacing, typography } from '../theme';
import type { InjectionMap } from '../types';
import { PinEntryModal } from './PasswordModal';
import { ValueSliderModal } from './SliderModal';
import { screenStyles } from './styles';

interface SendState {
  status: 'idle' | 'sending' | 'success' | 'error';
  progress: number;
  message?: string;
}

const FUNCTION_LABEL: Record<QuickFunctionType, string> = {
  rpmLimit: 'RPM máximo',
  twoStep: 'Two Step',
  lambdaOff: 'Sonda desligada na faixa',
};

export function MapsScreen() {
  const originalMap = useMapsStore(state => state.originalMap);
  const map1 = useMapsStore(state => state.map1);
  const map2 = useMapsStore(state => state.map2);
  const privateMaps = useMapsStore(state => state.privateMaps);
  const activeMapId = useMapsStore(state => state.activeMapId);
  const ignitionValues = useMapsStore(state => state.ignitionValues);
  const setActiveMap = useMapsStore(state => state.setActiveMap);
  const lockMap = useMapsStore(state => state.lockMap);
  const unlockMap = useMapsStore(state => state.unlockMap);
  const deleteMap = useMapsStore(state => state.deleteMap);
  const addPrivateMap = useMapsStore(state => state.addPrivateMap);
  const renameMap = useMapsStore(state => state.renameMap);
  const duplicateMap = useMapsStore(state => state.duplicateMap);
  const updateCell = useMapsStore(state => state.updateCell);
  const updateIgnitionCell = useMapsStore(state => state.updateIgnitionCell);
  const replaceMatrix = useMapsStore(state => state.replaceMatrix);
  const clearMap = useMapsStore(state => state.clearMap);

  const settings = useSettingsStore(state => state.settings);
  const device = useDeviceStore(state => state.device);
  const telemetry = useDeviceStore(state => state.telemetry);
  const addEntry = useHistoryStore(state => state.addEntry);

  const maps = useMemo(
    () =>
      [originalMap, map1, map2, ...privateMaps].filter(
        (map): map is InjectionMap => map !== null,
      ),
    [originalMap, map1, map2, privateMaps],
  );

  const [selectedMapId, setSelectedMapId] = useState<string | null>(
    activeMapId ?? map1?.id ?? null,
  );
  const [mode, setMode] = useState<MapMode>('injection');
  const [activeRpmIndex, setActiveRpmIndex] = useState(4);
  const [selectedCell, setSelectedCell] = useState<GridCell | null>(null);
  const [sliderCell, setSliderCell] = useState<GridCell | null>(null);
  const [pinVisible, setPinVisible] = useState(false);
  const [quickVisible, setQuickVisible] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [privateSheetVisible, setPrivateSheetVisible] = useState(false);
  const [sendState, setSendState] = useState<SendState>({
    status: 'idle',
    progress: 0,
  });

  const selectedMap = useMemo(
    () => maps.find(map => map.id === selectedMapId) ?? null,
    [maps, selectedMapId],
  );

  const isOriginal = selectedMap?.id === originalMap?.id;
  const isLocked = Boolean(selectedMap?.locked) && !isOriginal;
  const canView = Boolean(selectedMap) && (isOriginal || !selectedMap?.locked);
  const canEdit = canView && !isOriginal;

  const matrix = useMemo(() => {
    if (!selectedMap) {
      return [];
    }
    if (mode === 'injection') {
      return selectedMap.values;
    }
    const ignition = ignitionValues[selectedMap.id];
    if (ignition) {
      return ignition;
    }
    return selectedMap.rpmBands.map(() => selectedMap.loadBands.map(() => 0));
  }, [selectedMap, mode, ignitionValues]);

  const selectedValue =
    selectedMap && selectedCell
      ? matrix[selectedCell.rpmIndex]?.[selectedCell.loadIndex] ?? 0
      : null;

  const sliderValue =
    selectedMap && sliderCell
      ? matrix[sliderCell.rpmIndex]?.[sliderCell.loadIndex] ?? 0
      : 0;

  const sliderLabel =
    selectedMap && sliderCell
      ? `${selectedMap.rpmBands[sliderCell.rpmIndex]} RPM · ${
          selectedMap.loadBands[sliderCell.loadIndex]
        }% TPS`
      : 'Valor da célula';

  const isConnected = Boolean(device) && bleService.isConnected();

  // Mantém a seleção válida quando um mapa é apagado ou restaurado.
  useEffect(() => {
    if (selectedMapId && maps.some(map => map.id === selectedMapId)) {
      return;
    }
    const fallback = maps.find(map => map.id === activeMapId) ?? maps[0];
    setSelectedMapId(fallback ? fallback.id : null);
  }, [maps, selectedMapId, activeMapId]);

  // Limita a faixa ativa ao número de faixas do mapa atual.
  useEffect(() => {
    const length = selectedMap?.rpmBands.length ?? 1;
    setActiveRpmIndex(index => Math.min(index, Math.max(0, length - 1)));
  }, [selectedMap?.id, selectedMap?.rpmBands.length]);

  // Célula e slider pertencem ao mapa/modo que estava aberto.
  useEffect(() => {
    setSelectedCell(null);
    setSliderCell(null);
  }, [selectedMapId, mode]);

  const selectMap = (id: string) => {
    setSelectedMapId(id);
    const map = maps.find(item => item.id === id);
    if (map && !map.locked) {
      setActiveMap(id);
      // Troca o mapa ativo no módulo real (0=original, 1=mapa 1, 2=mapa 2).
      const moduleIndex =
        id === originalMap?.id ? 0 : id === map1?.id ? 1 : id === map2?.id ? 2 : null;
      if (moduleIndex !== null && isConnected) {
        void bleService.switchMap(moduleIndex).catch(() => undefined);
      }
    }
  };

  const confirmLockMap = () => {
    if (!selectedMap) {
      return;
    }
    const map = selectedMap;
    Alert.alert('Bloquear mapa', 'Ao bloquear, o mapa deixará de ficar visível.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Bloquear',
        style: 'destructive',
        onPress: () => {
          lockMap(map.id);
          addEntry({
            type: 'security',
            title: 'Mapa bloqueado',
            description: map.name,
          });
        },
      },
    ]);
  };

  const handleUnlocked = () => {
    if (selectedMap) {
      unlockMap(selectedMap.id);
      setActiveMap(selectedMap.id);
      addEntry({
        type: 'security',
        title: 'Mapa desbloqueado',
        description: selectedMap.name,
      });
    }
    setPinVisible(false);
  };

  const handleCellPress = (cell: GridCell) => {
    setSelectedCell(cell);
    setActiveRpmIndex(cell.rpmIndex);
    if (canEdit) {
      setSliderCell(cell);
    }
  };

  const handleSliderConfirm = (value: number) => {
    if (selectedMap && sliderCell) {
      if (mode === 'injection') {
        updateCell(
          selectedMap.id,
          sliderCell.rpmIndex,
          sliderCell.loadIndex,
          value,
        );
      } else {
        updateIgnitionCell(
          selectedMap.id,
          sliderCell.rpmIndex,
          sliderCell.loadIndex,
          value,
        );
      }
    }
    setSliderCell(null);
  };

  const handleApplyFunction = (type: QuickFunctionType) => {
    if (!selectedMap || !canEdit) {
      return;
    }
    const next = applyQuickFunction(matrix, selectedMap.rpmBands, type, mode, {
      rpmMax: settings.rpmMax,
      twoStep: settings.twoStep,
      rpmBandIndex: activeRpmIndex,
    });
    replaceMatrix(selectedMap.id, mode, next);
    addEntry({
      type: 'map',
      title: 'Função aplicada ao mapa',
      description: `${FUNCTION_LABEL[type]} · ${selectedMap.name}`,
    });
  };

  const confirmClearMap = () => {
    if (!selectedMap) {
      return;
    }
    const map = selectedMap;
    Alert.alert(
      'Apagar mapa',
      'Isso vai apagar todos os valores salvos e o mapa voltará zerado. Essa ação não pede senha e não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () => {
            clearMap(map.id);
            addEntry({
              type: 'map',
              title: 'Mapa apagado',
              description: `${map.name} voltou a zero.`,
            });
          },
        },
      ],
    );
  };

  const sendTune = async (map: InjectionMap) => {
    if (!isConnected) {
      setSendState({
        status: 'error',
        progress: 0,
        message: 'Conecte o módulo Speedbike para enviar o acerto.',
      });
      return;
    }
    const moduleIndex =
      map.id === originalMap?.id
        ? 0
        : map.id === map1?.id
          ? 1
          : map.id === map2?.id
            ? 2
            : null;
    if (moduleIndex === null) {
      setSendState({
        status: 'error',
        progress: 0,
        message:
          'Mapas privados não têm destino no módulo. Selecione Original, Mapa 1 ou Mapa 2.',
      });
      return;
    }
    if (mode !== 'injection') {
      setSendState({
        status: 'error',
        progress: 0,
        message: 'Envio real habilitado apenas para o mapa de injeção por enquanto.',
      });
      return;
    }

    const flat = map.values.flat().map(value => Math.round(value));
    const baseline = originalMap
      ? originalMap.values.flat().map(value => Math.round(value))
      : flat;

    // Lê segmentos de 30 células e corta no total da grade do app: o último
    // segmento pode trazer células extras de outro bloco do módulo.
    const readAllSegments = async (): Promise<number[]> => {
      const cells: number[] = [];
      for (let segment = 1; segment <= 8 && cells.length < flat.length; segment += 1) {
        const read = await bleService.readMap('injection', segment);
        if (!read) {
          break;
        }
        cells.push(...read.dataRpm);
      }
      return cells.slice(0, flat.length);
    };

    try {
      setSendState({
        status: 'sending',
        progress: 0.15,
        message: 'Lendo mapa atual do módulo...',
      });
      const current = await readAllSegments();
      if (current.length !== flat.length) {
        throw new Error(
          `Tamanho incompatível: app ${flat.length} células, módulo ${current.length}. Nada foi gravado.`,
        );
      }

      // O app edita percentuais sobre o mapa Original; o módulo guarda bytes
      // brutos. Aplica só o delta sobre o que já está gravado no módulo.
      const target = current.map((value, index) =>
        Math.max(0, Math.min(155, value + (flat[index] - baseline[index]))),
      );

      setSendState({
        status: 'sending',
        progress: 0.55,
        message: 'Gravando acerto no módulo...',
      });
      const ok = await bleService.writeMap('injection', moduleIndex, target);
      if (!ok) {
        throw new Error('O módulo recusou a gravação do mapa.');
      }

      setSendState({
        status: 'sending',
        progress: 0.85,
        message: 'Relendo para conferir...',
      });
      const verify = await readAllSegments();
      const targetActive = telemetry.mapIndex === moduleIndex;
      const matches =
        targetActive &&
        verify.length === target.length &&
        verify.every((value, index) => value === target[index]);
      setSendState({
        status: 'success',
        progress: 1,
        message: matches
          ? 'Acerto gravado e confirmado no módulo.'
          : targetActive
            ? 'Acerto gravado, mas a releitura não confere célula a célula.'
            : 'Acerto gravado. Ative este mapa no módulo para confirmar a releitura.',
      });
      addEntry({
        type: 'map',
        title: 'Acerto enviado ao módulo',
        description: `${map.name} · ${matches ? 'confirmado' : 'sem confirmação'} na releitura`,
      });
    } catch (cause) {
      setSendState({
        status: 'error',
        progress: 0,
        message:
          cause instanceof Error
            ? cause.message
            : 'Falha ao enviar o acerto ao módulo.',
      });
    }
  };

  const confirmSend = () => {
    if (!selectedMap) {
      return;
    }
    if (selectedMap.locked) {
      setSendState({
        status: 'error',
        progress: 0,
        message:
          'Não foi possível aplicar o acerto porque o mapa de destino está protegido por senha.',
      });
      return;
    }
    const map = selectedMap;
    Alert.alert(
      'Gravar no módulo',
      'As alterações serão gravadas no módulo somente após a sua confirmação.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Enviar',
          onPress: () => {
            void sendTune(map);
          },
        },
      ],
    );
  };

  const handleCreatePrivate = (name: string) => {
    const id = addPrivateMap(name);
    setSelectedMapId(id);
    setPrivateSheetVisible(false);
  };

  const handleDuplicate = (id: string) => {
    const copyId = duplicateMap(id);
    if (copyId) {
      setSelectedMapId(copyId);
      addEntry({
        type: 'map',
        title: 'Mapa duplicado',
        description: 'Uma cópia privada foi criada.',
      });
    }
  };

  const progressWidth =
    `${Math.round(sendState.progress * 100)}%` as `${number}%`;

  return (
    <Screen scroll>
      <View style={styles.headerRow}>
        <View style={styles.headerTextBlock}>
          <Text style={screenStyles.title}>Mapas</Text>
          <Text style={screenStyles.subtitle}>
            Injeção e ignição do módulo.
          </Text>
        </View>
        <View style={styles.headerIcon}>
          <MaterialCommunityIcons
            name="map-outline"
            size={24}
            color={colors.primary}
          />
        </View>
      </View>

      <Card title="Mapa em edição">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {maps.map(map => {
            const selected = map.id === selectedMapId;
            return (
              <Pressable
                key={map.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => selectMap(map.id)}
                style={[styles.chip, selected && styles.chipActive]}>
                {map.locked && map.id !== originalMap?.id ? (
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={12}
                    color={selected ? colors.primary : colors.muted}
                  />
                ) : null}
                <Text
                  style={[
                    styles.chipLabel,
                    selected && styles.chipLabelActive,
                  ]}>
                  {map.name}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gerenciar mapas privados"
            onPress={() => setPrivateSheetVisible(true)}
            style={[styles.chip, styles.chipManage]}>
            <MaterialCommunityIcons
              name="cog-outline"
              size={14}
              color={colors.muted}
            />
            <Text style={styles.chipLabel}>Mapas privados</Text>
          </Pressable>
        </ScrollView>

        {selectedMap ? (
          <>
            <View style={styles.mapHeader}>
              <View style={styles.mapHeaderText}>
                <Text style={styles.mapOverline}>Mapa em edição</Text>
                <Text style={styles.mapTitle} numberOfLines={1}>
                  {selectedMap.name}
                </Text>
              </View>
              <View style={styles.badges}>
                {isOriginal ? (
                  <Badge label="Original" tone="warning" />
                ) : null}
                {selectedMap.isPrivate ? (
                  <Badge label="Privado" tone="warning" />
                ) : null}
                <Badge
                  label={
                    isLocked
                      ? 'Bloqueado'
                      : isOriginal
                        ? 'Somente leitura'
                        : 'Editável'
                  }
                  tone={isLocked ? 'danger' : isOriginal ? 'neutral' : 'success'}
                />
              </View>
            </View>

            {isOriginal ? (
              <View style={styles.notice}>
                <MaterialCommunityIcons
                  name="information-outline"
                  size={18}
                  color={colors.warning}
                />
                <Text style={styles.noticeText}>
                  O mapa Original não pode ser personalizado. Selecione o Mapa 1
                  ou o Mapa 2
                </Text>
              </View>
            ) : isLocked ? (
              <View style={styles.gate}>
                <View style={styles.gateIcon}>
                  <MaterialCommunityIcons
                    name="shield-lock-outline"
                    size={26}
                    color={colors.warning}
                  />
                </View>
                <Text style={styles.gateTitle}>Mapa protegido</Text>
                <Text style={styles.gateText}>
                  Os mapas de injeção e ignição só poderão ser visualizados com
                  a senha do acerto
                </Text>
                <Button
                  label="Desbloquear com senha"
                  onPress={() => setPinVisible(true)}
                  style={styles.gateButton}
                />
              </View>
            ) : (
              <View style={styles.lockRow}>
                <View style={styles.lockRowText}>
                  <MaterialCommunityIcons
                    name="lock-open-variant-outline"
                    size={14}
                    color={colors.muted}
                  />
                  <Text style={styles.lockHint}>
                    Este mapa está visível. Bloqueie para exigir a senha do
                    acerto.
                  </Text>
                </View>
                <Button
                  label="Bloquear mapa"
                  variant="secondary"
                  onPress={confirmLockMap}
                />
              </View>
            )}
          </>
        ) : null}
      </Card>

      {selectedMap && canView ? (
        <Card
          title="Acerto"
          subtitle={
            mode === 'injection'
              ? isOriginal
                ? 'Leitura do mapa original (somente leitura).'
                : 'Ajuste em % sobre o mapa original.'
              : 'Avanço/atraso de ignição em graus.'
          }>
          <View style={styles.tabs}>
            {(
              [
                { id: 'injection', label: 'Mapa de injeção', icon: 'fuel' },
                { id: 'ignition', label: 'Mapa de ignição', icon: 'flash' },
              ] as const
            ).map(tab => {
              const active = mode === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setMode(tab.id)}
                  style={[styles.tab, active && styles.tabActive]}>
                  <MaterialCommunityIcons
                    name={tab.icon}
                    size={16}
                    color={active ? colors.primary : colors.muted}
                  />
                  <Text
                    style={[
                      styles.tabLabel,
                      active && styles.tabLabelActive,
                    ]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.toolbar}>
            <MapActionButton
              icon="tune-variant"
              label="Aplicar função"
              disabled={!canEdit}
              onPress={() => setQuickVisible(true)}
            />
            <MapActionButton
              icon="delete-outline"
              label="Apagar mapa"
              tone="danger"
              disabled={!canEdit}
              onPress={confirmClearMap}
            />
            <MapActionButton
              icon="swap-horizontal"
              label="Trocar mapa"
              onPress={() => setPickerVisible(true)}
            />
          </View>

          <MapGrid
            rpmBands={selectedMap.rpmBands}
            loadBands={selectedMap.loadBands}
            values={matrix}
            mode={mode}
            editable={canEdit}
            activeRpmIndex={activeRpmIndex}
            selectedCell={selectedCell}
            onSelectRpm={setActiveRpmIndex}
            onSelectCell={handleCellPress}
            unit={mode === 'injection' && isOriginal ? 'ms' : undefined}
          />

          {selectedCell ? (
            <View style={styles.readout}>
              <View style={styles.readoutHeader}>
                <MaterialCommunityIcons
                  name="cursor-default-click-outline"
                  size={12}
                  color={colors.primary}
                />
                <Text style={styles.readoutTitle}>Célula selecionada</Text>
                <Text style={styles.readoutHint}>
                  {canEdit ? 'toque para editar' : 'somente leitura'}
                </Text>
              </View>
              <View style={styles.readoutRow}>
                <View style={styles.readoutItem}>
                  <Text style={styles.readoutLabel}>RPM</Text>
                  <Text style={styles.readoutValue}>
                    {selectedMap.rpmBands[selectedCell.rpmIndex]}
                  </Text>
                </View>
                <View style={styles.readoutDivider} />
                <View style={styles.readoutItem}>
                  <Text style={styles.readoutLabel}>TPS</Text>
                  <Text style={styles.readoutValue}>
                    {selectedMap.loadBands[selectedCell.loadIndex]}%
                  </Text>
                </View>
                <View style={styles.readoutDivider} />
                <View style={styles.readoutItem}>
                  <Text style={styles.readoutLabel}>
                    {mode === 'injection' ? 'Injeção' : 'Avanço'}
                  </Text>
                  <Text
                    style={[styles.readoutValue, styles.readoutValuePrimary]}>
                    {mode === 'injection' && isOriginal
                      ? `${formatMapValue(selectedValue ?? 0, mode)} ms`
                      : formatMapValue(selectedValue ?? 0, mode, true)}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <Text style={screenStyles.note}>
              Toque numa célula para {canEdit ? 'editar' : 'inspecionar'} o
              valor.
            </Text>
          )}
        </Card>
      ) : null}

      {selectedMap ? (
        <Card
          title="Enviar ao módulo"
          subtitle="Grava o acerto do mapa selecionado no módulo conectado.">
          <View style={styles.destination}>
            <View style={styles.destinationIcon}>
              <MaterialCommunityIcons
                name="database-outline"
                size={18}
                color={colors.primary}
              />
            </View>
            <View style={styles.destinationText}>
              <Text style={styles.destinationLabel}>Mapa de destino</Text>
              <Text style={styles.destinationName} numberOfLines={1}>
                {selectedMap.name}
              </Text>
            </View>
            <MaterialCommunityIcons
              name="chevron-right"
              size={18}
              color={colors.muted}
            />
          </View>

          <View style={styles.statusRow}>
            <Badge
              label={selectedMap.locked ? 'Protegido' : 'Disponível'}
              tone={selectedMap.locked ? 'danger' : 'success'}
            />
            <Badge
              label={isConnected ? 'Módulo conectado' : 'Módulo desconectado'}
              tone={isConnected ? 'success' : 'neutral'}
            />
          </View>

          <Button
            label="Gravar no módulo"
            loading={sendState.status === 'sending'}
            onPress={confirmSend}
          />

          {sendState.status === 'sending' ? (
            <View style={styles.progress}>
              <View style={styles.progressRow}>
                <ActivityIndicator color={colors.primary} size="small" />
                <Text style={styles.progressText}>{sendState.message}</Text>
                <Text style={styles.progressPercent}>
                  {Math.round(sendState.progress * 100)}%
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: progressWidth }]}
                />
              </View>
            </View>
          ) : sendState.status === 'success' || sendState.status === 'error' ? (
            <View
              style={[
                styles.resultRow,
                sendState.status === 'error'
                  ? styles.resultRowError
                  : styles.resultRowSuccess,
              ]}>
              <MaterialCommunityIcons
                name={
                  sendState.status === 'success'
                    ? 'check-circle-outline'
                    : 'alert-circle-outline'
                }
                size={18}
                color={
                  sendState.status === 'success'
                    ? colors.primary
                    : colors.danger
                }
              />
              <Text
                style={[
                  styles.resultText,
                  sendState.status === 'error' && styles.resultError,
                ]}>
                {sendState.message}
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      <Text style={screenStyles.note}>
        A gravação real só acontece com o módulo conectado e quando o tamanho da
        grade bate com o do módulo; depois é relida para conferência. Os valores
        dos mapas são sintéticos até você editá-los.
      </Text>

      <QuickFunctionSheet
        visible={quickVisible}
        onClose={() => setQuickVisible(false)}
        mode={mode}
        rpmBands={selectedMap?.rpmBands ?? []}
        activeRpmIndex={activeRpmIndex}
        rpmMax={settings.rpmMax}
        twoStep={settings.twoStep}
        onApply={handleApplyFunction}
      />

      <MapPickerSheet
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        maps={maps}
        selectedId={selectedMapId}
        originalMapId={originalMap?.id}
        onSelect={selectMap}
      />

      <PrivateMapsSheet
        visible={privateSheetVisible}
        onClose={() => setPrivateSheetVisible(false)}
        privateMaps={privateMaps}
        sourceMap={selectedMap}
        originalMapId={originalMap?.id}
        onOpen={selectMap}
        onCreate={handleCreatePrivate}
        onRename={renameMap}
        onDuplicate={handleDuplicate}
        onDelete={deleteMap}
      />

      <PinEntryModal
        visible={pinVisible}
        onCancel={() => setPinVisible(false)}
        onUnlocked={handleUnlocked}
      />

      <ValueSliderModal
        visible={sliderCell !== null}
        title="Editar célula"
        label={sliderLabel}
        value={sliderValue}
        min={mode === 'injection' ? 0 : -10}
        max={mode === 'injection' ? 40 : 45}
        step={0.5}
        unit={mode === 'injection' ? '%' : '°'}
        onCancel={() => setSliderCell(null)}
        onConfirm={handleSliderConfirm}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerTextBlock: {
    flex: 1,
    gap: 2,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 34,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  chipManage: {
    borderStyle: 'dashed',
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  chipLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  mapHeader: {
    gap: spacing.sm,
  },
  mapHeaderText: {
    gap: 2,
  },
  mapOverline: {
    ...typography.overline,
    fontSize: 9,
  },
  mapTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.2,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 179, 0, 0.35)',
    backgroundColor: colors.warningMuted,
  },
  noticeText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
    lineHeight: 18,
  },
  gate: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  gateIcon: {
    width: 54,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: colors.warningMuted,
    borderWidth: 1,
    borderColor: 'rgba(255, 179, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: {
    ...typography.subtitle,
  },
  gateText: {
    ...typography.caption,
    textAlign: 'center',
    lineHeight: 18,
  },
  gateButton: {
    alignSelf: 'stretch',
    marginTop: spacing.xs,
  },
  lockRow: {
    gap: spacing.sm,
  },
  lockHint: {
    ...typography.caption,
  },
  tabs: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  tabActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  tabLabelActive: {
    color: colors.primary,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  selection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  selectionText: {
    ...typography.caption,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  destinationLabel: {
    ...typography.caption,
    textTransform: 'uppercase',
  },
  destinationName: {
    ...typography.body,
    fontWeight: '600',
  },
  progress: {
    gap: spacing.xs,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  progressText: {
    ...typography.caption,
    flex: 1,
  },
  progressPercent: {
    ...typography.caption,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  resultText: {
    ...typography.caption,
    flex: 1,
    lineHeight: 18,
  },
  resultError: {
    color: colors.danger,
  },
  lockRowText: {
    flex: 1,
    gap: 2,
  },
  readout: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  readoutHeader: {
    gap: 2,
  },
  readoutTitle: {
    ...typography.overline,
    color: colors.text,
  },
  readoutHint: {
    ...typography.caption,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  readoutItem: {
    flex: 1,
    gap: 2,
  },
  readoutLabel: {
    ...typography.caption,
    fontSize: 10,
    letterSpacing: 1,
  },
  readoutValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  readoutValuePrimary: {
    color: colors.primary,
  },
  readoutDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
    marginHorizontal: spacing.sm,
  },
  destination: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  destinationIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  destinationText: {
    flex: 1,
    gap: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  resultRowSuccess: {
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  resultRowError: {
    backgroundColor: colors.dangerMuted,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
});
