import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  parseCookies,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '../lib/security.ts';

export interface AuthUser {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser | DecodedIdToken;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  let token = '';
  let fromCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      fromCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing session' });
    return;
  }

  // CSRF safeguard for cookie-authenticated state-changing requests
  if (fromCookie && MUTATING_METHODS.has(req.method.toUpperCase())) {
    const xrw = String(req.headers['x-requested-with'] || '');
    if (xrw !== 'AetherisCRM') {
      res.status(403).json({ error: 'Forbidden: Missing CSRF confirmation header' });
      return;
    }
  }

  // Support signed server session tokens (for email+password auth)
  const serverSession = verifySessionToken(token);
  if (serverSession) {
    req.user = {
      uid: serverSession.uid,
      email: serverSession.email,
      name: serverSession.name,
    };
    next();
    return;
  }

  // If it came from cookie and wasn't a valid server token, reject cleanly
  if (fromCookie) {
    res.status(401).json({ error: 'Unauthorized: Expired or invalid session cookie' });
    return;
  }

  // Fallback to Firebase ID Token verification (Google Sign-In)
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
    return;
  } catch (error) {
    console.error('Error verifying auth token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
    return;
  }
};
