import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  automationRules,
  companyNotices,
  companyPolicies,
  documents,
  emailLogs,
  events,
  notifications,
  organizations,
  payments,
  platformPlans,
  projects,
  rolePermissions,
  subscriptions,
  supportTickets,
  tasks,
} from '../db/schema.ts';
import { ensureDefaultPlatformPlans } from '../db/seed.ts';
import { requireAuth } from '../middleware/auth.ts';
import {
  requireOrgMember,
  requireRole,
  type TenantContextRequest,
} from '../middleware/tenant.ts';
import { formatRoleLabel } from '../shared/types.ts';

const router = Router();
router.use(requireAuth, requireOrgMember);

// TASKS
router.get('/tasks', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(tasks)
      .where(eq(tasks.organizationId, req.organization!.id))
      .orderBy(desc(tasks.createdAt));
    res.json({ tasks: rows });
  } catch (error) {
    console.error('Tasks fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch tasks.' });
  }
});

router.post('/tasks', async (req: TenantContextRequest, res) => {
  try {
    const { title, description, status, priority, startDate, dueDate, assigneeMemberId, projectId, contactId, dealId } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }

    const inserted = await db
      .insert(tasks)
      .values({
        organizationId: req.organization!.id,
        title: title.trim(),
        description: typeof description === 'string' ? description.trim() || null : null,
        status: typeof status === 'string' ? status : 'To Do',
        priority: typeof priority === 'string' ? priority : 'Medium',
        startDate: typeof startDate === 'string' ? startDate || null : null,
        dueDate: typeof dueDate === 'string' ? dueDate || null : null,
        assigneeMemberId: typeof assigneeMemberId === 'number' ? assigneeMemberId : req.member!.id,
        projectId: typeof projectId === 'number' ? projectId : null,
        contactId: typeof contactId === 'number' ? contactId : null,
        dealId: typeof dealId === 'number' ? dealId : null,
      })
      .returning();

    if (inserted[0].assigneeMemberId) {
      await db.insert(notifications).values({
        organizationId: req.organization!.id,
        recipientMemberId: inserted[0].assigneeMemberId,
        type: 'task_assigned',
        title: 'Task Assigned',
        message: `New task "${inserted[0].title}" assigned (${inserted[0].priority} priority).`,
        isRead: false,
      });
    }

    res.status(201).json({ task: inserted[0] });
  } catch (error) {
    console.error('Task create error:', error);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

router.patch('/tasks/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { title, description, status, priority, dueDate, assigneeMemberId } = req.body ?? {};
    const updated = await db
      .update(tasks)
      .set({
        ...(typeof title === 'string' && title.trim() ? { title: title.trim() } : {}),
        ...(typeof description === 'string' ? { description: description.trim() || null } : {}),
        ...(typeof status === 'string' ? { status } : {}),
        ...(typeof priority === 'string' ? { priority } : {}),
        ...(typeof dueDate === 'string' ? { dueDate: dueDate || null } : {}),
        ...(typeof assigneeMemberId === 'number' ? { assigneeMemberId } : {}),
      })
      .where(and(eq(tasks.id, id), eq(tasks.organizationId, req.organization!.id)))
      .returning();

    res.json({ task: updated[0] });
  } catch (error) {
    console.error('Task update error:', error);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

router.delete('/tasks/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.organizationId, req.organization!.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Task delete error:', error);
    res.status(500).json({ error: 'Failed to delete task.' });
  }
});

// PROJECTS
router.get('/projects', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(projects)
      .where(eq(projects.organizationId, req.organization!.id))
      .orderBy(desc(projects.createdAt));
    res.json({ projects: rows });
  } catch (error) {
    console.error('Projects fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch projects.' });
  }
});

