import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Screen } from '../components';
import { useAuthStore } from '../store/useAuthStore';
import { colors, radius, spacing, typography } from '../theme';

const SLIDES = [
  {
    icon: 'motorbike',
    badge: 'Conexão com a moto',
    title: 'Controle direto da sua moto',
    description:
      'Conecte o Speedbike+ ao módulo de injeção e acompanhe a telemetria da sua moto em tempo real, sem sair do celular.',
  },
  {
    icon: 'tune-variant',
    badge: 'Mapas e ajustes',
    title: 'Mapas de injeção e ignição',
    description:
      'Organize mapas, compare faixas de RPM e carga e ajuste os parâmetros do módulo com uma interface feita para a oficina.',
  },
  {
    icon: 'shield-lock-outline',
    badge: 'Segurança',
    title: 'Bloqueio e histórico',
    description:
      'Proteja o módulo com PIN, acompanhe o histórico de alterações e mantenha o controle de tudo o que acontece na sua moto.',
  },
];

export function WalkthroughScreen() {
  const finishWalkthrough = useAuthStore(state => state.finishWalkthrough);
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  const next = () => {
    if (isLast) {
      finishWalkthrough();
      return;
    }
    setIndex(current => current + 1);
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <MaterialCommunityIcons
              name="motorbike"
              size={18}
              color={colors.primary}
            />
          </View>
          <Text style={styles.brandName}>Speedbike+</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={finishWalkthrough}
          style={styles.skipButton}>
          <Text style={styles.skip}>Pular</Text>
        </Pressable>
      </View>

      <View style={styles.slide}>
        <Text style={styles.slideIndex}>
          {`0${index + 1}`}
          <Text style={styles.slideIndexTotal}>{` / 0${SLIDES.length}`}</Text>
        </Text>

        <View style={styles.iconRing}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name={slide.icon}
              size={56}
              color={colors.primary}
            />
          </View>
          <View style={styles.iconMark} />
        </View>

        <View style={styles.pill}>
          <Text style={styles.pillText}>{slide.badge}</Text>
        </View>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.description}>{slide.description}</Text>
      </View>

      <View style={styles.dots}>
        {SLIDES.map((item, dotIndex) => (
          <Pressable
            key={item.title}
            accessibilityRole="button"
            accessibilityLabel={`Ir para o passo ${dotIndex + 1}`}
            hitSlop={8}
            onPress={() => setIndex(dotIndex)}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>

      <View style={styles.actions}>
        {index > 0 ? (
          <Button
            label="Voltar"
            variant="ghost"
            onPress={() => setIndex(current => current - 1)}
            style={styles.actionButton}
          />
        ) : null}
        <Button
          label={isLast ? 'Começar a usar' : 'Continuar'}
          onPress={next}
          style={styles.actionButton}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandMark: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.35)',
  },
  brandName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  skipButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  skip: {
    ...typography.caption,
    fontWeight: '600',
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  slideIndex: {
    ...typography.overline,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
  },
  slideIndexTotal: {
    color: colors.muted,
  },
  iconRing: {
    width: 168,
    height: 168,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.12)',
  },
  iconCircle: {
    width: 132,
    height: 132,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.35)',
  },
  iconMark: {
    position: 'absolute',
    top: -3,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.25)',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.primary,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
    lineHeight: 34,
    letterSpacing: 0.3,
  },
  description: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 340,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 26,
    backgroundColor: colors.primary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionButton: {
    flex: 1,
  },
});
