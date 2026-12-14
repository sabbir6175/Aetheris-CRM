import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../db/index.ts';
import {
  attendance,
  auditLogs,
  departments,
  invitations,
  leaveRequests,
  notifications,
  organizationMembers,
  profiles,
} from '../db/schema.ts';
import { requireAuth } from '../middleware/auth.ts';
import {
  requireOrgMember,
  requireRole,
  type TenantContextRequest,
} from '../middleware/tenant.ts';
import {
  decryptVaultSecret,
  encryptVaultSecret,
  hashPassword,
} from '../lib/security.ts';

const router = Router();
router.use(requireAuth, requireOrgMember);

// EMPLOYEES DIRECTORY
router.get('/employees', async (req: TenantContextRequest, res) => {
  try {
    const orgId = req.organization!.id;
    const rows = await db
      .select({
        member: organizationMembers,
        profile: profiles,
      })
      .from(organizationMembers)
      .innerJoin(profiles, eq(organizationMembers.profileId, profiles.id))
      .where(eq(organizationMembers.organizationId, orgId))
      .orderBy(organizationMembers.id);

    const deptRows = await db
      .select()
      .from(departments)
      .where(eq(departments.organizationId, orgId));

    const deptMap = new Map(deptRows.map((d) => [d.id, d.name]));

    res.json({
      employees: rows.map((r) => ({
        id: r.member.id,
        organizationId: r.member.organizationId,
        profileId: r.member.profileId,
        role: r.member.role,
        departmentId: r.member.departmentId,
        departmentName: r.member.departmentId ? deptMap.get(r.member.departmentId) ?? null : null,
        jobTitle: r.member.jobTitle,
        employeeCode: r.member.employeeCode,
        managerMemberId: r.member.managerMemberId,
        joiningDate: r.member.joiningDate,
        employmentStatus: r.member.employmentStatus,
        annualLeaveBalance: r.member.annualLeaveBalance,
        sickLeaveBalance: r.member.sickLeaveBalance,
        casualLeaveBalance: r.member.casualLeaveBalance,
        fullName: r.profile.fullName,
        email: r.profile.email,
        avatarUrl: r.profile.avatarUrl,
        phone: r.profile.phone,
      })),
    });
  } catch (error) {
    console.error('Employees fetch error:', error);
    res.status(500).json({ error: 'Failed to load employees.' });
  }
});

