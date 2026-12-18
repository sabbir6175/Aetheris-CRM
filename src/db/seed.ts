import { db } from './index.ts';
import {
  attendance,
  automationRules,
  contacts,
  crmCompanies,
  deals,
  departments,
  documents,
  emailLogs,
  events,
  leads,
  leaveRequests,
  notifications,
  organizationMembers,
  payments,
  platformPlans,
  profiles,
  projects,
  rolePermissions,
  subscriptions,
  tasks,
} from './schema.ts';
import { CRM_MODULES, type OrgRole } from '../shared/types.ts';

export async function ensureDefaultPlatformPlans() {
  const existing = await db.select().from(platformPlans);
  if (existing.length > 0) return existing;

  return db
    .insert(platformPlans)
    .values([
      {
        tier: 'free',
        name: 'Starter Free',
        audience: 'For early-stage teams testing CRM & attendance',
        monthlyPriceCents: 0,
        annualPriceCents: 0,
        maxEmployees: 5,
        storageLabel: '25 GB',
        featuresSummary: 'Up to 5 employees · Core Contacts, Leads & Deals · Basic Attendance · 25 GB storage',
      },
      {
        tier: 'pro',
        name: 'Growth Pro',
        audience: 'For growing sales, HR & operations teams',
        monthlyPriceCents: 9900,
        annualPriceCents: 7900,
        maxEmployees: 50,
        storageLabel: '250 GB',
        featuresSummary: 'Up to 50 employees · Full Pipeline, HR Directory & Leave Approvals · Reports · 250 GB storage',
      },
      {
        tier: 'enterprise',
        name: 'Enterprise Suite',
        audience: 'For multi-department scale & custom governance',
        monthlyPriceCents: 29900,
        annualPriceCents: 24900,
        maxEmployees: -1,
        storageLabel: '2 TB',
        featuresSummary: 'Unlimited employees · Isolated Role Dashboards & Admin Credential Vault · Priority Support · 2 TB storage',
      },
    ])
    .onConflictDoNothing()
    .returning();
}

const AVATAR_FOUNDER = '/src/assets/images/avatar_founder_exec_1797243416527.jpg';
const AVATAR_SALES = '/src/assets/images/avatar_sales_lead_1797243417936.jpg';
const AVATAR_OPS = '/src/assets/images/avatar_ops_manager_1797243417431.jpg';