router.post('/projects', async (req: TenantContextRequest, res) => {
  try {
    const { name, description, status, startDate, deadline, budget, progress } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Project name is required.' });
      return;
    }

    const inserted = await db
      .insert(projects)
      .values({
        organizationId: req.organization!.id,
        name: name.trim(),
        description: typeof description === 'string' ? description.trim() || null : null,
        managerMemberId: req.member!.id,
        status: typeof status === 'string' ? status : 'Active',
        startDate: typeof startDate === 'string' ? startDate || null : null,
        deadline: typeof deadline === 'string' ? deadline || null : null,
        budget: Number(budget) || 0,
        progress: Math.min(100, Math.max(0, Number(progress) || 0)),
      })
      .returning();
    res.status(201).json({ project: inserted[0] });
  } catch (error) {
    console.error('Project create error:', error);
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

router.patch('/projects/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, progress, budget, deadline } = req.body ?? {};
    const updated = await db
      .update(projects)
      .set({
        ...(typeof status === 'string' ? { status } : {}),
        ...(typeof progress === 'number' ? { progress: Math.min(100, Math.max(0, progress)) } : {}),
        ...(typeof budget === 'number' ? { budget } : {}),
        ...(typeof deadline === 'string' ? { deadline: deadline || null } : {}),
      })
      .where(and(eq(projects.id, id), eq(projects.organizationId, req.organization!.id)))
      .returning();
    res.json({ project: updated[0] });
  } catch (error) {
    console.error('Project update error:', error);
    res.status(500).json({ error: 'Failed to update project.' });
  }
});

router.delete('/projects/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(projects)
      .where(and(eq(projects.id, id), eq(projects.organizationId, req.organization!.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Project delete error:', error);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

// CALENDAR & MEETINGS
router.get('/events', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(events)
      .where(eq(events.organizationId, req.organization!.id))
      .orderBy(events.startTime);
    res.json({ events: rows });
  } catch (error) {
    console.error('Events fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch events.' });
  }
});

router.post('/events', async (req: TenantContextRequest, res) => {
  try {
    const { title, category, startTime, endTime, location, meetingLink, description, participants } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof startTime !== 'string' || !startTime) {
      res.status(400).json({ error: 'Event title and start time are required.' });
      return;
    }

    const inserted = await db
      .insert(events)
      .values({
        organizationId: req.organization!.id,
        title: title.trim(),
        category: typeof category === 'string' ? category : 'Meeting',
        startTime,
        endTime: typeof endTime === 'string' ? endTime || null : null,
        location: typeof location === 'string' ? location.trim() || null : null,
        meetingLink: typeof meetingLink === 'string' ? meetingLink.trim() || null : null,
        description: typeof description === 'string' ? description.trim() || null : null,
        participants: typeof participants === 'string' ? participants.trim() || null : null,
        organizerMemberId: req.member!.id,
      })
      .returning();

    res.status(201).json({ event: inserted[0] });
  } catch (error) {
    console.error('Event create error:', error);
    res.status(500).json({ error: 'Failed to schedule event.' });
  }
});

router.delete('/events/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(events)
      .where(and(eq(events.id, id), eq(events.organizationId, req.organization!.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Event delete error:', error);
    res.status(500).json({ error: 'Failed to delete event.' });
  }
});

// EMAIL & COMMUNICATIONS
router.get('/emails', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(emailLogs)
      .where(eq(emailLogs.organizationId, req.organization!.id))
      .orderBy(desc(emailLogs.createdAt));
    res.json({ emails: rows });
  } catch (error) {
    console.error('Emails fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch email logs.' });
  }
});

router.post('/emails', async (req: TenantContextRequest, res) => {
  try {
    const { recipientEmail, recipientName, subject, body, templateName, contactId } = req.body ?? {};
    if (typeof recipientEmail !== 'string' || !recipientEmail.includes('@') || typeof subject !== 'string' || !subject.trim() || typeof body !== 'string' || !body.trim()) {
      res.status(400).json({ error: 'Recipient email, subject, and body are required.' });
      return;
    }

    const inserted = await db
      .insert(emailLogs)
      .values({
        organizationId: req.organization!.id,
        recipientEmail: recipientEmail.trim(),
        recipientName: typeof recipientName === 'string' ? recipientName.trim() || null : null,
        subject: subject.trim(),
        body: body.trim(),
        templateName: typeof templateName === 'string' ? templateName.trim() || null : null,
        contactId: typeof contactId === 'number' ? contactId : null,
        senderMemberId: req.member!.id,
        status: 'sent',
      })
      .returning();

    res.status(201).json({ email: inserted[0] });
  } catch (error) {
    console.error('Email log error:', error);
    res.status(500).json({ error: 'Failed to log communication.' });
  }
});

