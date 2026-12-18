import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../db/index.ts';
import {
  attendance,
  auditLogs,
  automationRules,
  companyNotices,
  companyPolicies,
  contacts,
  crmCompanies,
  deals,
  departments,
  documents,
  emailLogs,
  events,
  invitations,
  leads,
  leaveRequests,
  organizationMembers,
  organizations,
  passwordResetTokens,
  payments,
  platformPlans,
  profiles,
  projects,
  subscriptions,
  supportTickets,
  tasks,
} from '../db/schema.ts';
import { requireAuth } from '../middleware/auth.ts';
import {
  requireProfile,
  requireSuperAdmin,
  type TenantContextRequest,
} from '../middleware/tenant.ts';
import { ensureDefaultPlatformPlans, initializeDefaultPermissions } from '../db/seed.ts';
import {
  decryptVaultSecret,
  encryptVaultSecret,
  hashPassword,
  isValidAvatarUrl,
  sanitizeProfile,
} from '../lib/security.ts';
import {
  getVisitorAnalyticsSummary,
  invalidateCache,
} from '../lib/analyticsBuffer.ts';

const router = Router();
router.use(requireAuth, requireProfile, requireSuperAdmin);

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `${base || 'company'}-${crypto.randomBytes(2).toString('hex')}`;
}