export async function initializeDefaultPermissions(organizationId: number) {
  const roles: OrgRole[] = [
    'owner',
    'admin',
    'hr',
    'line_manager',
    'dotted_supervisor',
    'supervisor',
    'team_leader',
    'manager',
    'sales_rep',
    'employee',
  ];
  const rows: Array<{
    organizationId: number;
    role: string;
    module: string;
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
  }> = [];

  for (const role of roles) {
    for (const mod of CRM_MODULES) {
      const isOwnerOrAdmin = role === 'owner' || role === 'admin';
      const isHr = role === 'hr';
      const isLineManager = role === 'line_manager';
      const isDottedSupervisor = role === 'dotted_supervisor';
      const isSupervisor = role === 'supervisor' || role === 'manager';
      const isTeamLeader = role === 'team_leader';
      const isSales = role === 'sales_rep';
      const crmSet = ['contacts', 'leads', 'pipeline', 'deals', 'companies', 'emails'];
      const hrSet = ['employees', 'departments', 'attendance', 'leaves'];
      const prodSet = ['tasks', 'projects', 'calendar', 'documents'];

      let canView = true;
      let canCreate = isOwnerOrAdmin;
      let canEdit = isOwnerOrAdmin;
      let canDelete = isOwnerOrAdmin;

      if (role === 'employee') {
        canView = ['dashboard', 'attendance', 'leaves', 'tasks', 'calendar', 'documents'].includes(mod);
        canCreate = ['attendance', 'leaves'].includes(mod);
        canEdit = ['attendance', 'tasks'].includes(mod);
        canDelete = false;
      } else if (isHr) {
        canView = ['dashboard', ...hrSet, 'documents', 'calendar', 'reports'].includes(mod);
        canCreate = [...hrSet, 'documents', 'calendar'].includes(mod);
        canEdit = [...hrSet, 'documents'].includes(mod);
        canDelete = ['employees', 'departments', 'documents'].includes(mod);
      } else if (isLineManager) {
        canView = ['dashboard', ...hrSet, ...prodSet, ...crmSet, 'reports'].includes(mod);
        canCreate = [...hrSet, ...prodSet, ...crmSet].includes(mod);
        canEdit = [...hrSet, ...prodSet, ...crmSet].includes(mod);
        canDelete = [...prodSet, 'contacts', 'leads', 'deals'].includes(mod);
      } else if (isDottedSupervisor) {
        canView = ['dashboard', ...hrSet, ...prodSet, ...crmSet, 'reports'].includes(mod);
        canCreate = [...prodSet, ...crmSet, 'attendance', 'leaves'].includes(mod);
        canEdit = ['employees', 'attendance', 'leaves', ...prodSet, ...crmSet].includes(mod);
        canDelete = [...prodSet].includes(mod);
      } else if (isSupervisor) {
        canView = ['dashboard', ...hrSet, ...prodSet, ...crmSet, 'reports'].includes(mod);
        canCreate = [...prodSet, ...crmSet, 'attendance', 'leaves'].includes(mod);
        canEdit = ['leaves', 'attendance', ...prodSet, ...crmSet].includes(mod);
        canDelete = prodSet.includes(mod);
      } else if (isTeamLeader) {
        canView = ['dashboard', ...prodSet, ...crmSet, 'attendance', 'leaves'].includes(mod);
        canCreate = [...prodSet, ...crmSet, 'attendance', 'leaves'].includes(mod);
        canEdit = [...prodSet, ...crmSet, 'attendance', 'leaves'].includes(mod);
        canDelete = ['tasks'].includes(mod);
      } else if (isSales) {
        canView = ['dashboard', ...crmSet, ...prodSet, 'attendance', 'leaves', 'reports'].includes(mod);
        canCreate = [...crmSet, 'tasks', 'calendar', 'leaves', 'attendance'].includes(mod);
        canEdit = [...crmSet, 'tasks', 'calendar'].includes(mod);
        canDelete = false;
      }

      rows.push({
        organizationId,
        role,
        module: mod,
        canView,
        canCreate,
        canEdit,
        canDelete,
      });
    }
  }

  await db.insert(rolePermissions).values(rows);
}

