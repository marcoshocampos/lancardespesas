export { auth as middleware } from '@/server/auth';

export const config = {
  // Rota com ponto no caminho escapa do login — ver docs/api/app.md#middlewarets
  matcher: ['/((?!api/auth|entrar|_next/static|_next/image|.*\\.[^/]+$).*)'],
};
