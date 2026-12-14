import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  organizationMembers,
  organizations,
  payments,
  platformPlans,
  profiles,
  subscriptions,
  supportTickets,
} from '../db/schema.ts';
import { requireAuth } from '../middleware/auth.ts';
import {
  requireProfile,
  requireSuperAdmin,
  type TenantContextRequest,
} from '../middleware/tenant.ts';
import { ensureDefaultPlatformPlans } from '../db/seed.ts';
import { sanitizeProfile } from '../lib/security.ts';

const router = Router();
router.use(requireAuth, requireProfile, requireSuperAdmin);

router.get('/overview', async (_req: TenantContextRequest, res) => {
  try {
    await ensureDefaultPlatformPlans();

    const [orgs, users, members, subs, pays, plans, tickets, audits] = await Promise.all([
      db.select().from(organizations).orderBy(desc(organizations.createdAt)),
      db.select().from(profiles).orderBy(desc(profiles.createdAt)),
      db.select().from(organizationMembers),
      db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
      db.select().from(payments).orderBy(desc(payments.paidAt)),
      db.select().from(platformPlans).orderBy(platformPlans.monthlyPriceCents),
      db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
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

    const planDistribution = ['free', 'pro', 'enterprise'].map((tier) => ({
      tier,
      count: orgs.filter((o) => o.planTier === tier).length,
    }));

    const enrichedOrganizations = orgs.map((org) => {
      const owner = userByUid.get(org.ownerUid);
      const memberCount = members.filter((m) => m.organizationId === org.id).length;
      const latestSub = subs.find((s) => s.organizationId === org.id);
      return {
        ...org,
        ownerName: owner?.fullName ?? 'Workspace Owner',
        ownerEmail: owner?.email ?? org.ownerUid,
        memberCount,
        nextBillingDate: latestSub?.nextBillingDate ?? null,
      };
    });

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

    res.json({
      stats: {
        totalCompanies: orgs.length,
        activeCompanies,
        totalUsers: users.length,
        totalMemberships: members.length,
        totalSubscriptions: subs.length,
        totalPurchases: pays.length,
        totalRevenueCollected: Math.round(totalRevenueCollectedCents / 100),
        mrr: Math.round(mrrCents / 100),
        arr: Math.round((mrrCents * 12) / 100),
        trialAccounts: orgs.filter((o) => o.planTier === 'free').length,
        cancelledSubscriptions: subs.filter((s) => s.status === 'cancelled').length,
      },
      planDistribution,
      organizations: enrichedOrganizations,
      users: users.map(sanitizeProfile),
      subscriptions: subs,
      purchases,
      plans,
      tickets: enrichedTickets,
      auditLogs: audits,
    });
  } catch (error) {
    console.error('Platform overview error:', error);
    res.status(500).json({ error: 'Failed to load SaaS platform analytics.' });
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
    if (!['free', 'pro', 'enterprise'].includes(planTier)) {
      res.status(400).json({ error: 'Invalid plan tier.' });
      return;
    }
    const validCycle = billingCycle === 'annual' ? 'annual' : 'monthly';

    const updated = await db
      .update(organizations)
      .set({ planTier, billingCycle: validCycle })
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

    res.json({ plan: updated[0] });
  } catch (error) {
    console.error('Platform plan update error:', error);
    res.status(500).json({ error: 'Failed to update platform plan.' });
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

export default router;
