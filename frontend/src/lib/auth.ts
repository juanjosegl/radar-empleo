import { CONFIG } from '../config.ts';

// Inicio de sesión con Cognito: código de autorización + PKCE, sin SDK. Los tokens viven en sessionStorage.
export type Session = { access: string; email: string };

const redirectUri = () => location.origin + '/';
const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export async function login() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem('pkce', JSON.stringify({ verifier, state }));
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const url = new URL(`${CONFIG.cognitoDomain}/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: CONFIG.clientId,
    redirect_uri: redirectUri(),
    scope: 'openid email',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  }).toString();
  location.assign(url);
}

// Devuelve una clave de error de i18n si el retorno de Cognito no se pudo completar.
export async function handleCallback(): Promise<'auth.invalid' | 'auth.failed' | null> {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  if (!code) return null;
  history.replaceState(null, '', redirectUri());
  const pkce = JSON.parse(sessionStorage.getItem('pkce') ?? 'null');
  sessionStorage.removeItem('pkce');
  if (!pkce || pkce.state !== params.get('state')) return 'auth.invalid';

  const res = await fetch(`${CONFIG.cognitoDomain}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: CONFIG.clientId,
      code,
      redirect_uri: redirectUri(),
      code_verifier: pkce.verifier,
    }),
  });
  if (!res.ok) return 'auth.failed';
  const tokens = await res.json();
  sessionStorage.setItem('tokens', JSON.stringify({ access: tokens.access_token, id: tokens.id_token }));
  return null;
}

const claims = (jwt: string) => JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));

// Token vigente o null. Al expirar (1 hora) se vuelve a iniciar sesión.
export function currentSession(): Session | null {
  const tokens = JSON.parse(sessionStorage.getItem('tokens') ?? 'null');
  if (!tokens || claims(tokens.access).exp * 1000 < Date.now() + 30_000) return null;
  return { access: tokens.access, email: claims(tokens.id).email };
}

export function logout() {
  sessionStorage.removeItem('tokens');
  const url = new URL(`${CONFIG.cognitoDomain}/logout`);
  url.search = new URLSearchParams({ client_id: CONFIG.clientId, logout_uri: redirectUri() }).toString();
  location.assign(url);
}
