import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users, type UserRole } from '../db/schema.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

const VALID_ROLES: UserRole[] = ['student', 'admin', 'recruiter'];

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  isDemoMode?: boolean;
  demoCompanyId?: number;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  firebaseClaims?: {
    uid: string;
    email: string;
    name?: string;
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const sessionPayload = verifySessionToken(token);
  if (sessionPayload) {
    try {
      const found = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          name: users.name,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, sessionPayload.userId))
        .limit(1);

      if (found.length === 0) {
        res.status(401).json({ error: 'Session account no longer exists' });
        return;
      }

      const dbUser = found[0];
      const useDemoRole =
        Boolean(sessionPayload.isDemoMode) && VALID_ROLES.includes(sessionPayload.role);
      req.authUser = {
        ...dbUser,
        role: useDemoRole ? sessionPayload.role : dbUser.role,
        isDemoMode: useDemoRole,
        demoCompanyId:
          useDemoRole &&
          typeof sessionPayload.demoCompanyId === 'number' &&
          Number.isInteger(sessionPayload.demoCompanyId)
            ? sessionPayload.demoCompanyId
            : undefined,
      };
      next();
      return;
    } catch (error) {
      console.error('Database error during session auth:', error);
      res.status(500).json({ error: 'Authentication check failed' });
      return;
    }
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? '';
    req.firebaseClaims = {
      uid: decoded.uid,
      email,
      name: decoded.name,
    };

    const existing = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        role: users.role,
      })
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      req.authUser = existing[0];
    }

    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'User profile not initialized' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this workspace' });
      return;
    }
    next();
  };
};