router.get('/overview', async (req: TenantContextRequest, res) => {
  try {
    await ensureDefaultPlatformPlans();

    const [
      orgs,
      users,
      members,
      subs,
      pays,
      plans,
      tickets,
      audits,
      resetCodes,
      visitorAnalytics,
      allContacts,
      allLeads,
      allDeals,
      allCrmCompanies,
      allDepartments,
      allProjects,
      allTasks,
      allEvents,
      allDocuments,
      allAttendance,
      allLeaves,
      allNotices,
      allPolicies,
      allEmails,
      allAutomations,
      allInvitations,
    ] = await Promise.all([
      db.select().from(organizations).orderBy(desc(organizations.createdAt)),
      db.select().from(profiles).orderBy(desc(profiles.createdAt)),
      db.select().from(organizationMembers),
      db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
      db.select().from(payments).orderBy(desc(payments.paidAt)),
      db.select().from(platformPlans).orderBy(platformPlans.monthlyPriceCents),
      db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(80),
      db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.used, false))
        .orderBy(desc(passwordResetTokens.createdAt))
        .limit(40),
      getVisitorAnalyticsSummary(),
      db.select({ id: contacts.id }).from(contacts),
      db.select({ id: leads.id }).from(leads),
      db.select({ id: deals.id, value: deals.value, status: deals.status, stage: deals.stage }).from(deals),
      db.select({ id: crmCompanies.id }).from(crmCompanies),
      db.select({ id: departments.id }).from(departments),
      db.select({ id: projects.id, status: projects.status }).from(projects),
      db.select({ id: tasks.id, status: tasks.status }).from(tasks),
      db.select({ id: events.id }).from(events),
      db.select({ id: documents.id }).from(documents),
      db.select({ id: attendance.id, status: attendance.status }).from(attendance),
      db.select({ id: leaveRequests.id, status: leaveRequests.status }).from(leaveRequests),
      db.select({ id: companyNotices.id }).from(companyNotices),
      db.select({ id: companyPolicies.id }).from(companyPolicies),
      db.select({ id: emailLogs.id }).from(emailLogs),
      db.select({ id: automationRules.id, isActive: automationRules.isActive }).from(automationRules),
      db.select({ id: invitations.id, status: invitations.status }).from(invitations),
    ]);

    const userByUid = new Map(users.map((u) => [u.uid, u]));
    const orgById = new Map(orgs.map((o) => [o.id, o]));
    const planByTier = new Map(plans.map((p) => [p.tier, p]));

    const activeCompanies = orgs.filter((o) => o.status === 'active').length;
    const mrrCents = orgs
      .filter((o) => o.status === 'active')
      .reduce((sum, o) => {
        const plan = planByTier.get(o.planTier);
        if (!plan) return sum;
        return sum + (o.billingCycle === 'annual' ? plan.annualPriceCents : plan.monthlyPriceCents);
      }, 0);

    const totalRevenueCollectedCents = pays.reduce((sum, p) => sum + (p.amountCents || 0), 0);

    const planDistribution = plans.map((plan) => {
      const matching = orgs.filter((o) => o.planTier === plan.tier);
      const tierMrrCents = matching
        .filter((o) => o.status === 'active')
        .reduce(
          (sum, o) => sum + (o.billingCycle === 'annual' ? plan.annualPriceCents : plan.monthlyPriceCents),
          0,
        );
      return {
        tier: plan.tier,
        name: plan.name,
        count: matching.length,
        mrr: Math.round(tierMrrCents / 100),
      };
    });

    const roleCountMap = new Map<string, number>();
    for (const m of members) {
      roleCountMap.set(m.role, (roleCountMap.get(m.role) ?? 0) + 1);
    }
    const roleOrder = [
      'owner',
      'admin',
      'hr',
      'line_manager',
      'dotted_supervisor',
      'supervisor',
      'manager',
      'team_leader',
      'sales_rep',
      'employee',
    ];
    const roleDistribution = roleOrder
      .filter((r) => (roleCountMap.get(r) ?? 0) > 0)
      .map((role) => ({
        role,
        count: roleCountMap.get(role) ?? 0,
      }));

    const totalDealValue = allDeals.reduce((sum, d) => sum + (d.value || 0), 0);
    const wonDealValue = allDeals
      .filter((d) => d.status === 'won' || d.stage === 'Won')
      .reduce((sum, d) => sum + (d.value || 0), 0);
    const totalPayrollMonthly = members.reduce((sum, m) => sum + (m.monthlySalary || 0), 0);

    const crmContentStats = {
      contacts: allContacts.length,
      leads: allLeads.length,
      deals: allDeals.length,
      totalDealValue,
      wonDealValue,
      crmCompanies: allCrmCompanies.length,
      departments: allDepartments.length,
      projects: allProjects.length,
      activeProjects: allProjects.filter((p) => p.status !== 'Completed').length,
      tasks: allTasks.length,
      openTasks: allTasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled').length,
      completedTasks: allTasks.filter((t) => t.status === 'Completed').length,
      events: allEvents.length,
      documents: allDocuments.length,
      attendanceLogs: allAttendance.length,
      presentLogs: allAttendance.filter((a) => a.status === 'present').length,
      lateLogs: allAttendance.filter((a) => a.status === 'late').length,
      leaveRequests: allLeaves.length,
      pendingLeaves: allLeaves.filter((l) => l.status === 'pending').length,
      companyNotices: allNotices.length,
      companyPolicies: allPolicies.length,
      emailLogs: allEmails.length,
      automations: allAutomations.length,
      activeAutomations: allAutomations.filter((a) => a.isActive).length,
      invitations: allInvitations.length,
      pendingInvitations: allInvitations.filter((i) => i.status === 'pending').length,
      totalPayrollMonthly,
    };

    const enrichedOrganizations = orgs.map((org) => {
      const owner = userByUid.get(org.ownerUid);
      const memberCount = members.filter((m) => m.organizationId === org.id).length;
      const latestSub = subs.find((s) => s.organizationId === org.id);
      const plan = planByTier.get(org.planTier);
      const orgMrrCents =
        org.status === 'active' && plan
          ? org.billingCycle === 'annual'
            ? plan.annualPriceCents
            : plan.monthlyPriceCents
          : 0;
      return {
        ...org,
        ownerName: owner?.fullName ?? 'Workspace Owner',
        ownerEmail: owner?.email ?? org.ownerUid,
        memberCount,
        nextBillingDate: latestSub?.nextBillingDate ?? null,
        mrr: Math.round(orgMrrCents / 100),
      };
    });

    const membershipsByProfile = new Map<number, Array<{ orgName: string; role: string }>>();
    for (const m of members) {
      const org = orgById.get(m.organizationId);
      if (!org) continue;
      const list = membershipsByProfile.get(m.profileId) ?? [];
      list.push({ orgName: org.name, role: m.role });
      membershipsByProfile.set(m.profileId, list);
    }

    const enrichedUsers = users.map((u) => ({
      ...sanitizeProfile(u),
      hasPassword: Boolean(u.passwordHash),
      savedPassword: decryptVaultSecret(u.vaultSecret),
      workspaces: membershipsByProfile.get(u.id) ?? [],
    }));

    const purchases = pays.map((pay) => {
      const org = orgById.get(pay.organizationId);
      const buyer = org ? userByUid.get(org.ownerUid) : undefined;
      return {
        ...pay,
        companyName: org?.name ?? `Organization #${pay.organizationId}`,
        billingCycle: org?.billingCycle ?? 'monthly',
        buyerName: buyer?.fullName ?? 'Company Owner',
        buyerEmail: buyer?.email ?? '—',
      };
    });

    const enrichedTickets = tickets.map((t) => ({
      ...t,
      companyName: t.organizationId ? orgById.get(t.organizationId)?.name ?? 'Workspace' : 'Platform',
    }));

    const activeResetCodes = resetCodes.filter((r) => new Date(r.expiresAt) > new Date());
    const ownerProfile = req.profile!;

    res.json({
      ownerAccount: {
        ...sanitizeProfile(ownerProfile),
        hasPassword: Boolean(ownerProfile.passwordHash),
        createdAt: ownerProfile.createdAt,
      },
      stats: {
        totalCompanies: orgs.length,
        activeCompanies,
        suspendedCompanies: orgs.filter((o) => o.status === 'suspended').length,
        totalUsers: users.length,
        passwordEnabledUsers: users.filter((u) => Boolean(u.passwordHash)).length,
        totalMemberships: members.length,
        totalSubscriptions: subs.length,
        totalPurchases: pays.length,
        totalRevenueCollected: Math.round(totalRevenueCollectedCents / 100),
        mrr: Math.round(mrrCents / 100),
        arr: Math.round((mrrCents * 12) / 100),
        trialAccounts: orgs.filter((o) => o.planTier === 'free').length,
        cancelledSubscriptions: subs.filter((s) => s.status === 'cancelled').length,
        totalVisits: visitorAnalytics.totalVisits,
        uniqueVisitors: visitorAnalytics.uniqueVisitors,
        todayVisits: visitorAnalytics.todayVisits,
        todayUnique: visitorAnalytics.todayUnique,
        openTickets: tickets.filter((t) => t.status !== 'Resolved').length,
        pendingResetCodes: activeResetCodes.length,
      },
      crmContentStats,
      roleDistribution,
      visitorAnalytics,
      planDistribution,
      organizations: enrichedOrganizations,
      users: enrichedUsers,
      subscriptions: subs,
      purchases,
      plans,
      tickets: enrichedTickets,
      auditLogs: audits,
      resetCodes: activeResetCodes,
    });
  } catch (error) {
    console.error('Platform overview error:', error);
    res.status(500).json({ error: 'Failed to load SaaS platform analytics.' });
  }
});