// DIRECT EMPLOYEE CREATION BY HR OR MAIN ADMIN (full details + login password)
router.post(
  '/employees',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const callerRole = req.member!.role;
      const {
        fullName,
        email,
        phone,
        password,
        role,
        departmentId,
        jobTitle,
        employeeCode,
        joiningDate,
        annualLeaveBalance,
        sickLeaveBalance,
        casualLeaveBalance,
      } = req.body ?? {};

      if (typeof fullName !== 'string' || !fullName.trim()) {
        res.status(400).json({ error: 'Employee full name is required.' });
        return;
      }
      if (typeof email !== 'string' || !email.includes('@')) {
        res.status(400).json({ error: 'Valid employee work email is required.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ error: 'Initial password must be at least 6 characters.' });
        return;
      }

      const allowedByHr = ['hr', 'supervisor', 'team_leader', 'manager', 'sales_rep', 'employee'];
      const allowedByOwnerAdmin = ['admin', ...allowedByHr];
      const requestedRole = typeof role === 'string' ? role : 'employee';

      if (callerRole === 'hr' && !allowedByHr.includes(requestedRole)) {
        res.status(403).json({ error: 'HR cannot create Owner or Main Admin accounts.' });
        return;
      }
      if (!allowedByOwnerAdmin.includes(requestedRole)) {
        res.status(400).json({ error: 'Invalid employee role selected.' });
        return;
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanName = fullName.trim().slice(0, 120);
      const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 40) || null : null;

      let profileRows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, cleanEmail))
        .limit(1);

      let targetProfile = profileRows[0];

      if (!targetProfile) {
        const insertedProfile = await db
          .insert(profiles)
          .values({
            uid: `local-${crypto.randomUUID()}`,
            email: cleanEmail,
            fullName: cleanName,
            phone: cleanPhone,
            passwordHash: hashPassword(password),
            vaultSecret: encryptVaultSecret(password),
            isSuperAdmin: false,
          })
          .returning();
        targetProfile = insertedProfile[0];
      } else {
        const existingMember = await db
          .select()
          .from(organizationMembers)
          .where(
            and(
              eq(organizationMembers.organizationId, orgId),
              eq(organizationMembers.profileId, targetProfile.id),
            ),
          )
          .limit(1);

        if (existingMember[0]) {
          res.status(409).json({ error: 'This email is already an employee in this company.' });
          return;
        }

        if (!targetProfile.isSuperAdmin) {
          const updatedProfile = await db
            .update(profiles)
            .set({
              fullName: cleanName,
              ...(cleanPhone ? { phone: cleanPhone } : {}),
              passwordHash: hashPassword(password),
              vaultSecret: encryptVaultSecret(password),
            })
            .where(eq(profiles.id, targetProfile.id))
            .returning();
          targetProfile = updatedProfile[0];
        }
      }

      const code =
        typeof employeeCode === 'string' && employeeCode.trim()
          ? employeeCode.trim().slice(0, 24)
          : `EMP-${Math.floor(100 + Math.random() * 899)}`;

      const memberRows = await db
        .insert(organizationMembers)
        .values({
          organizationId: orgId,
          profileId: targetProfile.id,
          role: requestedRole,
          departmentId: typeof departmentId === 'number' ? departmentId : null,
          jobTitle:
            typeof jobTitle === 'string' && jobTitle.trim()
              ? jobTitle.trim().slice(0, 80)
              : 'Team Member',
          employeeCode: code,
          joiningDate:
            typeof joiningDate === 'string' && joiningDate.trim()
              ? joiningDate.trim()
              : new Date().toISOString().slice(0, 10),
          employmentStatus: 'active',
          annualLeaveBalance:
            typeof annualLeaveBalance === 'number' && annualLeaveBalance >= 0
              ? annualLeaveBalance
              : 18,
          sickLeaveBalance:
            typeof sickLeaveBalance === 'number' && sickLeaveBalance >= 0
              ? sickLeaveBalance
              : 10,
          casualLeaveBalance:
            typeof casualLeaveBalance === 'number' && casualLeaveBalance >= 0
              ? casualLeaveBalance
              : 7,
        })
        .returning();

      await db.insert(notifications).values({
        organizationId: orgId,
        recipientMemberId: memberRows[0].id,
        type: 'employee_created',
        title: 'Welcome to the Workspace',
        message: `Account provisioned for ${cleanName} (${requestedRole.replace('_', ' ')}).`,
        isRead: false,
      });

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'employee.created',
        entityType: 'organization_member',
        entityId: String(memberRows[0].id),
        details: `Created employee ${cleanName} (${cleanEmail}) as ${requestedRole}.`,
      });

      res.status(201).json({ member: memberRows[0] });
    } catch (error) {
      console.error('Employee create error:', error);
      res.status(500).json({ error: 'Failed to create employee.' });
    }
  },
);

// MAIN ADMIN EXCLUSIVE CREDENTIAL VAULT (strictly owner & admin only; hidden from HR/Supervisor/TeamLeader/Employee)
router.get(
  '/employees/credentials',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const rows = await db
        .select({
          member: organizationMembers,
          profile: profiles,
        })
        .from(organizationMembers)
        .innerJoin(profiles, eq(organizationMembers.profileId, profiles.id))
        .where(eq(organizationMembers.organizationId, orgId))
        .orderBy(organizationMembers.id);

      const credentials = rows
        .filter((r) => !r.profile.isSuperAdmin || r.profile.id === req.profile!.id)
        .map((r) => ({
          memberId: r.member.id,
          fullName: r.profile.fullName,
          email: r.profile.email,
          role: r.member.role,
          jobTitle: r.member.jobTitle,
          hasPassword: Boolean(r.profile.passwordHash),
          password: decryptVaultSecret(r.profile.vaultSecret),
        }));

      res.json({ credentials });
    } catch (error) {
      console.error('Credentials fetch error:', error);
      res.status(500).json({ error: 'Failed to load workspace credentials.' });
    }
  },
);

