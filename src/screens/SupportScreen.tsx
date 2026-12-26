import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Card, Screen } from '../components';
import {
  AccountHeader,
  SettingRow,
  SUPPORT_EMAIL,
  SUPPORT_HOURS,
  SUPPORT_WHATSAPP_LABEL,
  SUPPORT_WHATSAPP_URL,
} from '../features/account';
import { colors, spacing, typography } from '../theme';
import { screenStyles } from './styles';

type ContactChannel = 'whatsapp' | 'email';

const FAQ = [
  {
    question: 'Não consigo conectar ao módulo. O que fazer?',
    answer:
      'Confirme que o Bluetooth está ligado, que o módulo está energizado e que o celular está perto da moto. Verifique a permissão de Bluetooth nos ajustes do aparelho e tente reconectar pela aba de dispositivos.',
  },
  {
    question: 'Esqueci o PIN do módulo. Perdi o acesso?',
    answer:
      'O PIN é uma proteção local do app. Em Ajustes → Dados do app você pode remover o PIN atual e definir um novo. Enquanto não configurar outro, o módulo fica sem essa proteção.',
  },
  {
    question: 'Como atualizo o app?',
    answer:
      'As atualizações são distribuídas pela loja oficial do seu sistema. O firmware do módulo não é atualizado automaticamente pelo app nesta versão.',
  },
  {
    question: 'Meus dados vão para a nuvem?',
    answer:
      'Não. Conta, mapas, histórico e preferências ficam no seu aparelho. Se você desinstalar o app ou limpar os dados, essas informações são apagadas.',
  },
];

export function SupportScreen() {
  const [contacting, setContacting] = useState<ContactChannel | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    if (!contacting) {
      return;
    }
    const url =
      contacting === 'whatsapp'
        ? SUPPORT_WHATSAPP_URL
        : `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
            'Suporte Speedbike+',
          )}`;
    const timer = setTimeout(() => {
      setContacting(null);
      Linking.canOpenURL(url)
        .then(supported => {
          if (!supported) {
            Alert.alert(
              'Canal indisponível',
              'Não foi possível abrir o aplicativo de contato neste aparelho.',
            );
            return;
          }
          return Linking.openURL(url);
        })
        .catch(() => {
          Alert.alert(
            'Não foi possível abrir',
            'Tente novamente ou use o outro canal de contato.',
          );
        });
    }, 700);
    return () => clearTimeout(timer);
  }, [contacting]);

  return (
    <Screen scroll>
      <AccountHeader title="Suporte" subtitle="Como podemos ajudar?" />

      <Card
        title="Fale com a equipe"
        subtitle="Canais fictícios nesta fase de demonstração.">
        <SettingRow
          icon="whatsapp"
          title="WhatsApp"
          description={SUPPORT_WHATSAPP_LABEL}
          onPress={() => setContacting('whatsapp')}
        />
        <SettingRow
          icon="email-outline"
          title="E-mail"
          description={SUPPORT_EMAIL}
          onPress={() => setContacting('email')}
          last
        />
        <Text style={screenStyles.note}>{SUPPORT_HOURS}</Text>
      </Card>

      {contacting ? (
        <View style={styles.preparing}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.preparingText}>
            Preparando contato com suporte...
          </Text>
        </View>
      ) : null}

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

      <Text style={screenStyles.note}>
        Canais de atendimento fictícios nesta versão de demonstração.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preparing: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  preparingText: {
    ...typography.caption,
    color: colors.primary,
  },
  faqItem: {
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  faqDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  faqQuestion: {
    ...typography.body,
    fontWeight: '600',
    flex: 1,
  },
});
