import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  avatarUrl: text('avatar_url'),
  phone: text('phone'),
  passwordHash: text('password_hash'),
  vaultSecret: text('vault_secret'),
  isSuperAdmin: boolean('is_super_admin').notNull().default(false),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const organizations = pgTable('organizations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  website: text('website'),
  industry: text('industry').notNull().default('Technology'),
  companySize: text('company_size').notNull().default('11-50'),
  country: text('country').notNull().default('United States'),
  address: text('address'),
  timezone: text('timezone').notNull().default('UTC'),
  dateFormat: text('date_format').notNull().default('YYYY-MM-DD'),
  currency: text('currency').notNull().default('USD'),
  planTier: text('plan_tier').notNull().default('pro'),
  billingCycle: text('billing_cycle').notNull().default('monthly'),
  status: text('status').notNull().default('active'),
  attendanceStartTime: text('attendance_start_time').notNull().default('09:00'),
  attendanceEndTime: text('attendance_end_time').notNull().default('18:00'),
  graceMinutes: integer('grace_minutes').notNull().default(15),
  breakMinutes: integer('break_minutes').notNull().default(60),
  workingDays: text('working_days').notNull().default('Mon,Tue,Wed,Thu,Fri'),
  weekendDays: text('weekend_days').notNull().default('Sat,Sun'),
  ownerUid: text('owner_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  managerMemberId: integer('manager_member_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const organizationMembers = pgTable('organization_members', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull().default('employee'),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  jobTitle: text('job_title').notNull().default('Team Member'),
  employeeCode: text('employee_code'),
  managerMemberId: integer('manager_member_id'),
  joiningDate: text('joining_date'),
  employmentStatus: text('employment_status').notNull().default('active'),
  annualLeaveBalance: integer('annual_leave_balance').notNull().default(18),
  sickLeaveBalance: integer('sick_leave_balance').notNull().default(10),
  casualLeaveBalance: integer('casual_leave_balance').notNull().default(7),
  monthlySalary: integer('monthly_salary').notNull().default(0),
  salaryCurrency: text('salary_currency').notNull().default('USD'),
  workLocation: text('work_location').default('Headquarters'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invitations = pgTable('invitations', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  email: text('email').notNull(),
  fullName: text('full_name'),
  role: text('role').notNull().default('employee'),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  jobTitle: text('job_title').notNull().default('Team Member'),
  token: text('token').notNull().unique(),
  status: text('status').notNull().default('pending'),
  invitedByMemberId: integer('invited_by_member_id'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rolePermissions = pgTable('role_permissions', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  module: text('module').notNull(),
  canView: boolean('can_view').notNull().default(true),
  canCreate: boolean('can_create').notNull().default(false),
  canEdit: boolean('can_edit').notNull().default(false),
  canDelete: boolean('can_delete').notNull().default(false),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  planTier: text('plan_tier').notNull(),
  billingCycle: text('billing_cycle').notNull(),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').notNull().default('active'),
  nextBillingDate: text('next_billing_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  amountCents: integer('amount_cents').notNull(),
  currency: text('currency').notNull().default('USD'),
  status: text('status').notNull().default('paid'),
  invoiceNumber: text('invoice_number').notNull(),
  planTier: text('plan_tier').notNull().default('pro'),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
});

export const attendance = pgTable('attendance', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  memberId: integer('member_id')
    .references(() => organizationMembers.id, { onDelete: 'cascade' })
    .notNull(),
  date: text('date').notNull(),
  checkInAt: timestamp('check_in_at').notNull(),
  checkOutAt: timestamp('check_out_at'),
  status: text('status').notNull().default('present'),
  location: text('location').default('Headquarters'),
  breakMinutes: integer('break_minutes').notNull().default(0),
  workMinutes: integer('work_minutes').notNull().default(0),
  overtimeMinutes: integer('overtime_minutes').notNull().default(0),
  notes: text('notes'),
  approved: boolean('approved').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leaveRequests = pgTable('leave_requests', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  memberId: integer('member_id')
    .references(() => organizationMembers.id, { onDelete: 'cascade' })
    .notNull(),
  leaveType: text('leave_type').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  daysCount: integer('days_count').notNull().default(1),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'),
  reviewerMemberId: integer('reviewer_member_id'),
  reviewNotes: text('review_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const crmCompanies = pgTable('crm_companies', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  industry: text('industry').default('Software'),
  website: text('website'),
  email: text('email'),
  phone: text('phone'),
  address: text('address'),
  ownerMemberId: integer('owner_member_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contacts = pgTable('contacts', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  email: text('email'),
  phone: text('phone'),
  companyId: integer('company_id').references(() => crmCompanies.id, {
    onDelete: 'set null',
  }),
  companyName: text('company_name'),
  jobTitle: text('job_title'),
  address: text('address'),
  status: text('status').notNull().default('active'),
  tags: text('tags'),
  notes: text('notes'),
  ownerMemberId: integer('owner_member_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leads = pgTable('leads', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  email: text('email'),
  phone: text('phone'),
  companyName: text('company_name'),
  source: text('source').notNull().default('Website'),
  status: text('status').notNull().default('New'),
  priority: text('priority').notNull().default('Medium'),
  estimatedValue: integer('estimated_value').notNull().default(0),
  score: integer('score').notNull().default(50),
  followUpDate: text('follow_up_date'),
  notes: text('notes'),
  ownerMemberId: integer('owner_member_id'),
  convertedContactId: integer('converted_contact_id'),
  convertedDealId: integer('converted_deal_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deals = pgTable('deals', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  contactId: integer('contact_id').references(() => contacts.id, {
    onDelete: 'set null',
  }),
  contactName: text('contact_name'),
  companyName: text('company_name'),
  value: integer('value').notNull().default(0),
  stage: text('stage').notNull().default('New'),
  probability: integer('probability').notNull().default(20),
  closingDate: text('closing_date'),
  status: text('status').notNull().default('open'),
  notes: text('notes'),
  ownerMemberId: integer('owner_member_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  managerMemberId: integer('manager_member_id'),
  status: text('status').notNull().default('Active'),
  startDate: text('start_date'),
  deadline: text('deadline'),
  budget: integer('budget').notNull().default(0),
  progress: integer('progress').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tasks = pgTable('tasks', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description'),
  status: text('status').notNull().default('To Do'),
  priority: text('priority').notNull().default('Medium'),
  startDate: text('start_date'),
  dueDate: text('due_date'),
  assigneeMemberId: integer('assignee_member_id'),
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  contactId: integer('contact_id').references(() => contacts.id, {
    onDelete: 'set null',
  }),
  dealId: integer('deal_id').references(() => deals.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Meeting'),
  startTime: text('start_time').notNull(),
  endTime: text('end_time'),
  location: text('location'),
  meetingLink: text('meeting_link'),
  description: text('description'),
  participants: text('participants'),
  organizerMemberId: integer('organizer_member_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailLogs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  recipientEmail: text('recipient_email').notNull(),
  recipientName: text('recipient_name'),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  templateName: text('template_name'),
  contactId: integer('contact_id'),
  senderMemberId: integer('sender_member_id'),
  status: text('status').notNull().default('sent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('General'),
  fileType: text('file_type').notNull().default('PDF'),
  fileSizeKb: integer('file_size_kb').notNull().default(128),
  relatedEntity: text('related_entity'),
  uploadedByMemberId: integer('uploaded_by_member_id'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  recipientMemberId: integer('recipient_member_id'),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const automationRules = pgTable('automation_rules', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  triggerEvent: text('trigger_event').notNull(),
  actionType: text('action_type').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  executionsCount: integer('executions_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id'),
  actorProfileId: integer('actor_profile_id'),
  actorEmail: text('actor_email'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id'),
  createdByProfileId: integer('created_by_profile_id'),
  subject: text('subject').notNull(),
  priority: text('priority').notNull().default('Normal'),
  status: text('status').notNull().default('Open'),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const platformPlans = pgTable('platform_plans', {
  id: serial('id').primaryKey(),
  tier: text('tier').notNull().unique(),
  name: text('name').notNull(),
  audience: text('audience').notNull(),
  monthlyPriceCents: integer('monthly_price_cents').notNull(),
  annualPriceCents: integer('annual_price_cents').notNull(),
  maxEmployees: integer('max_employees').notNull().default(50),
  storageLabel: text('storage_label').notNull().default('250 GB'),
  featuresSummary: text('features_summary').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const lateRequests = pgTable('late_requests', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  attendanceId: integer('attendance_id')
    .references(() => attendance.id, { onDelete: 'cascade' })
    .notNull(),
  memberId: integer('member_id')
    .references(() => organizationMembers.id, { onDelete: 'cascade' })
    .notNull(),
  date: text('date').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'),
  reviewerMemberId: integer('reviewer_member_id'),
  reviewNotes: text('review_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  email: text('email').notNull(),
  code: text('code').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteVisitStats = pgTable('site_visit_stats', {
  id: serial('id').primaryKey(),
  date: text('date').notNull(),
  path: text('path').notNull(),
  visits: integer('visits').notNull().default(0),
  uniqueVisitors: integer('unique_visitors').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const siteVisits = pgTable('site_visits', {
  id: serial('id').primaryKey(),
  date: text('date').notNull(),
  path: text('path').notNull(),
  visitorId: text('visitor_id').notNull(),
  userEmail: text('user_email'),
  visitedAt: timestamp('visited_at').defaultNow().notNull(),
});

export const companyNotices = pgTable('company_notices', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Announcement'),
  priority: text('priority').notNull().default('Normal'),
  content: text('content').notNull(),
  isPinned: boolean('is_pinned').notNull().default(false),
  postedByName: text('posted_by_name').notNull(),
  postedByRole: text('posted_by_role').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const companyPolicies = pgTable('company_policies', {
  id: serial('id').primaryKey(),
  organizationId: integer('organization_id')
    .references(() => organizations.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('General'),
  summary: text('summary').notNull(),
  content: text('content').notNull(),
  effectiveDate: text('effective_date').notNull(),
  updatedByName: text('updated_by_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