// MAIN ADMIN PASSWORD RESET FOR ANY WORKSPACE USER
router.patch(
  '/employees/:id/password',
  requireRole(['owner', 'admin']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const orgId = req.organization!.id;
      const { newPassword } = req.body ?? {};

      if (typeof newPassword !== 'string' || newPassword.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      const rows = await db
        .select({ member: organizationMembers, profile: profiles })
        .from(organizationMembers)
        .innerJoin(profiles, eq(organizationMembers.profileId, profiles.id))
        .where(and(eq(organizationMembers.id, id), eq(organizationMembers.organizationId, orgId)))
        .limit(1);

      const target = rows[0];
      if (!target) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      if (target.profile.isSuperAdmin && target.profile.id !== req.profile!.id) {
        res.status(403).json({ error: 'Cannot alter platform owner password.' });
        return;
      }

      await db
        .update(profiles)
        .set({
          passwordHash: hashPassword(newPassword),
          vaultSecret: encryptVaultSecret(newPassword),
        })
        .where(eq(profiles.id, target.profile.id));

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'employee.password_reset',
        entityType: 'organization_member',
        entityId: String(id),
        details: `Admin updated password for ${target.profile.email}.`,
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Admin password reset error:', error);
      res.status(500).json({ error: 'Failed to update employee password.' });
    }
  },
);

router.patch(
  '/employees/:id',
  requireRole(['owner', 'admin', 'hr', 'supervisor', 'manager']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const orgId = req.organization!.id;
      const callerRole = req.member!.role;
      const { role, departmentId, jobTitle, employmentStatus, managerMemberId } = req.body ?? {};

      const targetRows = await db
        .select()
        .from(organizationMembers)
        .where(and(eq(organizationMembers.id, id), eq(organizationMembers.organizationId, orgId)))
        .limit(1);

      const target = targetRows[0];
      if (!target) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      if (target.role === 'owner' && role && role !== 'owner') {
        res.status(400).json({ error: 'Cannot downgrade the primary workspace owner.' });
        return;
      }

      if (callerRole !== 'owner' && callerRole !== 'admin' && (target.role === 'owner' || target.role === 'admin')) {
        res.status(403).json({ error: 'Cannot modify Main Admin or Owner accounts.' });
        return;
      }

      const validRoles = ['owner', 'admin', 'hr', 'supervisor', 'team_leader', 'manager', 'sales_rep', 'employee'];
      const canAssignRole =
        typeof role === 'string' &&
        validRoles.includes(role) &&
        (callerRole === 'owner' || (callerRole === 'admin' && role !== 'owner') || (callerRole === 'hr' && !['owner', 'admin'].includes(role)));

      const updated = await db
        .update(organizationMembers)
        .set({
          ...(canAssignRole ? { role } : {}),
          ...(departmentId === null || typeof departmentId === 'number' ? { departmentId } : {}),
          ...(typeof jobTitle === 'string' && jobTitle.trim() ? { jobTitle: jobTitle.trim() } : {}),
          ...(typeof employmentStatus === 'string' && ['active', 'inactive'].includes(employmentStatus)
            ? { employmentStatus }
            : {}),
          ...(managerMemberId === null || typeof managerMemberId === 'number'
            ? { managerMemberId }
            : {}),
        })
        .where(and(eq(organizationMembers.id, id), eq(organizationMembers.organizationId, orgId)))
        .returning();

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'employee.updated',
        entityType: 'organization_member',
        entityId: String(id),
        details: `Updated member #${id} role/status.`,
      });

      res.json({ member: updated[0] });
    } catch (error) {
      console.error('Employee update error:', error);
      res.status(500).json({ error: 'Failed to update employee.' });
    }
  },
);

router.delete(
  '/employees/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const orgId = req.organization!.id;
      const callerRole = req.member!.role;

      const targetRows = await db
        .select()
        .from(organizationMembers)
        .where(and(eq(organizationMembers.id, id), eq(organizationMembers.organizationId, orgId)))
        .limit(1);

      const target = targetRows[0];
      if (!target) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      if (target.role === 'owner' || target.id === req.member!.id) {
        res.status(400).json({ error: 'Cannot remove the workspace owner or yourself.' });
        return;
      }
      if (callerRole === 'hr' && target.role === 'admin') {
        res.status(403).json({ error: 'HR cannot remove a Main Admin account.' });
        return;
      }

      await db
        .delete(organizationMembers)
        .where(and(eq(organizationMembers.id, id), eq(organizationMembers.organizationId, orgId)));

      await db.insert(auditLogs).values({
        organizationId: orgId,
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'employee.removed',
        entityType: 'organization_member',
        entityId: String(id),
        details: `Removed member #${id} from workspace.`,
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Employee delete error:', error);
      res.status(500).json({ error: 'Failed to remove employee.' });
    }
  },
);