// CREATE COMPANY (Super Admin)
router.post('/organizations', async (req: TenantContextRequest, res) => {
  try {
    const {
      name,
      industry,
      country,
      website,
      planTier,
      billingCycle,
      ownerEmail,
    } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Company name is required.' });
      return;
    }

    let ownerUid = req.profile!.uid;
    let ownerProfileId = req.profile!.id;
    if (typeof ownerEmail === 'string' && ownerEmail.includes('@')) {
      const found = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, ownerEmail.trim().toLowerCase()))
        .limit(1);
      if (found[0]) {
        ownerUid = found[0].uid;
        ownerProfileId = found[0].id;
      }
    }

    const validTier = typeof planTier === 'string' && planTier.trim() ? planTier.trim() : 'pro';
    const validCycle = billingCycle === 'annual' ? 'annual' : 'monthly';

    const inserted = await db
      .insert(organizations)
      .values({
        name: name.trim().slice(0, 120),
        slug: makeSlug(name.trim()),
        industry: typeof industry === 'string' && industry.trim() ? industry.trim() : 'Technology',
        country: typeof country === 'string' && country.trim() ? country.trim() : 'United States',
        website: typeof website === 'string' ? website.trim() || null : null,
        planTier: validTier,
        billingCycle: validCycle,
        status: 'active',
        ownerUid,
      })
      .returning();

    const org = inserted[0];
    const [member] = await db
      .insert(organizationMembers)
      .values({
        organizationId: org.id,
        profileId: ownerProfileId,
        role: 'owner',
        jobTitle: 'Company Main Admin',
        employeeCode: 'EMP-101',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentStatus: 'active',
      })
      .returning();

    await initializeDefaultPermissions(org.id);
    await db.insert(departments).values({
      organizationId: org.id,
      name: 'General Operations',
      description: 'Core workspace operations.',
      managerMemberId: member.id,
    });

    await db.insert(auditLogs).values({
      organizationId: org.id,
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'platform.organization_created',
      entityType: 'organization',
      entityId: String(org.id),
      details: `Super Admin created company "${org.name}".`,
    });

    res.status(201).json({ organization: org });
  } catch (error) {
    console.error('Platform org create error:', error);
    res.status(500).json({ error: 'Failed to create company.' });
  }
});

