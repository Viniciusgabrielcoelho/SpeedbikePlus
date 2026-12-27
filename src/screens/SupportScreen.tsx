import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Card, Screen } from '../components';
import { AccountHeader, SettingRow } from '../features/account';
import { colors, spacing, typography } from '../theme';
import { screenStyles } from './styles';

const ISSUES_URL =
  'https://github.com/Viniciusgabrielcoelho/SpeedbikePlus/issues';

const FAQ = [
  {
    question: 'Não consigo conectar ao módulo. O que fazer?',
    answer:
      'Ligue o Bluetooth, energize o módulo e mantenha o celular perto da moto. Confira a permissão de Bluetooth nos ajustes do aparelho e tente reconectar na aba Painel.',
  },
  {
    question: 'Esqueci o PIN do app. Perdi meus dados?',
    answer:
      'O PIN fica salvo neste aparelho. Limpar os dados do app remove o PIN, mas também apaga mapas, histórico e preferências.',
  },
  {
    question: 'Como atualizo o app?',
    answer:
      'Instale o APK mais recente. Este app não atualiza o firmware do módulo.',
  },
  {
    question: 'Meus dados vão para a nuvem?',
    answer:
      'Conta, mapas, histórico e preferências ficam no seu aparelho. Ao traçar uma rota, o destino e sua posição são enviados aos serviços públicos Nominatim e OSRM para calcular o caminho.',
  },
];

export function SupportScreen() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const openIssues = async () => {
    try {
      await Linking.openURL(ISSUES_URL);
    } catch {
      Alert.alert(
        'Não foi possível abrir',
        `Abra ${ISSUES_URL} no navegador do celular.`,
      );
    }
  };

  return (
    <Screen scroll>
      <AccountHeader title="Suporte" subtitle="Ajuda e código aberto" />

      <Card
        title="Relatar um problema"
        subtitle="Projeto público no GitHub.">
        <SettingRow
          icon="github"
          title="Abrir chamado"
          description="github.com/Viniciusgabrielcoelho/SpeedbikePlus/issues"
          onPress={() => void openIssues()}
          last
        />
      </Card>

      <Card title="Perguntas frequentes">
        {FAQ.map((item, index) => {
          const open = openFaq === index;
          return (
            <Pressable
              key={item.question}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() =>
                setOpenFaq(current => (current === index ? null : index))
              }
              style={[styles.faqItem, index < FAQ.length - 1 && styles.faqDivider]}>
              <View style={styles.faqHeader}>
                <Text style={styles.faqQuestion}>{item.question}</Text>
                <MaterialCommunityIcons
                  name={open ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.muted}
                />
              </View>
              {open ? (
                <Text style={screenStyles.muted}>{item.answer}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </Card>

      <Card title="Antes de abrir um chamado">
        <Text style={screenStyles.muted}>
          1. Verifique se o Bluetooth está ligado e o módulo energizado.
        </Text>
        <Text style={screenStyles.muted}>
          2. Registre o erro no histórico do app.
        </Text>
        <Text style={screenStyles.muted}>
          3. Nunca altere mapas com a moto em movimento.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  faqItem: {
    paddingVertical: spacing.sm,
  },
  faqDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  faqQuestion: {
    ...typography.body,
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
});
