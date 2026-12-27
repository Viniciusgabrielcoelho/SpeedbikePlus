import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Card, Screen } from '../components';
import {
  APP_NAME,
  APP_TAGLINE,
  APP_VERSION_LABEL,
} from '../features/account';
import { colors, radius, spacing } from '../theme';
import { screenStyles } from './styles';

const CREDITS = [
  'Interface, navegação e componentes próprios do Speedbike+.',
  'Mapas, histórico e segurança com lógica implementada no app.',
  'Comunicação BLE real com o módulo de injeção via protocolo TF capturado.',
];

export function AboutScreen() {
  return (
    <Screen scroll>
      <View style={styles.hero}>
        <View style={styles.logo}>
          <MaterialCommunityIcons
            name="motorbike"
            size={44}
            color={colors.primary}
          />
        </View>
        <Text style={styles.name}>{APP_NAME}</Text>
        <Text style={screenStyles.subtitle}>{APP_VERSION_LABEL}</Text>
        <View style={styles.badges}>
          <Badge label="Controle de módulo" tone="success" />
          <Badge label="Dados locais" />
        </View>
      </View>

      <Card title="O que é">
        <Text style={screenStyles.muted}>{APP_TAGLINE}</Text>
        <Text style={screenStyles.muted}>
          O Speedbike+ conversa com o módulo de injeção eletrônica da sua moto
          para exibir telemetria, organizar mapas de injeção e ignição, registrar
          o histórico de uso e proteger o acesso com PIN.
        </Text>
      </Card>

      <Card title="Construído do zero">
        <Text style={screenStyles.muted}>
          O Speedbike+ foi construído do zero, sem reaproveitar marca, código ou
          identidade visual de outro aplicativo.
        </Text>
        <View style={styles.creditList}>
          {CREDITS.map(credit => (
            <View key={credit} style={styles.creditRow}>
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={18}
                color={colors.primary}
              />
              <Text style={styles.creditText}>{credit}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card title="Tecnologia">
        <Text style={screenStyles.muted}>
          React Native com TypeScript, React Navigation, Zustand e AsyncStorage.
          A conexão BLE usa react-native-ble-plx e o protocolo TF capturado do
          módulo. Mapas e navegação usam MapLibre e OpenFreeMap.
        </Text>
      </Card>

      <Card title="Aviso importante">
        <Text style={screenStyles.muted}>
          Este app não substitui o manual do fabricante. Alterações de mapa ou
          de parâmetros podem danificar o motor. Valide sempre em um ambiente
          controlado e com a moto parada.
        </Text>
      </Card>

      <Text style={screenStyles.note}>
        Speedbike+ não é afiliado a fabricantes de motos ou de módulos de
        injeção.
      </Text>
      <Text style={[screenStyles.note, styles.copyright]}>
        © 2026 Speedbike+ · Todos os direitos reservados.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  logo: {
    width: 80,
    height: 80,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  name: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.4,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  creditList: {
    gap: spacing.sm,
  },
  creditRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  creditText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  copyright: {
    textAlign: 'center',
  },
});
