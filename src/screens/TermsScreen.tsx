import React from 'react';
import { Text } from 'react-native';
import { Card, Screen } from '../components';
import {
  AccountHeader,
  SUPPORT_EMAIL,
  TERMS_UPDATED_AT,
} from '../features/account';
import { screenStyles } from './styles';

const SECTIONS: Array<{ title: string; paragraphs: string[] }> = [
  {
    title: '1. Aceitação',
    paragraphs: [
      'Ao instalar ou usar o Speedbike+, você concorda com estes termos. Se não concordar, interrompa o uso e desinstale o app.',
    ],
  },
  {
    title: '2. O que o app oferece',
    paragraphs: [
      'O Speedbike+ é uma ferramenta de apoio ao controle e ao diagnóstico do módulo de injeção eletrônica da sua moto. Ele exibe telemetria, organiza mapas de injeção e ignição, registra histórico e permite configurar parâmetros quando conectado a um módulo compatível.',
      'Recursos podem depender do modelo do módulo, da versão do firmware e do acesso Bluetooth do aparelho.',
    ],
  },
  {
    title: '3. Uso seguro',
    paragraphs: [
      'Você é responsável por operar a moto com segurança. Não faça ajustes com a moto em movimento, em via pública ou sem equipamento de proteção.',
      'Testes de mapa devem acontecer em local apropriado e, quando necessário, com acompanhamento de um profissional qualificado. Você declara ter idade legal e autorização para operar a moto.',
    ],
  },
  {
    title: '4. Conta local e dados',
    paragraphs: [
      'Nesta versão não há servidor: conta, preferências, mapas e histórico ficam no seu aparelho. A senha da conta local é guardada como hash simples de demonstração, não como criptografia forte.',
      'Ao limpar os dados do app ou desinstalá-lo, essas informações são perdidas. Faça backup do que for importante.',
    ],
  },
  {
    title: '5. Mapas e parâmetros',
    paragraphs: [
      'Mapas de injeção e ignição alteram o funcionamento do motor e podem afetar desempenho, consumo, emissões e durabilidade. O Speedbike+ não substitui o manual do fabricante nem o diagnóstico de um profissional.',
    ],
  },
  {
    title: '6. Propriedade intelectual',
    paragraphs: [
      'O nome Speedbike+, a interface e o código do app pertencem aos seus criadores. Você recebe uma licença pessoal e limitada de uso, sem direito de copiar, revender ou modificar o app fora do que a lei permite.',
    ],
  },
  {
    title: '7. Limitação de responsabilidade',
    paragraphs: [
      'O app é fornecido "como está". Na máxima extensão permitida pela lei, não nos responsabilizamos por danos ao módulo, ao motor, à moto ou por consequências de ajustes feitos pelo usuário.',
    ],
  },
  {
    title: '8. Mudanças nestes termos',
    paragraphs: [
      'Estes termos podem ser atualizados a cada versão. A data de atualização aparece no topo desta tela. Continuar usando o app após uma mudança significa concordância com o novo texto.',
    ],
  },
  {
    title: '9. Contato',
    paragraphs: [
      `Dúvidas sobre estes termos podem ser enviadas para ${SUPPORT_EMAIL}.`,
    ],
  },
];

export function TermsScreen() {
  return (
    <Screen scroll>
      <AccountHeader
        title="Termos de uso"
        subtitle={`Última atualização: ${TERMS_UPDATED_AT}`}
      />

      {SECTIONS.map(section => (
        <Card key={section.title} title={section.title}>
          {section.paragraphs.map(paragraph => (
            <Text key={paragraph} style={screenStyles.muted}>
              {paragraph}
            </Text>
          ))}
        </Card>
      ))}

      <Text style={screenStyles.note}>
        Ao usar o app, você concorda com estes termos.
      </Text>
    </Screen>
  );
}