// FULL EDIT COMPANY (Super Admin)
router.patch('/organizations/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const {
      name,
      industry,
      country,
      website,
      planTier,
      billingCycle,
      status,
      attendanceStartTime,
      attendanceEndTime,
      graceMinutes,
      weekendDays,
    } = req.body ?? {};

    const updated = await db
      .update(organizations)
      .set({
        ...(typeof name === 'string' && name.trim() ? { name: name.trim().slice(0, 120) } : {}),
        ...(typeof industry === 'string' && industry.trim() ? { industry: industry.trim() } : {}),
        ...(typeof country === 'string' && country.trim() ? { country: country.trim() } : {}),
        ...(typeof website === 'string' ? { website: website.trim() || null } : {}),
        ...(typeof planTier === 'string' && planTier.trim() ? { planTier: planTier.trim() } : {}),
        ...(billingCycle === 'annual' || billingCycle === 'monthly' ? { billingCycle } : {}),
        ...(status === 'active' || status === 'suspended' ? { status } : {}),
        ...(typeof attendanceStartTime === 'string' ? { attendanceStartTime } : {}),
        ...(typeof attendanceEndTime === 'string' ? { attendanceEndTime } : {}),
        ...(typeof graceMinutes === 'number' && graceMinutes >= 0 ? { graceMinutes } : {}),
        ...(typeof weekendDays === 'string' ? { weekendDays } : {}),
      })
      .where(eq(organizations.id, id))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      organizationId: id,
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'platform.organization_updated',
      entityType: 'organization',
      entityId: String(id),
      details: `Super Admin updated company "${updated[0].name}".`,
    });

    res.json({ organization: updated[0] });
  } catch (error) {
    console.error('Platform org update error:', error);
    res.status(500).json({ error: 'Failed to update company.' });
  }
});

router.patch('/organizations/:id/status', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!['active', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'Status must be active or suspended.' });
      return;
    }

    const updated = await db
      .update(organizations)
      .set({ status })
      .where(eq(organizations.id, id))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      organizationId: id,
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: `platform.organization_${status}`,
      entityType: 'organization',
      entityId: String(id),
      details: `Super Admin set organization status to ${status}.`,
    });

    res.json({ organization: updated[0] });
  } catch (error) {
    console.error('Platform org status error:', error);
    res.status(500).json({ error: 'Failed to update organization status.' });
  }
});

router.patch('/organizations/:id/plan', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { planTier, billingCycle } = req.body ?? {};
    if (typeof planTier !== 'string' || !planTier.trim()) {
      res.status(400).json({ error: 'Invalid plan tier.' });
      return;
    }
    const validCycle = billingCycle === 'annual' ? 'annual' : 'monthly';

    const updated = await db
      .update(organizations)
      .set({ planTier: planTier.trim(), billingCycle: validCycle })
      .where(eq(organizations.id, id))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      organizationId: id,
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'platform.organization_plan_updated',
      entityType: 'organization',
      entityId: String(id),
      details: `Super Admin updated plan to ${planTier} (${validCycle}).`,
    });

    res.json({ organization: updated[0] });
  } catch (error) {
    console.error('Platform org plan error:', error);
    res.status(500).json({ error: 'Failed to update company plan.' });
  }
});