// INVITATIONS
router.get('/invitations', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(invitations)
      .where(eq(invitations.organizationId, req.organization!.id))
      .orderBy(desc(invitations.createdAt));
    res.json({ invitations: rows });
  } catch (error) {
    console.error('Invitations fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch invitations.' });
  }
});

router.post(
  '/invitations',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const orgId = req.organization!.id;
      const { email, fullName, role, departmentId, jobTitle } = req.body ?? {};
      if (typeof email !== 'string' || !email.includes('@')) {
        res.status(400).json({ error: 'Valid employee email is required.' });
        return;
      }

      const validRole = [
        'admin',
        'hr',
        'supervisor',
        'team_leader',
        'manager',
        'sales_rep',
        'employee',
      ].includes(role)
        ? role
        : 'employee';
      const token = crypto.randomBytes(16).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 86400000);

      const inserted = await db
        .insert(invitations)
        .values({
          organizationId: orgId,
          email: email.trim().toLowerCase(),
          fullName: typeof fullName === 'string' ? fullName.trim() || null : null,
          role: validRole,
          departmentId: typeof departmentId === 'number' ? departmentId : null,
          jobTitle: typeof jobTitle === 'string' && jobTitle.trim() ? jobTitle.trim() : 'Team Member',
          token,
          status: 'pending',
          invitedByMemberId: req.member!.id,
          expiresAt,
        })
        .returning();

      await db.insert(notifications).values({
        organizationId: orgId,
        recipientMemberId: req.member!.id,
        type: 'invitation',
        title: 'Employee Invitation Sent',
        message: `Invitation generated for ${email.trim().toLowerCase()} (${validRole}).`,
        isRead: false,
      });

      res.status(201).json({ invitation: inserted[0] });
    } catch (error) {
      console.error('Invitation create error:', error);
      res.status(500).json({ error: 'Failed to send invitation.' });
    }
  },
);

router.delete(
  '/invitations/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db
        .delete(invitations)
        .where(and(eq(invitations.id, id), eq(invitations.organizationId, req.organization!.id)));
      res.json({ success: true });
    } catch (error) {
      console.error('Invitation revoke error:', error);
      res.status(500).json({ error: 'Failed to revoke invitation.' });
    }
  },
);

// DEPARTMENTS
router.get('/departments', async (req: TenantContextRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(departments)
      .where(eq(departments.organizationId, req.organization!.id))
      .orderBy(departments.id);
    res.json({ departments: rows });
  } catch (error) {
    console.error('Departments fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch departments.' });
  }
});

router.post(
  '/departments',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const { name, description, managerMemberId } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Department name is required.' });
        return;
      }
      const inserted = await db
        .insert(departments)
        .values({
          organizationId: req.organization!.id,
          name: name.trim(),
          description: typeof description === 'string' ? description.trim() || null : null,
          managerMemberId: typeof managerMemberId === 'number' ? managerMemberId : null,
        })
        .returning();
      res.status(201).json({ department: inserted[0] });
    } catch (error) {
      console.error('Department create error:', error);
      res.status(500).json({ error: 'Failed to create department.' });
    }
  },
);

router.delete(
  '/departments/:id',
  requireRole(['owner', 'admin', 'hr']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db
        .delete(departments)
        .where(and(eq(departments.id, id), eq(departments.organizationId, req.organization!.id)));
      res.json({ success: true });
    } catch (error) {
      console.error('Department delete error:', error);
      res.status(500).json({ error: 'Failed to delete department.' });
    }
  },
);

// ATTENDANCE
router.get('/attendance', async (req: TenantContextRequest, res) => {
  try {
    const orgId = req.organization!.id;
    const isEmployeeOnly = req.member!.role === 'employee';
    const rows = await db
      .select({
        record: attendance,
        member: organizationMembers,
        profile: profiles,
      })
      .from(attendance)
      .innerJoin(organizationMembers, eq(attendance.memberId, organizationMembers.id))
      .innerJoin(profiles, eq(organizationMembers.profileId, profiles.id))
      .where(
        isEmployeeOnly
          ? and(eq(attendance.organizationId, orgId), eq(attendance.memberId, req.member!.id))
          : eq(attendance.organizationId, orgId),
      )
      .orderBy(desc(attendance.checkInAt));

    res.json({
      records: rows.map((r) => ({
        ...r.record,
        employeeName: r.profile.fullName,
        employeeAvatar: r.profile.avatarUrl,
        jobTitle: r.member.jobTitle,
      })),
    });
  } catch (error) {
    console.error('Attendance fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance logs.' });
  }
});

