/** Validações compartilhadas pelos formulários de conta. */

export const MIN_PASSWORD_LENGTH = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Informe seu nome.';
  }
  if (trimmed.length < 2) {
    return 'O nome precisa ter ao menos 2 caracteres.';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Informe seu e-mail.';
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return 'Informe um e-mail válido (ex.: piloto@speedbike.com).';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) {
    return 'Informe sua senha.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `A senha precisa ter ao menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): string | null {
  if (!confirmation) {
    return 'Confirme sua senha.';
  }
  if (password !== confirmation) {
    return 'As senhas não conferem.';
  }
  return null;
}