export async function seedStarterWorkspaceData(
  organizationId: number,
  ownerMemberId: number,
  planTier: string,
  billingCycle: string,
) {
  const deptRows = await db
    .insert(departments)
    .values([
      {
        organizationId,
        name: 'Sales & Revenue',
        description: 'Enterprise pipeline, outbound acquisition, and client expansions.',
        managerMemberId: ownerMemberId,
      },
      {
        organizationId,
        name: 'Engineering & Product',
        description: 'Platform infrastructure, product delivery, and technical architecture.',
        managerMemberId: ownerMemberId,
      },
      {
        organizationId,
        name: 'People & Operations',
        description: 'Talent operations, attendance compliance, and workplace culture.',
        managerMemberId: ownerMemberId,
      },
      {
        organizationId,
        name: 'Customer Success',
        description: 'Client onboarding, retention workflows, and executive support.',
        managerMemberId: ownerMemberId,
      },
    ])
    .returning();

  const salesDeptId = deptRows[0]?.id ?? null;
  const engDeptId = deptRows[1]?.id ?? null;
  const opsDeptId = deptRows[2]?.id ?? null;

  // Create two synthetic team member profiles for realistic CRM/HR demo workflows
  const teamProfiles = await db
    .insert(profiles)
    .values([
      {
        uid: `seed-sales-${organizationId}-${Date.now()}`,
        email: `elena.vance.${organizationId}@workspace.local`,
        fullName: 'Elena Vance',
        avatarUrl: AVATAR_SALES,
        phone: '+1 (415) 890-4210',
        isSuperAdmin: false,
      },
      {
        uid: `seed-ops-${organizationId}-${Date.now()}`,
        email: `marcus.chen.${organizationId}@workspace.local`,
        fullName: 'Marcus Chen',
        avatarUrl: AVATAR_OPS,
        phone: '+1 (415) 890-7821',
        isSuperAdmin: false,
      },
    ])
    .returning();

  const extraMembers = await db
    .insert(organizationMembers)
    .values([
      {
        organizationId,
        profileId: teamProfiles[0].id,
        role: 'sales_rep',
        departmentId: salesDeptId,
        jobTitle: 'Enterprise Sales Director',
        employeeCode: 'EMP-102',
        managerMemberId: ownerMemberId,
        joiningDate: '2025-03-14',
        employmentStatus: 'active',
        annualLeaveBalance: 16,
        sickLeaveBalance: 9,
        casualLeaveBalance: 6,
      },
      {
        organizationId,
        profileId: teamProfiles[1].id,
        role: 'manager',
        departmentId: engDeptId,
        jobTitle: 'Operations Engineering Manager',
        employeeCode: 'EMP-103',
        managerMemberId: ownerMemberId,
        joiningDate: '2025-01-20',
        employmentStatus: 'active',
        annualLeaveBalance: 14,
        sickLeaveBalance: 10,
        casualLeaveBalance: 7,
      },
    ])
    .returning();

  const salesMemberId = extraMembers[0]?.id ?? ownerMemberId;
  const opsMemberId = extraMembers[1]?.id ?? ownerMemberId;

  const companiesRows = await db
    .insert(crmCompanies)
    .values([
      {
        organizationId,
        name: 'Vanguard Cloud Systems',
        industry: 'Cloud Infrastructure',
        website: 'https://vanguardcloud.example',
        email: 'procurement@vanguardcloud.example',
        phone: '+1 (650) 412-9000',
        address: '450 Mission St, San Francisco, CA',
        ownerMemberId: salesMemberId,
      },
      {
        organizationId,
        name: 'Meridian Logistics Group',
        industry: 'Supply Chain',
        website: 'https://meridianlogistics.example',
        email: 'ops@meridianlogistics.example',
        phone: '+1 (312) 774-2100',
        address: '200 W Madison St, Chicago, IL',
        ownerMemberId: salesMemberId,
      },
      {
        organizationId,
        name: 'Helios FinTech Labs',
        industry: 'Financial Services',
        website: 'https://heliosfintech.example',
        email: 'partnerships@heliosfintech.example',
        phone: '+1 (212) 509-1180',
        address: '88 Pine St, New York, NY',
        ownerMemberId: ownerMemberId,
      },
    ])
    .returning();

  const contactRows = await db
    .insert(contacts)
    .values([
      {
        organizationId,
        fullName: 'Clara Sterling',
        email: 'c.sterling@vanguardcloud.example',
        phone: '+1 (650) 412-9012',
        companyId: companiesRows[0]?.id ?? null,
        companyName: 'Vanguard Cloud Systems',
        jobTitle: 'VP of Platform Operations',
        status: 'active',
        tags: 'Enterprise, Decision Maker',
        notes: 'Evaluating multi-region workspace rollout for Q1.',
        ownerMemberId: salesMemberId,
      },
      {
        organizationId,
        fullName: 'Julian Brooks',
        email: 'j.brooks@meridianlogistics.example',
        phone: '+1 (312) 774-2144',
        companyId: companiesRows[1]?.id ?? null,
        companyName: 'Meridian Logistics Group',
        jobTitle: 'Head of Revenue Systems',
        status: 'active',
        tags: 'Mid-Market, Expansion',
        notes: 'Requested security compliance documentation.',
        ownerMemberId: salesMemberId,
      },
      {
        organizationId,
        fullName: 'Nadia Patel',
        email: 'nadia@heliosfintech.example',
        phone: '+1 (212) 509-1195',
        companyId: companiesRows[2]?.id ?? null,
        companyName: 'Helios FinTech Labs',
        jobTitle: 'Chief Operating Officer',
        status: 'active',
        tags: 'FinTech, Priority',
        notes: 'Interested in automated HR attendance & CRM sync.',
        ownerMemberId: ownerMemberId,
      },
    ])
    .returning();

  await db.insert(leads).values([
    {
      organizationId,
      fullName: 'Devon Mercer',
      email: 'd.mercer@northstarbio.example',
      phone: '+1 (617) 330-8812',
      companyName: 'Northstar BioLabs',
      source: 'Website',
      status: 'Qualified',
      priority: 'High',
      estimatedValue: 48000,
      score: 86,
      followUpDate: '2026-12-18',
      notes: 'Completed discovery call; needs 120 employee seats.',
      ownerMemberId: salesMemberId,
    },
    {
      organizationId,
      fullName: 'Sora Takahashi',
      email: 'sora@kurodarobotics.example',
      phone: '+81 3-5555-0192',
      companyName: 'Kuroda Robotics',
      source: 'Referral',
      status: 'Contacted',
      priority: 'High',
      estimatedValue: 74000,
      score: 79,
      followUpDate: '2026-12-20',
      notes: 'Referred by Vanguard Cloud Systems CTO.',
      ownerMemberId: salesMemberId,
    },
    {
      organizationId,
      fullName: 'Liam O’Connor',
      email: 'liam@celticretail.example',
      phone: '+353 1 654 9021',
      companyName: 'Celtic Retail Group',
      source: 'Email Campaign',
      status: 'New',
      priority: 'Medium',
      estimatedValue: 22500,
      score: 62,
      followUpDate: '2026-12-22',
      notes: 'Downloaded enterprise CRM architecture brief.',
      ownerMemberId: ownerMemberId,
    },
  ]);

  const dealRows = await db
    .insert(deals)
    .values([
      {
        organizationId,
        title: 'Vanguard Enterprise CRM Rollout',
        contactId: contactRows[0]?.id ?? null,
        contactName: 'Clara Sterling',
        companyName: 'Vanguard Cloud Systems',
        value: 96000,
        stage: 'Negotiation',
        probability: 75,
        closingDate: '2026-12-28',
        status: 'open',
        notes: 'MSA redlines reviewed; final procurement sign-off pending.',
        ownerMemberId: salesMemberId,
      },
      {
        organizationId,
        title: 'Meridian Workforce & Sales Suite',
        contactId: contactRows[1]?.id ?? null,
        contactName: 'Julian Brooks',
        companyName: 'Meridian Logistics Group',
        value: 54000,
        stage: 'Proposal Sent',
        probability: 55,
        closingDate: '2027-01-12',
        status: 'open',
        notes: 'Sent annual Pro plan proposal with custom onboarding.',
        ownerMemberId: salesMemberId,
      },
      {
        organizationId,
        title: 'Helios FinTech Core Operations',
        contactId: contactRows[2]?.id ?? null,
        contactName: 'Nadia Patel',
        companyName: 'Helios FinTech Labs',
        value: 120000,
        stage: 'Won',
        probability: 100,
        closingDate: '2026-12-05',
        status: 'won',
        notes: 'Annual contract signed and provisioned.',
        ownerMemberId: ownerMemberId,
      },
      {
        organizationId,
        title: 'Atlas Maritime Fleet CRM',
        contactName: 'Henrik Lindqvist',
        companyName: 'Atlas Maritime',
        value: 38000,
        stage: 'Qualified',
        probability: 40,
        closingDate: '2027-01-25',
        status: 'open',
        notes: 'Technical architecture walkthrough scheduled.',
        ownerMemberId: ownerMemberId,
      },
    ])
    .returning();

  const projectRows = await db
    .insert(projects)
    .values([
      {
        organizationId,
        name: 'Q4 Enterprise Onboarding Acceleration',
        description: 'Standardize customer deployment playbooks and automated handoffs.',
        managerMemberId: opsMemberId,
        status: 'Active',
        startDate: '2026-11-01',
        deadline: '2026-12-30',
        budget: 45000,
        progress: 72,
      },
      {
        organizationId,
        name: 'Regional Attendance Policy Harmonization',
        description: 'Configure shift rules, overtime thresholds, and leave accruals across offices.',
        managerMemberId: ownerMemberId,
        status: 'Active',
        startDate: '2026-11-15',
        deadline: '2027-01-15',
        budget: 18000,
        progress: 48,
      },
    ])
    .returning();

  await db.insert(tasks).values([
    {
      organizationId,
      title: 'Finalize Vanguard Cloud MSA pricing schedule',
      description: 'Confirm seat tiers and SLA addendum with legal team.',
      status: 'In Progress',
      priority: 'High',
      startDate: '2026-12-10',
      dueDate: '2026-12-18',
      assigneeMemberId: salesMemberId,
      projectId: projectRows[0]?.id ?? null,
      contactId: contactRows[0]?.id ?? null,
      dealId: dealRows[0]?.id ?? null,
    },
    {
      organizationId,
      title: 'Prepare Meridian Logistics security questionnaire',
      description: 'Attach SOC2 controls summary and data isolation overview.',
      status: 'To Do',
      priority: 'High',
      startDate: '2026-12-14',
      dueDate: '2026-12-19',
      assigneeMemberId: opsMemberId,
      projectId: projectRows[0]?.id ?? null,
      contactId: contactRows[1]?.id ?? null,
      dealId: dealRows[1]?.id ?? null,
    },
    {
      organizationId,
      title: 'Audit December overtime & attendance approvals',
      description: 'Review late arrival flags and pending manager sign-offs.',
      status: 'Under Review',
      priority: 'Medium',
      startDate: '2026-12-12',
      dueDate: '2026-12-21',
      assigneeMemberId: ownerMemberId,
      projectId: projectRows[1]?.id ?? null,
    },
    {
      organizationId,
      title: 'Deliver Helios FinTech kickoff workshop',
      description: 'Train team leads on pipeline Kanban and attendance check-in.',
      status: 'Completed',
      priority: 'Medium',
      startDate: '2026-12-06',
      dueDate: '2026-12-11',
      assigneeMemberId: salesMemberId,
      projectId: projectRows[0]?.id ?? null,
      dealId: dealRows[2]?.id ?? null,
    },
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const nineAm = new Date(`${today}T09:04:00.000Z`);
  const nineTwenty = new Date(`${today}T09:22:00.000Z`);

  await db.insert(attendance).values([
    {
      organizationId,
      memberId: salesMemberId,
      date: today,
      checkInAt: nineAm,
      status: 'present',
      location: 'San Francisco HQ',
      breakMinutes: 0,
      workMinutes: 0,
      overtimeMinutes: 0,
      approved: true,
    },
    {
      organizationId,
      memberId: opsMemberId,
      date: today,
      checkInAt: nineTwenty,
      status: 'late',
      location: 'Remote — Engineering',
      breakMinutes: 0,
      workMinutes: 0,
      overtimeMinutes: 0,
      notes: 'Transit delay',
      approved: true,
    },
  ]);

  await db.insert(leaveRequests).values([
    {
      organizationId,
      memberId: salesMemberId,
      leaveType: 'Annual Leave',
      startDate: '2026-12-24',
      endDate: '2026-12-26',
      daysCount: 3,
      reason: 'Year-end family travel',
      status: 'pending',
    },
    {
      organizationId,
      memberId: opsMemberId,
      leaveType: 'Casual Leave',
      startDate: '2026-12-08',
      endDate: '2026-12-08',
      daysCount: 1,
      reason: 'Personal appointment',
      status: 'approved',
      reviewerMemberId: ownerMemberId,
      reviewNotes: 'Approved — coverage arranged.',
    },
  ]);

  await db.insert(events).values([
    {
      organizationId,
      title: 'Vanguard Executive Contract Review',
      category: 'Client Call',
      startTime: `${today}T15:00`,
      endTime: `${today}T16:00`,
      location: 'Virtual Conference Room A',
      meetingLink: 'https://meet.example/vanguard-review',
      description: 'Final walkthrough of commercial terms with Clara Sterling.',
      participants: 'Clara Sterling, Elena Vance',
      organizerMemberId: salesMemberId,
    },
    {
      organizationId,
      title: 'Weekly Revenue & HR Operations Sync',
      category: 'Internal Sync',
      startTime: `${today}T17:30`,
      endTime: `${today}T18:15`,
      location: 'Boardroom 2',
      description: 'Pipeline velocity check and attendance policy review.',
      participants: 'Elena Vance, Marcus Chen',
      organizerMemberId: ownerMemberId,
    },
  ]);

  await db.insert(emailLogs).values([
    {
      organizationId,
      recipientEmail: 'c.sterling@vanguardcloud.example',
      recipientName: 'Clara Sterling',
      subject: 'Updated MSA & Enterprise Onboarding Schedule',
      body: 'Hi Clara, attached is the updated commercial schedule for your 250-seat rollout.',
      templateName: 'Enterprise Proposal Follow-Up',
      contactId: contactRows[0]?.id ?? null,
      senderMemberId: salesMemberId,
      status: 'sent',
    },
    {
      organizationId,
      recipientEmail: 'nadia@heliosfintech.example',
      recipientName: 'Nadia Patel',
      subject: 'Welcome to Aetheris CRM — Kickoff Confirmed',
      body: 'Hi Nadia, your dedicated workspace environment is live and ready for team onboarding.',
      templateName: 'Customer Welcome',
      contactId: contactRows[2]?.id ?? null,
      senderMemberId: ownerMemberId,
      status: 'sent',
    },
  ]);

  await db.insert(documents).values([
    {
      organizationId,
      title: 'Vanguard Cloud — Enterprise MSA Draft.pdf',
      category: 'Deal Contracts',
      fileType: 'PDF',
      fileSizeKb: 1420,
      relatedEntity: 'Deal: Vanguard Enterprise CRM Rollout',
      uploadedByMemberId: salesMemberId,
      notes: 'Redlined version v3 ready for signature.',
    },
    {
      organizationId,
      title: 'Employee Handbook & Attendance Policy 2026.pdf',
      category: 'HR Policies',
      fileType: 'PDF',
      fileSizeKb: 890,
      relatedEntity: 'Department: People & Operations',
      uploadedByMemberId: ownerMemberId,
      notes: 'Includes grace period and overtime rules.',
    },
    {
      organizationId,
      title: 'Q4 Revenue Forecast & Pipeline Deck.xlsx',
      category: 'Sales Reports',
      fileType: 'XLSX',
      fileSizeKb: 540,
      relatedEntity: 'Sales & Revenue',
      uploadedByMemberId: salesMemberId,
      notes: 'Board presentation financial model.',
    },
  ]);

  await db.insert(automationRules).values([
    {
      organizationId,
      name: 'New Lead Instant Alert',
      triggerEvent: 'lead.created',
      actionType: 'notify_owner',
      isActive: true,
      executionsCount: 14,
    },
    {
      organizationId,
      name: 'Lead Conversion Deal Sync',
      triggerEvent: 'lead.converted',
      actionType: 'create_contact_and_deal',
      isActive: true,
      executionsCount: 6,
    },
    {
      organizationId,
      name: 'Late Check-In HR Alert',
      triggerEvent: 'attendance.late',
      actionType: 'notify_managers',
      isActive: true,
      executionsCount: 3,
    },
    {
      organizationId,
      name: 'Leave Request Approval Routing',
      triggerEvent: 'leave.requested',
      actionType: 'notify_managers',
      isActive: true,
      executionsCount: 9,
    },
  ]);

  await db.insert(notifications).values([
    {
      organizationId,
      recipientMemberId: ownerMemberId,
      type: 'leave_request',
      title: 'Pending Leave Request',
      message: 'Elena Vance requested 3 days of Annual Leave (Dec 24 – Dec 26).',
      isRead: false,
    },
    {
      organizationId,
      recipientMemberId: ownerMemberId,
      type: 'deal_update',
      title: 'Deal Advanced to Negotiation',
      message: 'Vanguard Enterprise CRM Rollout ($96,000) reached 75% win probability.',
      isRead: false,
    },
    {
      organizationId,
      recipientMemberId: ownerMemberId,
      type: 'attendance_late',
      title: 'Late Arrival Logged',
      message: 'Marcus Chen checked in at 09:22 UTC (after grace window).',
      isRead: true,
    },
  ]);

  const planPrices: Record<string, number> = {
    free: 0,
    pro: billingCycle === 'annual' ? 7900 : 9900,
    enterprise: billingCycle === 'annual' ? 24900 : 29900,
  };
  const amountCents = planPrices[planTier] ?? 9900;

  await db.insert(subscriptions).values({
    organizationId,
    planTier,
    billingCycle,
    amountCents,
    status: 'active',
    nextBillingDate: '2027-01-14',
  });

  if (amountCents > 0) {
    await db.insert(payments).values({
      organizationId,
      amountCents,
      currency: 'USD',
      status: 'paid',
      invoiceNumber: `INV-${organizationId}-202612`,
      planTier,
    });
  }

  void opsDeptId;
  void AVATAR_FOUNDER;
}
