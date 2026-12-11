export function emailAutorizado(email: string | null | undefined, lista: string): boolean {
  if (!email) return false;

  const autorizados = lista
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (autorizados.length === 0) return false;

  return autorizados.includes(email.trim().toLowerCase());
}

export function loginPermitido(
  perfil: { email?: string | null; email_verified?: boolean | null } | null | undefined,
  lista: string,
): boolean {
  if (!perfil) return false;
  // email_verified ausente recusa, nunca libera.
  if (perfil.email_verified !== true) return false;
  return emailAutorizado(perfil.email, lista);
}