// DOCUMENTS
router.get('/documents', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(eq(documents.organizationId, req.organization!.id))
      .orderBy(desc(documents.createdAt));
    res.json({ documents: rows });
  } catch (error) {
    console.error('Documents fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch documents.' });
  }
});

router.post('/documents', async (req: TenantContextRequest, res) => {
  try {
    const { title, category, fileType, fileSizeKb, relatedEntity, notes } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Document title is required.' });
      return;
    }

    const inserted = await db
      .insert(documents)
      .values({
        organizationId: req.organization!.id,
        title: title.trim(),
        category: typeof category === 'string' ? category : 'General',
        fileType: typeof fileType === 'string' ? fileType : 'PDF',
        fileSizeKb: Number(fileSizeKb) || 256,
        relatedEntity: typeof relatedEntity === 'string' ? relatedEntity.trim() || null : null,
        uploadedByMemberId: req.member!.id,
        notes: typeof notes === 'string' ? notes.trim() || null : null,
      })
      .returning();

    res.status(201).json({ document: inserted[0] });
  } catch (error) {
    console.error('Document create error:', error);
    res.status(500).json({ error: 'Failed to upload document record.' });
  }
});

router.delete('/documents/:id', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(documents)
      .where(and(eq(documents.id, id), eq(documents.organizationId, req.organization!.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Document delete error:', error);
    res.status(500).json({ error: 'Failed to delete document.' });
  }
});

// NOTIFICATIONS
router.get('/notifications', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.organizationId, req.organization!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Notifications fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications.' });
  }
});

router.patch('/notifications/read-all', async (req: TenantContextRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.organizationId, req.organization!.id));
    res.json({ success: true });
  } catch (error) {
    console.error('Mark all read error:', error);
    res.status(500).json({ error: 'Failed to update notifications.' });
  }
});

router.patch('/notifications/:id/read', async (req: TenantContextRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.organizationId, req.organization!.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

// AUTOMATION RULES
router.get('/automations', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(automationRules)
      .where(eq(automationRules.organizationId, req.organization!.id))
      .orderBy(automationRules.id);
    res.json({ rules: rows });
  } catch (error) {
    console.error('Automations fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch automation rules.' });
  }
});

router.post(
  '/automations',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const { name, triggerEvent, actionType } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim() || typeof triggerEvent !== 'string' || typeof actionType !== 'string') {
        res.status(400).json({ error: 'Rule name, trigger, and action are required.' });
        return;
      }
      const inserted = await db
        .insert(automationRules)
        .values({
          organizationId: req.organization!.id,
          name: name.trim(),
          triggerEvent,
          actionType,
          isActive: true,
        })
        .returning();
      res.status(201).json({ rule: inserted[0] });
    } catch (error) {
      console.error('Automation create error:', error);
      res.status(500).json({ error: 'Failed to create automation rule.' });
    }
  },
);

router.patch(
  '/automations/:id',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { isActive } = req.body ?? {};
      const updated = await db
        .update(automationRules)
        .set({ isActive: Boolean(isActive) })
        .where(and(eq(automationRules.id, id), eq(automationRules.organizationId, req.organization!.id)))
        .returning();
      res.json({ rule: updated[0] });
    } catch (error) {
      console.error('Automation toggle error:', error);
      res.status(500).json({ error: 'Failed to update automation rule.' });
    }
  },
);

// PERMISSIONS MATRIX & SETTINGS
router.get('/permissions', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.organizationId, req.organization!.id));
    res.json({ permissions: rows });
  } catch (error) {
    console.error('Permissions fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch role permissions.' });
  }
});

router.patch(
  '/permissions/:id',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { canView, canCreate, canEdit, canDelete } = req.body ?? {};
      const updated = await db
        .update(rolePermissions)
        .set({
          ...(typeof canView === 'boolean' ? { canView } : {}),
          ...(typeof canCreate === 'boolean' ? { canCreate } : {}),
          ...(typeof canEdit === 'boolean' ? { canEdit } : {}),
          ...(typeof canDelete === 'boolean' ? { canDelete } : {}),
        })
        .where(and(eq(rolePermissions.id, id), eq(rolePermissions.organizationId, req.organization!.id)))
        .returning();
      res.json({ permission: updated[0] });
    } catch (error) {
      console.error('Permission update error:', error);
      res.status(500).json({ error: 'Failed to update permission.' });
    }
  },
);

