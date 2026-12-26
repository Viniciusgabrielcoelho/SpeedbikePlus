import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Button, Card, Input, Screen } from '../components';
import {
  AccountHeader,
  APP_VERSION_LABEL,
  Avatar,
  SettingRow,
  validateEmail,
  validateName,
} from '../features/account';
import type { RootStackParamList } from '../navigation/types';
import { useAuthStore } from '../store/useAuthStore';
import { useGarageStore } from '../store/useGarageStore';
import { colors, radius, spacing, typography } from '../theme';
import { screenStyles } from './styles';

export function ProfileScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const user = useAuthStore(state => state.user);
  const logout = useAuthStore(state => state.logout);
  const updateProfile = useAuthStore(state => state.updateProfile);
  const motorcycles = useGarageStore(state => state.motorcycles);
  const primaryMotorcycle =
    motorcycles.find(motorcycle => motorcycle.isPrimary) ?? motorcycles[0];

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const startEditing = () => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setEditError(null);
    setEditing(true);
  };

  const saveProfile = () => {
    const nameError = validateName(name);
    const emailError = validateEmail(email);
    if (nameError || emailError) {
      setEditError(nameError ?? emailError);
      return;
    }
    updateProfile({ name, email });
    setEditing(false);
    setEditError(null);
  };

  const confirmLogout = () => {
    Alert.alert(
      'Sair da conta',
      'Você precisará entrar novamente com seu e-mail e senha.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sair', style: 'destructive', onPress: logout },
      ],
    );
  };

  const memberSince = user
    ? new Date(user.createdAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <Screen scroll>
      <AccountHeader
        title="Perfil"
        subtitle="Conta, moto principal e atalhos."
      />

      <Card>
        <View style={styles.identity}>
          <Avatar name={user?.name ?? 'Piloto'} size={64} />
          <View style={styles.identityInfo}>
            <Text style={typography.subtitle}>{user?.name ?? 'Piloto'}</Text>
            <Text style={screenStyles.subtitle}>
              {user?.email ?? 'sem sessão'}
            </Text>
            <View style={styles.badges}>
              <Badge label="Conta local" tone="warning" />
              {memberSince ? (
                <Text style={styles.memberSince}>Desde {memberSince}</Text>
              ) : null}
            </View>
          </View>
        </View>

        {editing ? (
          <>
            <Input
              label="Nome"
              value={name}
              onChangeText={setName}
              placeholder="Seu nome"
              autoCapitalize="words"
            />
            <Input
              label="E-mail"
              value={email}
              onChangeText={setEmail}
              placeholder="piloto@speedbike.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {editError ? (
              <Text style={screenStyles.error}>{editError}</Text>
            ) : null}
            <View style={styles.editActions}>
              <Button
                label="Salvar"
                onPress={saveProfile}
                style={styles.editButton}
              />
              <Button
                label="Cancelar"
                variant="secondary"
                onPress={() => setEditing(false)}
                style={styles.editButton}
              />
            </View>
          </>
        ) : (
          <Button
            label="Editar perfil"
            variant="secondary"
            onPress={startEditing}
          />
        )}
      </Card>

      <Card
        title="Moto principal"
        subtitle="Definida na garagem deste aparelho.">
        <View style={styles.garageRow}>
          <View style={styles.garageIcon}>
            <MaterialCommunityIcons
              name="motorbike"
              size={24}
              color={colors.primary}
            />
          </View>
          <View style={styles.garageTexts}>
            <Text style={typography.body}>
              {primaryMotorcycle
                ? primaryMotorcycle.nickname
                : 'Nenhuma moto vinculada'}
            </Text>
            <Text style={screenStyles.note}>
              {primaryMotorcycle
                ? `${primaryMotorcycle.brand} ${primaryMotorcycle.model}${
                    primaryMotorcycle.year ? ` • ${primaryMotorcycle.year}` : ''
                  }${
                    primaryMotorcycle.plate
                      ? ` • ${primaryMotorcycle.plate}`
                      : ''
                  }`
                : 'Cadastre uma moto na garagem para usá-la como principal.'}
            </Text>
          </View>
        </View>
        <Button
          label="Abrir garagem"
          variant="secondary"
          onPress={() => navigation.navigate('Main', { screen: 'Garage' })}
        />
      </Card>

      <Card title="Sobre o app" subtitle={APP_VERSION_LABEL}>
        <SettingRow
          icon="information-outline"
          title="Sobre o Speedbike+"
          description="Descrição, créditos e tecnologia"
          onPress={() => navigation.navigate('About')}
        />
        <SettingRow
          icon="file-document-outline"
          title="Termos de uso"
          description="Regras de uso e responsabilidades"
          onPress={() => navigation.navigate('Terms')}
        />
        <SettingRow
          icon="lifebuoy"
          title="Suporte"
          description="FAQ e canais de atendimento"
          onPress={() => navigation.navigate('Support')}
          last
        />
      </Card>

      <Card title="Atalhos">
        <SettingRow
          icon="history"
          title="Histórico"
          description="Conexões, comandos e alterações"
          onPress={() => navigation.navigate('History')}
        />
        <SettingRow
          icon="cog-outline"
          title="Ajustes do app"
          description="Preferências deste aparelho"
          onPress={() => navigation.navigate('Settings')}
          last
        />
      </Card>

      <Button label="Sair da conta" variant="danger" onPress={confirmLogout} />

      <Text style={screenStyles.note}>
        Sua conta e preferências continuam salvas neste aparelho até você sair
        ou limpar os dados do app.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  identityInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  memberSince: {
    ...typography.caption,
  },
  editActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  editButton: {
    flex: 1,
  },
  garageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  garageIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  garageTexts: {
    flex: 1,
    gap: 2,
  },
});