router.delete('/organizations/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await db
      .delete(organizations)
      .where(eq(organizations.id, id))
      .returning();

    if (!deleted[0]) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      organizationId: null,
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'platform.organization_deleted',
      entityType: 'organization',
      entityId: String(id),
      details: `Super Admin deleted company "${deleted[0].name}".`,
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Platform org delete error:', error);
    res.status(500).json({ error: 'Failed to delete organization.' });
  }
});

// PLANS CRUD (Super Admin)
router.post('/plans', async (req: TenantContextRequest, res) => {
  try {
    const {
      tier,
      name,
      audience,
      monthlyPriceCents,
      annualPriceCents,
      maxEmployees,
      storageLabel,
      featuresSummary,
    } = req.body ?? {};
    if (typeof tier !== 'string' || !/^[a-z0-9_-]{2,24}$/.test(tier.trim().toLowerCase())) {
      res.status(400).json({ error: 'Tier slug must be 2–24 lowercase letters, numbers, or dashes.' });
      return;
    }
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Plan name is required.' });
      return;
    }
    const inserted = await db
      .insert(platformPlans)
      .values({
        tier: tier.trim().toLowerCase(),
        name: name.trim(),
        audience: typeof audience === 'string' && audience.trim() ? audience.trim() : 'For growing organizations',
        monthlyPriceCents: Number(monthlyPriceCents) || 0,
        annualPriceCents: Number(annualPriceCents) || 0,
        maxEmployees: Number(maxEmployees) || 50,
        storageLabel: typeof storageLabel === 'string' && storageLabel.trim() ? storageLabel.trim() : '100 GB',
        featuresSummary: typeof featuresSummary === 'string' && featuresSummary.trim() ? featuresSummary.trim() : 'Full platform access',
        updatedAt: new Date(),
      })
      .returning();

    invalidateCache('plans:');
    res.status(201).json({ plan: inserted[0] });
  } catch (error) {
    console.error('Platform plan create error:', error);
    res.status(500).json({ error: 'Failed to create plan (tier may already exist).' });
  }
});

router.patch('/plans/:tier', async (req: TenantContextRequest, res) => {
  try {
    const tier = String(req.params.tier);
    const {
      name,
      audience,
      monthlyPriceCents,
      annualPriceCents,
      maxEmployees,
      storageLabel,
      featuresSummary,
    } = req.body ?? {};

    const updated = await db
      .update(platformPlans)
      .set({
        ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
        ...(typeof audience === 'string' && audience.trim() ? { audience: audience.trim() } : {}),
        ...(typeof monthlyPriceCents === 'number' && monthlyPriceCents >= 0
          ? { monthlyPriceCents }
          : {}),
        ...(typeof annualPriceCents === 'number' && annualPriceCents >= 0
          ? { annualPriceCents }
          : {}),
        ...(typeof maxEmployees === 'number' ? { maxEmployees } : {}),
        ...(typeof storageLabel === 'string' && storageLabel.trim()
          ? { storageLabel: storageLabel.trim() }
          : {}),
        ...(typeof featuresSummary === 'string' && featuresSummary.trim()
          ? { featuresSummary: featuresSummary.trim() }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(platformPlans.tier, tier))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'Plan tier not found.' });
      return;
    }

    invalidateCache('plans:');
    res.json({ plan: updated[0] });
  } catch (error) {
    console.error('Platform plan update error:', error);
    res.status(500).json({ error: 'Failed to update platform plan.' });
  }
});

router.delete('/plans/:tier', async (req: TenantContextRequest, res) => {
  try {
    const tier = String(req.params.tier);
    if (['free', 'pro', 'enterprise'].includes(tier)) {
      res.status(400).json({ error: 'Core tiers (free, pro, enterprise) cannot be deleted.' });
      return;
    }
    await db.delete(platformPlans).where(eq(platformPlans.tier, tier));
    invalidateCache('plans:');
    res.json({ success: true });
  } catch (error) {
    console.error('Platform plan delete error:', error);
    res.status(500).json({ error: 'Failed to delete plan.' });
  }
});