router.patch(
  '/settings',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const {
        name,
        website,
        industry,
        companySize,
        country,
        address,
        timezone,
        dateFormat,
        currency,
        attendanceStartTime,
        attendanceEndTime,
        graceMinutes,
        breakMinutes,
        workingDays,
        weekendDays,
      } = req.body ?? {};

      const updated = await db
        .update(organizations)
        .set({
          ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
          ...(typeof website === 'string' ? { website: website.trim() || null } : {}),
          ...(typeof industry === 'string' ? { industry } : {}),
          ...(typeof companySize === 'string' ? { companySize } : {}),
          ...(typeof country === 'string' ? { country } : {}),
          ...(typeof address === 'string' ? { address: address.trim() || null } : {}),
          ...(typeof timezone === 'string' ? { timezone } : {}),
          ...(typeof dateFormat === 'string' ? { dateFormat } : {}),
          ...(typeof currency === 'string' ? { currency } : {}),
          ...(typeof attendanceStartTime === 'string' ? { attendanceStartTime } : {}),
          ...(typeof attendanceEndTime === 'string' ? { attendanceEndTime } : {}),
          ...(typeof graceMinutes === 'number' ? { graceMinutes } : {}),
          ...(typeof breakMinutes === 'number' ? { breakMinutes } : {}),
          ...(typeof workingDays === 'string' ? { workingDays } : {}),
          ...(typeof weekendDays === 'string' ? { weekendDays } : {}),
        })
        .where(eq(organizations.id, orgId))
        .returning();

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'organization.settings_updated',
        entityType: 'organization',
        entityId: String(orgId),
        details: 'Workspace general and attendance configuration updated.',
      });

      res.json({ organization: updated[0] });
    } catch (error) {
      console.error('Settings update error:', error);
      res.status(500).json({ error: 'Failed to update workspace settings.' });
    }
  },
);

router.get('/audit-logs', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.organizationId, req.organization!.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(40);
    res.json({ logs: rows });
  } catch (error) {
    console.error('Audit logs fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
});

// BILLING & SUBSCRIPTIONS
router.get('/billing', async (req: TenantContextRequest, res) => {
  try {
    const orgId = req.organization!.id;
    const [subRows, payRows] = await Promise.all([
      db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.organizationId, orgId))
        .orderBy(desc(subscriptions.createdAt)),
      db
        .select()
        .from(payments)
        .where(eq(payments.organizationId, orgId))
        .orderBy(desc(payments.paidAt)),
    ]);

    res.json({
      subscription: subRows[0] ?? null,
      payments: payRows,
    });
  } catch (error) {
    console.error('Billing fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch billing details.' });
  }
});

router.post(
  '/billing/change-plan',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const { planTier, billingCycle } = req.body ?? {};
      const validPlan = ['free', 'pro', 'enterprise'].includes(planTier) ? planTier : 'pro';
      const validCycle = ['monthly', 'annual'].includes(billingCycle) ? billingCycle : 'monthly';

      await ensureDefaultPlatformPlans();
      const planRows = await db
        .select()
        .from(platformPlans)
        .where(eq(platformPlans.tier, validPlan))
        .limit(1);

      const matchedPlan = planRows[0];
      const amountCents = matchedPlan
        ? validCycle === 'annual'
          ? matchedPlan.annualPriceCents
          : matchedPlan.monthlyPriceCents
        : validPlan === 'free'
          ? 0
          : validPlan === 'enterprise'
            ? validCycle === 'annual'
              ? 24900
              : 29900
            : validCycle === 'annual'
              ? 7900
              : 9900;

      const [org] = await db
        .update(organizations)
        .set({ planTier: validPlan, billingCycle: validCycle })
        .where(eq(organizations.id, orgId))
        .returning();

      const [sub] = await db
        .insert(subscriptions)
        .values({
          organizationId: orgId,
          planTier: validPlan,
          billingCycle: validCycle,
          amountCents,
          status: 'active',
          nextBillingDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        })
        .returning();

      if (amountCents > 0) {
        await db.insert(payments).values({
          organizationId: orgId,
          amountCents,
          currency: 'USD',
          status: 'paid',
          invoiceNumber: `INV-${orgId}-${Date.now().toString().slice(-6)}`,
          planTier: validPlan,
        });
      }

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'billing.plan_changed',
        entityType: 'subscription',
        entityId: String(sub.id),
        details: `Switched plan to ${validPlan} (${validCycle}).`,
      });

      res.json({ organization: org, subscription: sub });
    } catch (error) {
      console.error('Billing change error:', error);
      res.status(500).json({ error: 'Failed to update subscription plan.' });
    }
  },
);

