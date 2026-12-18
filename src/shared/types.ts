export type OrgRole =
  | 'owner'
  | 'admin'
  | 'hr'
  | 'line_manager'
  | 'dotted_supervisor'
  | 'supervisor'
  | 'team_leader'
  | 'manager'
  | 'sales_rep'
  | 'employee';

export const HIERARCHY_ROLES: OrgRole[] = [
  'owner',
  'admin',
  'hr',
  'line_manager',
  'dotted_supervisor',
  'supervisor',
  'team_leader',
  'employee',
];

export const ALL_ASSIGNABLE_ROLES: OrgRole[] = [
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

export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: 'Main Admin',
  admin: 'Company Admin',
  hr: 'HR Manager',
  line_manager: 'Line Manager',
  dotted_supervisor: 'Dotted Supervisor',
  supervisor: 'Supervisor',
  team_leader: 'Team Leader',
  manager: 'Operations Manager',
  sales_rep: 'Sales Representative',
  employee: 'Employee',
};

export const ROLE_RANK: Record<OrgRole, number> = {
  owner: 100,
  admin: 90,
  hr: 80,
  line_manager: 70,
  dotted_supervisor: 60,
  supervisor: 50,
  manager: 50,
  team_leader: 40,
  sales_rep: 20,
  employee: 10,
};

export function getRoleRank(role: string | null | undefined): number {
  if (!role) return 0;
  return ROLE_RANK[role as OrgRole] ?? 0;
}

export function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return 'Employee';
  return ROLE_LABELS[role as OrgRole] ?? role.replace(/_/g, ' ');
}

export function canManageRole(callerRole: string, targetRole: string): boolean {
  if (callerRole === 'owner') return targetRole !== 'owner';
  return getRoleRank(callerRole) > getRoleRank(targetRole);
}

export const ATTENDANCE_REVIEW_ROLES: OrgRole[] = [
  'owner',
  'admin',
  'hr',
  'line_manager',
  'dotted_supervisor',
  'supervisor',
  'team_leader',
  'manager',
];

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export type PlanTier = 'free' | 'pro' | 'enterprise';

export interface PlatformPlanDTO {
  id: number;
  tier: string;
  name: string;
  audience: string;
  monthlyPriceCents: number;
  annualPriceCents: number;
  maxEmployees: number;
  storageLabel: string;
  featuresSummary: string;
}

export type PipelineStage =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Proposal Sent'
  | 'Negotiation'
  | 'Won'
  | 'Lost';

export const PIPELINE_STAGES: PipelineStage[] = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal Sent',
  'Negotiation',
  'Won',
  'Lost',
];

export const TASK_STATUSES = [
  'To Do',
  'In Progress',
  'Under Review',
  'Completed',
  'Cancelled',
] as const;

export const LEAD_SOURCES = [
  'Website',
  'Social Media',
  'Referral',
  'Advertisement',
  'Email Campaign',
  'Direct Contact',
  'Other',
] as const;

export const LEAD_STATUSES = [
  'New',
  'Contacted',
  'Qualified',
  'Unqualified',
  'Converted',
  'Lost',
] as const;

export const LEAVE_TYPES = [
  'Annual Leave',
  'Sick Leave',
  'Casual Leave',
  'Emergency Leave',
  'Unpaid Leave',
  'Maternity / Paternity Leave',
] as const;

export const CRM_MODULES = [
  'dashboard',
  'contacts',
  'leads',
  'pipeline',
  'deals',
  'companies',
  'employees',
  'departments',
  'attendance',
  'leaves',
  'tasks',
  'projects',
  'calendar',
  'emails',
  'documents',
  'reports',
  'automations',
  'billing',
  'settings',
] as const;

export interface ProfileDTO {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  phone: string | null;
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
}

export interface OrganizationDTO {
  id: number;
  name: string;
  slug: string;
  website: string | null;
  industry: string;
  companySize: string;
  country: string;
  address: string | null;
  timezone: string;
  dateFormat: string;
  currency: string;
  planTier: string;
  billingCycle: string;
  status: string;
  attendanceStartTime: string;
  attendanceEndTime: string;
  graceMinutes: number;
  breakMinutes: number;
  workingDays: string;
  weekendDays?: string;
}

export interface MemberDTO {
  id: number;
  organizationId: number;
  profileId: number;
  role: OrgRole;
  departmentId: number | null;
  departmentName?: string | null;
  jobTitle: string;
  employeeCode: string | null;
  managerMemberId: number | null;
  joiningDate: string | null;
  employmentStatus: string;
  annualLeaveBalance: number;
  sickLeaveBalance: number;
  casualLeaveBalance: number;
  monthlySalary?: number | null;
  salaryCurrency?: string;
  workLocation?: string | null;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  phone: string | null;
}

export interface CompanyNoticeDTO {
  id: number;
  organizationId: number;
  title: string;
  category: string;
  priority: 'Urgent' | 'Important' | 'Normal' | string;
  content: string;
  isPinned: boolean;
  postedByName: string;
  postedByRole: string;
  createdAt: string;
}

export interface CompanyPolicyDTO {
  id: number;
  organizationId: number;
  title: string;
  category: string;
  summary: string;
  content: string;
  effectiveDate: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface LateRequestDTO {
  id: number;
  organizationId: number;
  attendanceId: number;
  memberId: number;
  date: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerMemberId: number | null;
  reviewNotes: string | null;
  createdAt: string;
  employeeName?: string;
  employeeCode?: string | null;
  location?: string | null;
  jobTitle?: string;
}

export interface RolePermissionDTO {
  id: number;
  organizationId: number;
  role: OrgRole;
  module: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