// USERS CRUD & PASSWORD VAULT (Super Admin ONLY)
router.post('/users', async (req: TenantContextRequest, res) => {
  try {
    const { fullName, email, phone, password } = req.body ?? {};
    if (typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }
    const inserted = await db
      .insert(profiles)
      .values({
        uid: `local-${crypto.randomUUID()}`,
        email: cleanEmail,
        fullName: fullName.trim().slice(0, 120),
        phone: typeof phone === 'string' ? phone.trim() || null : null,
        passwordHash: hashPassword(password),
        vaultSecret: encryptVaultSecret(password),
        isSuperAdmin: false,
      })
      .returning();

    res.status(201).json({
      user: {
        ...sanitizeProfile(inserted[0]),
        savedPassword: password,
      },
    });
  } catch (error) {
    console.error('Platform user create error:', error);
    res.status(500).json({ error: 'Failed to create user.' });
  }
});

router.patch('/users/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { fullName, email, phone, newPassword, avatarUrl } = req.body ?? {};
    const updates: Partial<typeof profiles.$inferInsert> = {};

    if (typeof fullName === 'string' && fullName.trim()) {
      updates.fullName = fullName.trim().slice(0, 120);
    }
    if (typeof email === 'string' && email.includes('@')) {
      updates.email = email.trim().toLowerCase();
    }
    if (typeof phone === 'string') {
      updates.phone = phone.trim().slice(0, 40) || null;
    }
    if (typeof newPassword === 'string' && newPassword.trim().length > 0) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      updates.passwordHash = hashPassword(newPassword);
      updates.vaultSecret = encryptVaultSecret(newPassword);
    }
    if (avatarUrl === null || avatarUrl === '') {
      updates.avatarUrl = null;
    } else if (typeof avatarUrl === 'string' && isValidAvatarUrl(avatarUrl)) {
      updates.avatarUrl = avatarUrl.trim();
    }

    const updated = await db
      .update(profiles)
      .set(updates)
      .where(eq(profiles.id, id))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      organizationId: null,
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'platform.user_updated',
      entityType: 'profile',
      entityId: String(id),
      details: `Super Admin updated account "${updated[0].email}".`,
    });

    res.json({
      user: {
        ...sanitizeProfile(updated[0]),
        savedPassword: decryptVaultSecret(updated[0].vaultSecret),
      },
    });
  } catch (error) {
    console.error('Platform user update error:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

router.delete('/users/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.profile!.id) {
      res.status(400).json({ error: 'Cannot delete the active Super Admin account.' });
      return;
    }
    await db.delete(profiles).where(eq(profiles.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error('Platform user delete error:', error);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// PURCHASES UPDATE / DELETE
router.patch('/purchases/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!['paid', 'pending', 'refunded'].includes(status)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }
    const updated = await db
      .update(payments)
      .set({ status })
      .where(eq(payments.id, id))
      .returning();
    res.json({ purchase: updated[0] });
  } catch (error) {
    console.error('Purchase update error:', error);
    res.status(500).json({ error: 'Failed to update purchase.' });
  }
});

router.delete('/purchases/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(payments).where(eq(payments.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error('Purchase delete error:', error);
    res.status(500).json({ error: 'Failed to delete purchase record.' });
  }
});

// TICKETS & AUDIT LOGS
router.patch('/support-tickets/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!['Open', 'In Progress', 'Resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    const updated = await db
      .update(supportTickets)
      .set({ status })
      .where(eq(supportTickets.id, id))
      .returning();
    res.json({ ticket: updated[0] });
  } catch (error) {
    console.error('Ticket update error:', error);
    res.status(500).json({ error: 'Failed to update ticket status.' });
  }
});

router.delete('/support-tickets/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(supportTickets).where(eq(supportTickets.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error('Ticket delete error:', error);
    res.status(500).json({ error: 'Failed to delete support ticket.' });
  }
});

router.delete('/audit-logs/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(auditLogs).where(eq(auditLogs.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error('Audit log delete error:', error);
    res.status(500).json({ error: 'Failed to delete audit log.' });
  }
});

export default router;
