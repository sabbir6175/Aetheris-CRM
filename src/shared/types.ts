export type OrgRole =
  | 'owner'
  | 'admin'
  | 'hr'
  | 'supervisor'
  | 'team_leader'
  | 'manager'
  | 'sales_rep'
  | 'employee';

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
  fullName: string;
  email: string;
  avatarUrl: string | null;
  phone: string | null;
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
