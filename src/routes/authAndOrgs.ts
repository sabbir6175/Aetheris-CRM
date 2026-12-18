import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../db/index.ts';
import {
  auditLogs,
  departments,
  invitations,
  organizationMembers,
  organizations,
  passwordResetTokens,
  platformPlans,
  profiles,
} from '../db/schema.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requireProfile, type TenantContextRequest } from '../middleware/tenant.ts';
import {
  ensureDefaultPlatformPlans,
  initializeDefaultPermissions,
  seedStarterWorkspaceData,
} from '../db/seed.ts';
import {
  buildSessionCookieHeader,
  clearSessionCookieHeader,
  encryptVaultSecret,
  hashPassword,
  isValidAvatarUrl,
  sanitizeProfile,
  signSessionToken,
  verifyPassword,
} from '../lib/security.ts';
import { enqueueVisit, getCached, setCached } from '../lib/analyticsBuffer.ts';

const router = Router();
const SUPER_ADMIN_EMAIL = 'sabbirhasannahid6175@gmail.com';

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base || 'workspace'}-${suffix}`;
}

// Public Platform Plans Endpoint (micro-cached for high concurrency; invalidated on Super Admin edit)
router.get('/plans', async (_req, res) => {
  try {
    const cached = getCached<Array<typeof platformPlans.$inferSelect>>('plans:all');
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      res.json({ plans: cached });
      return;
    }
    await ensureDefaultPlatformPlans();
    const rows = await db.select().from(platformPlans).orderBy(platformPlans.monthlyPriceCents);
    setCached('plans:all', rows, 30_000);
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({ plans: rows });
  } catch (error) {
    console.error('Failed to fetch plans:', error);
    res.status(500).json({ error: 'Failed to load subscription plans.' });
  }
});

// High-scale non-blocking visitor tracking (buffered in memory & batch-flushed)
router.post('/analytics/visit', (req, res) => {
  const { path, visitorId, userEmail } = req.body ?? {};
  const cleanPath = typeof path === 'string' ? path : '/';
  const cleanVisitor = typeof visitorId === 'string' ? visitorId : 'anon';
  const cleanEmail = typeof userEmail === 'string' ? userEmail : null;
  enqueueVisit(cleanPath, cleanVisitor, cleanEmail);
  res.status(202).json({ ok: true });
});

// Server-side Email + Password Registration
router.post('/auth/register', async (req, res) => {
  try {
    const { email, password, fullName } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid work email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const cleanName =
      typeof fullName === 'string' && fullName.trim()
        ? fullName.trim().slice(0, 120)
        : email.split('@')[0];
    const cleanEmail = email.trim().toLowerCase();

    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    let userProfile: typeof profiles.$inferSelect;
    if (existing[0]) {
      if (existing[0].passwordHash) {
        res.status(409).json({
          error: 'An account with this email already exists. Please use Sign In.',
        });
        return;
      }
      const updated = await db
        .update(profiles)
        .set({
          fullName: cleanName,
          passwordHash: hashPassword(password),
          vaultSecret: encryptVaultSecret(password),
          ...(cleanEmail === SUPER_ADMIN_EMAIL ? { isSuperAdmin: true } : {}),
        })
        .where(eq(profiles.id, existing[0].id))
        .returning();
      userProfile = updated[0];
    } else {
      const uid = `local-${crypto.randomUUID()}`;
      const inserted = await db
        .insert(profiles)
        .values({
          uid,
          email: cleanEmail,
          fullName: cleanName,
          passwordHash: hashPassword(password),
          vaultSecret: encryptVaultSecret(password),
          isSuperAdmin: cleanEmail === SUPER_ADMIN_EMAIL,
        })
        .returning();
      userProfile = inserted[0];
    }

    const token = signSessionToken({
      uid: userProfile.uid,
      email: userProfile.email,
      name: userProfile.fullName,
    });

    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
    res.status(201).json({
      token,
      profile: sanitizeProfile(userProfile),
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Account registration failed.' });
  }
});

// Server-side Email + Password Login
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@') || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();

    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    const userProfile = rows[0];
    if (!userProfile) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!userProfile.passwordHash) {
      res.status(401).json({
        error: 'This account uses Google Sign-In. Please click Continue with Google.',
      });
      return;
    }

    if (!verifyPassword(password, userProfile.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken({
      uid: userProfile.uid,
      email: userProfile.email,
      name: userProfile.fullName,
    });

    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
    res.json({
      token,
      profile: sanitizeProfile(userProfile),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed.' });
  }
});

// Clear persistent HttpOnly session cookie on sign out
router.post('/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', clearSessionCookieHeader());
  res.json({ success: true });
});

// Safe Forgot Password: generates a 6-digit one-time reset code visible only in Admin/Super Admin portal
router.post('/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid work email address.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    const userProfile = rows[0];
    // Return uniform success message to prevent email enumeration
    if (userProfile) {
      const code = String(crypto.randomInt(100000, 999999));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await db.insert(passwordResetTokens).values({
        profileId: userProfile.id,
        email: cleanEmail,
        code,
        expiresAt,
        used: false,
      });

      await db.insert(auditLogs).values({
        organizationId: null,
        actorProfileId: userProfile.id,
        actorEmail: cleanEmail,
        action: 'user.password_reset_requested',
        entityType: 'profile',
        entityId: String(userProfile.id),
        details: `Password reset code requested for ${cleanEmail} (expires in 15 min).`,
      });
    }

    res.json({
      success: true,
      message:
        'If an account exists for that email, a 6-digit reset code has been generated in the Admin Console (valid 15 minutes). Enter the code from your Company Admin or Platform Owner to set a new password.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Failed to request password reset.' });
  }
});

// Verify 6-digit reset code and update password (logs user straight in with HttpOnly cookie)
router.post('/auth/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      res.status(400).json({ error: 'Please enter the 6-digit reset code.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const tokenRows = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.email, cleanEmail),
          eq(passwordResetTokens.code, code.trim()),
          eq(passwordResetTokens.used, false),
        ),
      )
      .orderBy(desc(passwordResetTokens.createdAt))
      .limit(1);

    const record = tokenRows[0];
    if (!record || new Date(record.expiresAt) < new Date()) {
      res.status(400).json({ error: 'Reset code is invalid or expired. Please request a new code.' });
      return;
    }

    const updatedUsers = await db
      .update(profiles)
      .set({
        passwordHash: hashPassword(newPassword),
        vaultSecret: encryptVaultSecret(newPassword),
      })
      .where(eq(profiles.id, record.profileId))
      .returning();

    const userProfile = updatedUsers[0];
    if (!userProfile) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    await db
      .update(passwordResetTokens)
      .set({ used: true })
      .where(eq(passwordResetTokens.id, record.id));

    await db.insert(auditLogs).values({
      organizationId: null,
      actorProfileId: userProfile.id,
      actorEmail: userProfile.email,
      action: 'user.password_reset_completed',
      entityType: 'profile',
      entityId: String(userProfile.id),
      details: `${userProfile.email} reset their password via 6-digit reset code.`,
    });

    const token = signSessionToken({
      uid: userProfile.uid,
      email: userProfile.email,
      name: userProfile.fullName,
    });

    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
    res.json({
      token,
      profile: sanitizeProfile(userProfile),
    });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

router.get('/me', requireAuth, requireProfile, async (req: TenantContextRequest, res) => {
  try {
    const profile = req.profile!;
    const memberships = await db
      .select({
        member: organizationMembers,
        organization: organizations,
      })
      .from(organizationMembers)
      .innerJoin(
        organizations,
        eq(organizationMembers.organizationId, organizations.id),
      )
      .where(eq(organizationMembers.profileId, profile.id))
      .orderBy(desc(organizationMembers.createdAt));

    const pendingInvites = await db
      .select({
        id: invitations.id,
        organizationId: invitations.organizationId,
        organizationName: organizations.name,
        role: invitations.role,
        jobTitle: invitations.jobTitle,
        token: invitations.token,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .innerJoin(organizations, eq(invitations.organizationId, organizations.id))
      .where(
        and(
          eq(invitations.email, profile.email.toLowerCase()),
          eq(invitations.status, 'pending'),
        ),
      );

    res.json({
      profile: sanitizeProfile(profile),
      memberships: memberships.map((m) => ({
        ...m.member,
        organization: m.organization,
      })),
      pendingInvites,
    });
  } catch (error) {
    console.error('Failed to load session info:', error);
    res.status(500).json({ error: 'Failed to load user workspace context.' });
  }
});

router.patch('/me/profile', requireAuth, requireProfile, async (req: TenantContextRequest, res) => {
  try {
    const profile = req.profile!;
    const { fullName, phone, twoFactorEnabled, avatarUrl } = req.body ?? {};
    const updates: Partial<typeof profiles.$inferInsert> = {};

    if (typeof fullName === 'string' && fullName.trim().length > 0) {
      updates.fullName = fullName.trim().slice(0, 120);
    }
    if (typeof phone === 'string') {
      updates.phone = phone.trim().slice(0, 40) || null;
    }
    if (typeof twoFactorEnabled === 'boolean') {
      updates.twoFactorEnabled = twoFactorEnabled;
    }
    if (avatarUrl === null || avatarUrl === '') {
      updates.avatarUrl = null;
    } else if (typeof avatarUrl === 'string') {
      if (!isValidAvatarUrl(avatarUrl)) {
        res.status(400).json({
          error: 'Invalid profile image. Please upload a PNG, JPG, or WebP image under 350 KB.',
        });
        return;
      }
      updates.avatarUrl = avatarUrl.trim();
    }

    const updated = await db
      .update(profiles)
      .set(updates)
      .where(eq(profiles.id, profile.id))
      .returning();

    res.json({ profile: sanitizeProfile(updated[0]) });
  } catch (error) {
    console.error('Failed to update profile:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Self-service password change (for HR, Supervisor, Team Leader, Employee, Admin)
router.post('/me/change-password', requireAuth, requireProfile, async (req: TenantContextRequest, res) => {
  try {
    const profile = req.profile!;
    const { currentPassword, newPassword } = req.body ?? {};

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    if (profile.passwordHash) {
      if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, profile.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    await db
      .update(profiles)
      .set({
        passwordHash: hashPassword(newPassword),
        vaultSecret: encryptVaultSecret(newPassword),
      })
      .where(eq(profiles.id, profile.id));

    await db.insert(auditLogs).values({
      organizationId: null,
      actorProfileId: profile.id,
      actorEmail: profile.email,
      action: 'user.password_changed',
      entityType: 'profile',
      entityId: String(profile.id),
      details: `${profile.email} updated their account password.`,
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Password change error:', error);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

router.post('/organizations', requireAuth, requireProfile, async (req: TenantContextRequest, res) => {
  try {
    const profile = req.profile!;
    const {
      name,
      website,
      companySize,
      industry,
      country,
      planTier,
      billingCycle,
      seedDemoData,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Company name must be at least 2 characters.' });
      return;
    }

    const validPlan = ['free', 'pro', 'enterprise'].includes(planTier)
      ? planTier
      : 'pro';
    const validCycle = ['monthly', 'annual'].includes(billingCycle)
      ? billingCycle
      : 'monthly';

    await ensureDefaultPlatformPlans();

    const orgRows = await db
      .insert(organizations)
      .values({
        name: name.trim().slice(0, 120),
        slug: slugify(name.trim()),
        website: typeof website === 'string' ? website.trim().slice(0, 200) || null : null,
        companySize: typeof companySize === 'string' ? companySize.trim().slice(0, 40) : '11-50',
        industry: typeof industry === 'string' ? industry.trim().slice(0, 80) : 'Technology',
        country: typeof country === 'string' ? country.trim().slice(0, 80) : 'United States',
        planTier: validPlan,
        billingCycle: validCycle,
        status: 'active',
        ownerUid: profile.uid,
      })
      .returning();

    const org = orgRows[0];

    const memberRows = await db
      .insert(organizationMembers)
      .values({
        organizationId: org.id,
        profileId: profile.id,
        role: 'owner',
        jobTitle: 'Company Main Admin',
        employeeCode: 'EMP-101',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentStatus: 'active',
      })
      .returning();

    const ownerMember = memberRows[0];

    await initializeDefaultPermissions(org.id);

    if (seedDemoData !== false) {
      await seedStarterWorkspaceData(org.id, ownerMember.id, validPlan, validCycle);
    } else {
      await db.insert(departments).values({
        organizationId: org.id,
        name: 'General Operations',
        description: 'Primary organization department.',
        managerMemberId: ownerMember.id,
      });
    }

    await db.insert(auditLogs).values({
      organizationId: org.id,
      actorProfileId: profile.id,
      actorEmail: profile.email,
      action: 'organization.created',
      entityType: 'organization',
      entityId: String(org.id),
      details: `Workspace "${org.name}" provisioned on ${validPlan} plan.`,
    });

    res.status(201).json({
      organization: org,
      member: ownerMember,
    });
  } catch (error) {
    console.error('Failed to create organization:', error);
    res.status(500).json({ error: 'Failed to create company workspace.' });
  }
});

router.get('/invitations/lookup/:token', async (req, res) => {
  try {
    const token = String(req.params.token ?? '').trim();
    if (!token) {
      res.status(400).json({ error: 'Invitation token is required.' });
      return;
    }

    const rows = await db
      .select({
        id: invitations.id,
        email: invitations.email,
        fullName: invitations.fullName,
        role: invitations.role,
        jobTitle: invitations.jobTitle,
        status: invitations.status,
        expiresAt: invitations.expiresAt,
        organizationName: organizations.name,
      })
      .from(invitations)
      .innerJoin(organizations, eq(invitations.organizationId, organizations.id))
      .where(eq(invitations.token, token))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }

    res.json({ invitation: rows[0] });
  } catch (error) {
    console.error('Failed to lookup invitation:', error);
    res.status(500).json({ error: 'Failed to lookup invitation.' });
  }
});

router.post('/invitations/accept', requireAuth, requireProfile, async (req: TenantContextRequest, res) => {
  try {
    const profile = req.profile!;
    const { token } = req.body ?? {};
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Invitation token is required.' });
      return;
    }

    const inviteRows = await db
      .select()
      .from(invitations)
      .where(eq(invitations.token, token.trim()))
      .limit(1);

    const invite = inviteRows[0];
    if (!invite) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }
    if (invite.status !== 'pending') {
      res.status(400).json({ error: `Invitation has already been ${invite.status}.` });
      return;
    }
    if (new Date(invite.expiresAt) < new Date()) {
      res.status(400).json({ error: 'Invitation has expired.' });
      return;
    }

    const existingMember = await db
      .select()
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, invite.organizationId),
          eq(organizationMembers.profileId, profile.id),
        ),
      )
      .limit(1);

    let member = existingMember[0];
    if (!member) {
      const inserted = await db
        .insert(organizationMembers)
        .values({
          organizationId: invite.organizationId,
          profileId: profile.id,
          role: invite.role,
          departmentId: invite.departmentId,
          jobTitle: invite.jobTitle || 'Team Member',
          employeeCode: `EMP-${Math.floor(100 + Math.random() * 899)}`,
          joiningDate: new Date().toISOString().slice(0, 10),
          employmentStatus: 'active',
        })
        .returning();
      member = inserted[0];
    }

    await db
      .update(invitations)
      .set({ status: 'accepted' })
      .where(eq(invitations.id, invite.id));

    await db.insert(auditLogs).values({
      organizationId: invite.organizationId,
      actorProfileId: profile.id,
      actorEmail: profile.email,
      action: 'invitation.accepted',
      entityType: 'invitation',
      entityId: String(invite.id),
      details: `${profile.email} joined workspace as ${invite.role}.`,
    });

    res.json({ member, organizationId: invite.organizationId });
  } catch (error) {
    console.error('Failed to accept invitation:', error);
    res.status(500).json({ error: 'Failed to accept invitation.' });
  }
});

export default router;