router.post('/attendance/check-in', async (req: TenantContextRequest, res) => {
  try {
    const org = req.organization!;
    const memberId = req.member!.id;
    const { location, notes } = req.body ?? {};

    const activeRows = await db
      .select()
      .from(attendance)
      .where(
        and(
          eq(attendance.organizationId, org.id),
          eq(attendance.memberId, memberId),
          isNull(attendance.checkOutAt),
        ),
      )
      .limit(1);

    if (activeRows[0]) {
      res.status(400).json({ error: 'You already have an active check-in session. Please check out first.' });
      return;
    }

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const [startHour, startMin] = (org.attendanceStartTime || '09:00').split(':').map(Number);
    const scheduledMinutes = (startHour || 9) * 60 + (startMin || 0) + (org.graceMinutes || 15);
    const currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    const status = currentMinutes > scheduledMinutes ? 'late' : 'present';

    const inserted = await db
      .insert(attendance)
      .values({
        organizationId: org.id,
        memberId,
        date: today,
        checkInAt: now,
        status,
        location: typeof location === 'string' && location.trim() ? location.trim() : 'Workspace',
        notes: typeof notes === 'string' ? notes.trim() || null : null,
        approved: true,
      })
      .returning();

    if (status === 'late') {
      await db.insert(notifications).values({
        organizationId: org.id,
        recipientMemberId: memberId,
        type: 'attendance_late',
        title: 'Late Check-In Recorded',
        message: `${req.profile!.fullName} checked in past the ${org.graceMinutes}m grace period.`,
        isRead: false,
      });
    }

    res.status(201).json({ record: inserted[0] });
  } catch (error) {
    console.error('Check-in error:', error);
    res.status(500).json({ error: 'Failed to record check-in.' });
  }
});

router.post('/attendance/check-out', async (req: TenantContextRequest, res) => {
  try {
    const org = req.organization!;
    const memberId = req.member!.id;
    const { breakMinutes } = req.body ?? {};

    const activeRows = await db
      .select()
      .from(attendance)
      .where(
        and(
          eq(attendance.organizationId, org.id),
          eq(attendance.memberId, memberId),
          isNull(attendance.checkOutAt),
        ),
      )
      .limit(1);

    const active = activeRows[0];
    if (!active) {
      res.status(400).json({ error: 'No active check-in session found.' });
      return;
    }

    const now = new Date();
    const rawElapsedMin = Math.max(
      1,
      Math.round((now.getTime() - new Date(active.checkInAt).getTime()) / 60000),
    );
    const appliedBreak = typeof breakMinutes === 'number' && breakMinutes >= 0 ? breakMinutes : 0;
    const workMinutes = Math.max(1, rawElapsedMin - appliedBreak);
    const standardShiftMinutes = 8 * 60;
    const overtimeMinutes = Math.max(0, workMinutes - standardShiftMinutes);

    const updated = await db
      .update(attendance)
      .set({
        checkOutAt: now,
        breakMinutes: appliedBreak,
        workMinutes,
        overtimeMinutes,
        status: active.status === 'late' ? 'late' : 'checked_out',
      })
      .where(eq(attendance.id, active.id))
      .returning();

    res.json({ record: updated[0] });
  } catch (error) {
    console.error('Check-out error:', error);
    res.status(500).json({ error: 'Failed to record check-out.' });
  }
});

// LEAVE MANAGEMENT
router.get('/leaves', async (req: TenantContextRequest, res) => {
  try {
    const orgId = req.organization!.id;
    const isEmployeeOnly = req.member!.role === 'employee';
    const rows = await db
      .select({
        leave: leaveRequests,
        member: organizationMembers,
        profile: profiles,
      })
      .from(leaveRequests)
      .innerJoin(organizationMembers, eq(leaveRequests.memberId, organizationMembers.id))
      .innerJoin(profiles, eq(organizationMembers.profileId, profiles.id))
      .where(
        isEmployeeOnly
          ? and(eq(leaveRequests.organizationId, orgId), eq(leaveRequests.memberId, req.member!.id))
          : eq(leaveRequests.organizationId, orgId),
      )
      .orderBy(desc(leaveRequests.createdAt));

    res.json({
      leaves: rows.map((r) => ({
        ...r.leave,
        employeeName: r.profile.fullName,
        employeeAvatar: r.profile.avatarUrl,
        jobTitle: r.member.jobTitle,
      })),
    });
  } catch (error) {
    console.error('Leave fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch leave requests.' });
  }
});

