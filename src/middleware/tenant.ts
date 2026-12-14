import type { Response, NextFunction } from 'express';
import { and, eq } from 'drizzle-orm';
import type { AuthRequest } from './auth.ts';
import { db } from '../db/index.ts';
import { organizationMembers, organizations, profiles } from '../db/schema.ts';

export interface TenantContextRequest extends AuthRequest {
  profile?: typeof profiles.$inferSelect;
  organization?: typeof organizations.$inferSelect;
  member?: typeof organizationMembers.$inferSelect;
}

const SUPER_ADMIN_EMAIL = 'sabbirhasannahid6175@gmail.com';

export async function syncUserProfile(req: TenantContextRequest) {
  const uid = req.user!.uid;
  const email = (req.user!.email ?? '').trim().toLowerCase();
  const nameFromToken =
    typeof req.user!.name === 'string' && req.user!.name.trim()
      ? req.user!.name.trim()
      : email.split('@')[0] || 'Workspace User';
  const pictureFromToken =
    typeof req.user!.picture === 'string' ? req.user!.picture : null;
  const isOwnerEmail = email === SUPER_ADMIN_EMAIL.toLowerCase();

  const existingByUid = await db
    .select()
    .from(profiles)
    .where(eq(profiles.uid, uid))
    .limit(1);

  if (existingByUid[0]) {
    const updated = await db
      .update(profiles)
      .set({
        email,
        ...(pictureFromToken && !existingByUid[0].avatarUrl ? { avatarUrl: pictureFromToken } : {}),
        ...(isOwnerEmail && !existingByUid[0].isSuperAdmin ? { isSuperAdmin: true } : {}),
      })
      .where(eq(profiles.id, existingByUid[0].id))
      .returning();
    return updated[0];
  }

  if (email) {
    const existingByEmail = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (existingByEmail[0]) {
      const updated = await db
        .update(profiles)
        .set({
          ...(existingByEmail[0].uid.startsWith('local-') ? { uid } : {}),
          ...(pictureFromToken && !existingByEmail[0].avatarUrl ? { avatarUrl: pictureFromToken } : {}),
          ...(isOwnerEmail && !existingByEmail[0].isSuperAdmin ? { isSuperAdmin: true } : {}),
        })
        .where(eq(profiles.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }
  }

  const inserted = await db
    .insert(profiles)
    .values({
      uid,
      email,
      fullName: nameFromToken,
      avatarUrl: pictureFromToken,
      isSuperAdmin: isOwnerEmail,
    })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: { email },
    })
    .returning();

  return inserted[0];
}

export const requireProfile = async (
  req: TenantContextRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    req.profile = await syncUserProfile(req);
    next();
  } catch (error) {
    console.error('Profile sync failed:', error);
    res.status(500).json({ error: 'Failed to load user profile.' });
  }
};

export const requireOrgMember = async (
  req: TenantContextRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const profile = req.profile ?? (await syncUserProfile(req));
    req.profile = profile;

    const orgHeader = req.headers['x-organization-id'];
    const requestedOrgId =
      typeof orgHeader === 'string' && /^\d+$/.test(orgHeader)
        ? Number(orgHeader)
        : null;

    const membershipQuery = requestedOrgId
      ? and(
          eq(organizationMembers.profileId, profile.id),
          eq(organizationMembers.organizationId, requestedOrgId),
        )
      : eq(organizationMembers.profileId, profile.id);

    const rows = await db
      .select({
        member: organizationMembers,
        organization: organizations,
      })
      .from(organizationMembers)
      .innerJoin(
        organizations,
        eq(organizationMembers.organizationId, organizations.id),
      )
      .where(membershipQuery)
      .limit(1);

    if (!rows[0]) {
      res.status(403).json({
        error: 'Access denied: No active membership in the requested workspace.',
      });
      return;
    }

    if (rows[0].member.employmentStatus !== 'active') {
      res.status(403).json({
        error: 'Access denied: Your workspace membership is inactive.',
      });
      return;
    }

    if (rows[0].organization.status === 'suspended') {
      res.status(403).json({
        error: 'This workspace is currently suspended. Contact platform support.',
      });
      return;
    }

    req.member = rows[0].member;
    req.organization = rows[0].organization;
    next();
  } catch (error) {
    console.error('Tenant verification failed:', error);
    res.status(500).json({ error: 'Workspace verification failed.' });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return (
    req: TenantContextRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.member || !allowedRoles.includes(req.member.role)) {
      res.status(403).json({
        error: 'Insufficient permissions for this workspace operation.',
      });
      return;
    }
    next();
  };
};

export const requireSuperAdmin = (
  req: TenantContextRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.profile?.isSuperAdmin) {
    res.status(403).json({ error: 'Super Admin privileges required.' });
    return;
  }
  next();
};
