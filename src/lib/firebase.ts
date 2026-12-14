import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// In-memory Bearer token for server-verified email/password sessions (never stored in localStorage)
let serverSessionToken: string | null = null;
const sessionListeners = new Set<() => void>();

export function setServerSessionToken(token: string | null) {
  serverSessionToken = token;
  sessionListeners.forEach((cb) => cb());
}

export function getServerSessionToken(): string | null {
  return serverSessionToken;
}

export function subscribeServerSession(cb: () => void): () => void {
  sessionListeners.add(cb);
  return () => sessionListeners.delete(cb);
}

export const signInWithGoogle = async () => {
  setServerSessionToken(null);
  return signInWithPopup(auth, googleAuthProvider);
};

export const signInWithEmail = async (email: string, password: string) => {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Email sign-in failed.');
  }
  setServerSessionToken(data.token);
  return data;
};

export const signUpWithEmail = async (
  email: string,
  password: string,
  fullName: string,
) => {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, fullName }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Account registration failed.');
  }
  setServerSessionToken(data.token);
  return data;
};

export const resetPassword = async (_email: string) => {
  throw new Error(
    'Password resets are managed securely by your Company Admin or from your Account Profile.',
  );
};

export const logOut = async () => {
  setServerSessionToken(null);
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export async function authFetch(
  input: string,
  init: RequestInit = {},
  organizationId?: number | null,
): Promise<Response> {
  let token = serverSessionToken;
  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User must be signed in.');
    }
    token = await user.getIdToken();
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (organizationId) {
    headers.set('x-organization-id', String(organizationId));
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