router.post('/leaves', async (req: TenantContextRequest, res) => {
  try {
    const { leaveType, startDate, endDate, reason } = req.body ?? {};
    if (typeof leaveType !== 'string' || typeof startDate !== 'string' || typeof endDate !== 'string' || typeof reason !== 'string' || !reason.trim()) {
      res.status(400).json({ error: 'Leave type, dates, and reason are required.' });
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);

    const inserted = await db
      .insert(leaveRequests)
      .values({
        organizationId: req.organization!.id,
        memberId: req.member!.id,
        leaveType,
        startDate,
        endDate,
        daysCount: Number.isFinite(diffDays) ? diffDays : 1,
        reason: reason.trim(),
        status: 'pending',
      })
      .returning();

    await db.insert(notifications).values({
      organizationId: req.organization!.id,
      type: 'leave_request',
      title: 'New Leave Application',
      message: `${req.profile!.fullName} applied for ${diffDays} day(s) of ${leaveType}.`,
      isRead: false,
    });

    res.status(201).json({ leave: inserted[0] });
  } catch (error) {
    console.error('Leave apply error:', error);
    res.status(500).json({ error: 'Failed to submit leave request.' });
  }
});

router.patch(
  '/leaves/:id/review',
  requireRole(['owner', 'admin', 'hr', 'supervisor', 'manager']),
  async (req: TenantContextRequest, res) => {
    try {
      const id = Number(req.params.id);
      const orgId = req.organization!.id;
      const { status, reviewNotes } = req.body ?? {};

      if (!['approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }

      const existingRows = await db
        .select()
        .from(leaveRequests)
        .where(and(eq(leaveRequests.id, id), eq(leaveRequests.organizationId, orgId)))
        .limit(1);

      const leave = existingRows[0];
      if (!leave) {
        res.status(404).json({ error: 'Leave request not found.' });
        return;
      }

      const updated = await db
        .update(leaveRequests)
        .set({
          status,
          reviewerMemberId: req.member!.id,
          reviewNotes: typeof reviewNotes === 'string' ? reviewNotes.trim() || null : null,
        })
        .where(eq(leaveRequests.id, id))
        .returning();

      if (status === 'approved' && leave.status !== 'approved') {
        const memberRows = await db
          .select()
          .from(organizationMembers)
          .where(eq(organizationMembers.id, leave.memberId))
          .limit(1);
        const emp = memberRows[0];
        if (emp) {
          if (leave.leaveType === 'Annual Leave') {
            await db
              .update(organizationMembers)
              .set({ annualLeaveBalance: Math.max(0, emp.annualLeaveBalance - leave.daysCount) })
              .where(eq(organizationMembers.id, emp.id));
          } else if (leave.leaveType === 'Sick Leave') {
            await db
              .update(organizationMembers)
              .set({ sickLeaveBalance: Math.max(0, emp.sickLeaveBalance - leave.daysCount) })
              .where(eq(organizationMembers.id, emp.id));
          } else if (leave.leaveType === 'Casual Leave') {
            await db
              .update(organizationMembers)
              .set({ casualLeaveBalance: Math.max(0, emp.casualLeaveBalance - leave.daysCount) })
              .where(eq(organizationMembers.id, emp.id));
          }
        }
      }

      await db.insert(notifications).values({
        organizationId: orgId,
        recipientMemberId: leave.memberId,
        type: 'leave_review',
        title: `Leave Request ${status === 'approved' ? 'Approved' : 'Rejected'}`,
        message: `Your ${leave.leaveType} (${leave.startDate} to ${leave.endDate}) was ${status}.`,
        isRead: false,
      });

      res.json({ leave: updated[0] });
    } catch (error) {
      console.error('Leave review error:', error);
      res.status(500).json({ error: 'Failed to review leave request.' });
    }
  },
);

export default router;
