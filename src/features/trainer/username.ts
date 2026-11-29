const USERNAME = /^[a-z0-9_]{3,20}$/;

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

export function validateUsername(value: string): string | null {
  return USERNAME.test(value) ? null : 'Use de 3 a 20 caracteres: letras minúsculas, números ou _.';
}