// SUPPORT TICKETS
router.get('/support-tickets', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.organizationId, req.organization!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (error) {
    console.error('Tickets fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch support tickets.' });
  }
});

router.post('/support-tickets', async (req: TenantContextRequest, res) => {
  try {
    const { subject, priority, message } = req.body ?? {};
    if (typeof subject !== 'string' || !subject.trim() || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }

    const inserted = await db
      .insert(supportTickets)
      .values({
        organizationId: req.organization!.id,
        createdByProfileId: req.profile!.id,
        subject: subject.trim(),
        priority: typeof priority === 'string' ? priority : 'Normal',
        status: 'Open',
        message: message.trim(),
      })
      .returning();

    res.status(201).json({ ticket: inserted[0] });
  } catch (error) {
    console.error('Ticket create error:', error);
    res.status(500).json({ error: 'Failed to submit support ticket.' });
  }
});

// COMPANY NOTICES BOARD
router.get('/notices', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(companyNotices)
      .where(eq(companyNotices.organizationId, req.organization!.id))
      .orderBy(desc(companyNotices.isPinned), desc(companyNotices.createdAt));
    res.json({ notices: rows });
  } catch (error) {
    console.error('Notices fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch company notices.' });
  }
});

router.post(
  '/notices',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const { title, category, priority, content, isPinned } = req.body ?? {};
      if (typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
        res.status(400).json({ error: 'Notice title and message content are required.' });
        return;
      }
      const allowedPriorities = ['Urgent', 'Important', 'Normal'];
      const cleanPriority = allowedPriorities.includes(priority) ? priority : 'Normal';
      const cleanCategory =
        typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Announcement';

      const [inserted] = await db
        .insert(companyNotices)
        .values({
          organizationId: orgId,
          title: title.trim().slice(0, 140),
          category: cleanCategory,
          priority: cleanPriority,
          content: content.trim().slice(0, 3000),
          isPinned: Boolean(isPinned),
          postedByName: req.profile!.fullName,
          postedByRole: formatRoleLabel(req.member!.role),
        })
        .returning();

      await db.insert(notifications).values({
        organizationId: orgId,
        type: 'notice',
        title: `${cleanPriority === 'Urgent' ? 'URGENT: ' : ''}Notice: ${inserted.title}`,
        message: `${req.profile!.fullName} posted a new company notice (${cleanCategory}).`,
        isRead: false,
      });

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'notice.created',
        entityType: 'company_notice',
        entityId: String(inserted.id),
        details: `Posted company notice "${inserted.title}".`,
      });

      res.status(201).json({ notice: inserted });
    } catch (error) {
      console.error('Notice create error:', error);
      res.status(500).json({ error: 'Failed to publish company notice.' });
    }
  },
);

router.patch(
  '/notices/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const orgId = req.organization!.id;
      const { title, category, priority, content, isPinned } = req.body ?? {};
      const allowedPriorities = ['Urgent', 'Important', 'Normal'];

      const updated = await db
        .update(companyNotices)
        .set({
          ...(typeof title === 'string' && title.trim() ? { title: title.trim().slice(0, 140) } : {}),
          ...(typeof category === 'string' && category.trim()
            ? { category: category.trim().slice(0, 40) }
            : {}),
          ...(typeof priority === 'string' && allowedPriorities.includes(priority)
            ? { priority }
            : {}),
          ...(typeof content === 'string' && content.trim()
            ? { content: content.trim().slice(0, 3000) }
            : {}),
          ...(typeof isPinned === 'boolean' ? { isPinned } : {}),
        })
        .where(and(eq(companyNotices.id, id), eq(companyNotices.organizationId, orgId)))
        .returning();

      if (!updated[0]) {
        res.status(404).json({ error: 'Notice not found.' });
        return;
      }

      res.json({ notice: updated[0] });
    } catch (error) {
      console.error('Notice update error:', error);
      res.status(500).json({ error: 'Failed to update company notice.' });
    }
  },
);

