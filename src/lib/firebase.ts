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

// Persistent session is stored securely inside an HttpOnly cookie set by the server.
// We also keep an optional in-memory flag/token mirror so the React tree reacts instantly.
let serverSessionToken: string | null = null;
let cookieSessionActive = false;
const sessionListeners = new Set<() => void>();

function notifySessionListeners() {
  sessionListeners.forEach((cb) => cb());
}

export function setServerSessionToken(token: string | null) {
  serverSessionToken = token;
  cookieSessionActive = Boolean(token);
  notifySessionListeners();
}

export function markCookieSessionActive(active: boolean) {
  cookieSessionActive = active;
  if (!active) {
    serverSessionToken = null;
  }
  notifySessionListeners();
}

export function getServerSessionToken(): string | null {
  return serverSessionToken;
}

export function hasActiveServerSession(): boolean {
  return Boolean(serverSessionToken || cookieSessionActive);
}

export function subscribeServerSession(cb: () => void): () => void {
  sessionListeners.add(cb);
  return () => sessionListeners.delete(cb);
}

export const signInWithGoogle = async () => {
  markCookieSessionActive(false);
  return signInWithPopup(auth, googleAuthProvider);
};

export const signInWithEmail = async (email: string, password: string) => {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'AetherisCRM',
    },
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
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'AetherisCRM',
    },
    body: JSON.stringify({ email, password, fullName }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Account registration failed.');
  }
  setServerSessionToken(data.token);
  return data;
};

export const requestPasswordReset = async (email: string) => {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'AetherisCRM',
    },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not request password reset.');
  }
  return data as { success: boolean; message: string };
};

export const confirmPasswordReset = async (
  email: string,
  code: string,
  newPassword: string,
) => {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'AetherisCRM',
    },
    body: JSON.stringify({ email, code, newPassword }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Password reset failed.');
  }
  setServerSessionToken(data.token);
  return data;
};

export const logOut = async () => {
  markCookieSessionActive(false);
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'AetherisCRM' },
    });
  } catch {
    // ignore network error during logout
  }
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export async function restoreServerSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/me', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'AetherisCRM' },
    });
    if (res.ok) {
      markCookieSessionActive(true);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
  organizationId?: number | null,
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'AetherisCRM');

  let token = serverSessionToken;
  if (!token && !cookieSessionActive) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) {
      token = await user.getIdToken();
    }
  } else if (!token && auth.currentUser) {
    token = await auth.currentUser.getIdToken();
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (organizationId) {
    headers.set('x-organization-id', String(organizationId));
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, credentials: 'include' });
}

// Lightweight visitor tracking using sessionStorage ID (no tracking cookies)
function getVisitorId(): string {
  try {
    let id = window.sessionStorage.getItem('aet_vid');
    if (!id) {
      id = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('aet_vid', id);
    }
    return id;
  } catch {
    return 'anon';
  }
}

export function trackPageVisit(path: string, userEmail?: string | null): void {
  try {
    const payload = JSON.stringify({
      path,
      visitorId: getVisitorId(),
      userEmail: userEmail ?? null,
    });
    fetch('/api/analytics/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // non-blocking analytics
    });
  } catch {
    // ignore
  }
}