router.delete(
  '/notices/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db
        .delete(companyNotices)
        .where(and(eq(companyNotices.id, id), eq(companyNotices.organizationId, req.organization!.id)));
      res.json({ success: true });
    } catch (error) {
      console.error('Notice delete error:', error);
      res.status(500).json({ error: 'Failed to delete company notice.' });
    }
  },
);

// COMPANY POLICIES HUB
router.get('/policies', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(companyPolicies)
      .where(eq(companyPolicies.organizationId, req.organization!.id))
      .orderBy(desc(companyPolicies.updatedAt));
    res.json({ policies: rows });
  } catch (error) {
    console.error('Policies fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch company policies.' });
  }
});

router.post(
  '/policies',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const { title, category, summary, content, effectiveDate } = req.body ?? {};
      if (
        typeof title !== 'string' ||
        !title.trim() ||
        typeof summary !== 'string' ||
        !summary.trim() ||
        typeof content !== 'string' ||
        !content.trim()
      ) {
        res.status(400).json({ error: 'Policy title, summary, and full details are required.' });
        return;
      }

      const [inserted] = await db
        .insert(companyPolicies)
        .values({
          organizationId: orgId,
          title: title.trim().slice(0, 140),
          category:
            typeof category === 'string' && category.trim()
              ? category.trim().slice(0, 40)
              : 'General',
          summary: summary.trim().slice(0, 300),
          content: content.trim().slice(0, 6000),
          effectiveDate:
            typeof effectiveDate === 'string' && effectiveDate.trim()
              ? effectiveDate.trim().slice(0, 20)
              : new Date().toISOString().slice(0, 10),
          updatedByName: req.profile!.fullName,
        })
        .returning();

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'policy.created',
        entityType: 'company_policy',
        entityId: String(inserted.id),
        details: `Created company policy "${inserted.title}".`,
      });

      res.status(201).json({ policy: inserted });
    } catch (error) {
      console.error('Policy create error:', error);
      res.status(500).json({ error: 'Failed to create company policy.' });
    }
  },
);

router.patch(
  '/policies/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const orgId = req.organization!.id;
      const { title, category, summary, content, effectiveDate } = req.body ?? {};

      const updated = await db
        .update(companyPolicies)
        .set({
          ...(typeof title === 'string' && title.trim() ? { title: title.trim().slice(0, 140) } : {}),
          ...(typeof category === 'string' && category.trim()
            ? { category: category.trim().slice(0, 40) }
            : {}),
          ...(typeof summary === 'string' && summary.trim()
            ? { summary: summary.trim().slice(0, 300) }
            : {}),
          ...(typeof content === 'string' && content.trim()
            ? { content: content.trim().slice(0, 6000) }
            : {}),
          ...(typeof effectiveDate === 'string' && effectiveDate.trim()
            ? { effectiveDate: effectiveDate.trim().slice(0, 20) }
            : {}),
          updatedByName: req.profile!.fullName,
          updatedAt: new Date(),
        })
        .where(and(eq(companyPolicies.id, id), eq(companyPolicies.organizationId, orgId)))
        .returning();

      if (!updated[0]) {
        res.status(404).json({ error: 'Policy not found.' });
        return;
      }

      res.json({ policy: updated[0] });
    } catch (error) {
      console.error('Policy update error:', error);
      res.status(500).json({ error: 'Failed to update company policy.' });
    }
  },
);

router.delete(
  '/policies/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db
        .delete(companyPolicies)
        .where(and(eq(companyPolicies.id, id), eq(companyPolicies.organizationId, req.organization!.id)));
      res.json({ success: true });
    } catch (error) {
      console.error('Policy delete error:', error);
      res.status(500).json({ error: 'Failed to delete company policy.' });
    }
  },
);

export default router;

