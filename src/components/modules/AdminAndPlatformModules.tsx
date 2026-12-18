import React, { useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCheck,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  TrendingUp,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv, formatCurrency } from '../../lib/exportCsv.ts';
import {
  formatRoleLabel,
  WEEKDAY_NAMES,
  type MemberDTO,
  type OrganizationDTO,
  type OrgRole,
  type PlatformPlanDTO,
  type ProfileDTO,
  type RolePermissionDTO,
} from '../../shared/types.ts';
import type { OverviewPayload } from './DashboardView.tsx';

interface NotificationRecord {
  id: number;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface AutomationRecord {
  id: number;
  name: string;
  triggerEvent: string;
  actionType: string;
  isActive: boolean;
  executionsCount: number;
}

interface InvitationRecord {
  id: number;
  email: string;
  fullName: string | null;
  role: string;
  jobTitle: string;
  token: string;
  status: string;
  expiresAt: string;
}

interface PaymentRecord {
  id: number;
  amountCents: number;
  currency: string;
  status: string;
  invoiceNumber: string;
  planTier: string;
  paidAt: string;
}

interface SupportTicketRecord {
  id: number;
  subject: string;
  priority: string;
  status: string;
  message: string;
  createdAt: string;
}

interface VisitorAnalyticsPayload {
  totalVisits: number;
  uniqueVisitors: number;
  todayVisits: number;
  todayUnique: number;
  topPages: Array<{ path: string; visits: number; uniqueVisitors: number }>;
  dailyTrend: Array<{ date: string; visits: number; uniqueVisitors: number }>;
  recentVisits: Array<{
    id: number;
    date: string;
    path: string;
    visitorId: string;
    userEmail: string | null;
    visitedAt: string;
  }>;
  bufferedPending: number;
}

interface PlatformOrgItem {
  id: number;
  name: string;
  industry: string;
  country: string;
  website: string | null;
  planTier: string;
  billingCycle: string;
  status: string;
  attendanceStartTime: string;
  attendanceEndTime: string;
  graceMinutes: number;
  weekendDays?: string;
  ownerName: string;
  ownerEmail: string;
  memberCount: number;
  nextBillingDate: string | null;
  createdAt: string;
}

interface PlatformUserItem {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isSuperAdmin: boolean;
  hasPassword?: boolean;
  savedPassword?: string | null;
  workspaces?: Array<{ orgName: string; role: string }>;
  createdAt: string;
}

interface ResetCodeItem {
  id: number;
  email: string;
  code: string;
  expiresAt: string;
  createdAt: string;
}

interface PlatformOverviewPayload {
  stats: {
    totalCompanies: number;
    activeCompanies: number;
    totalUsers: number;
    totalMemberships: number;
    totalSubscriptions: number;
    totalPurchases: number;
    totalRevenueCollected: number;
    mrr: number;
    arr: number;
    trialAccounts: number;
    cancelledSubscriptions: number;
    totalVisits: number;
    uniqueVisitors: number;
    todayVisits: number;
    todayUnique: number;
    openTickets: number;
    pendingResetCodes: number;
  };
  visitorAnalytics: VisitorAnalyticsPayload;
  planDistribution: Array<{ tier: string; name?: string; count: number }>;
  organizations: PlatformOrgItem[];
  users: PlatformUserItem[];
  purchases: Array<{
    id: number;
    organizationId: number;
    companyName: string;
    buyerName: string;
    buyerEmail: string;
    planTier: string;
    billingCycle: string;
    amountCents: number;
    currency: string;
    status: string;
    invoiceNumber: string;
    paidAt: string;
  }>;
  plans: PlatformPlanDTO[];
  tickets: Array<{
    id: number;
    subject: string;
    priority: string;
    status: string;
    message: string;
    companyName?: string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: number;
    action: string;
    actorEmail: string | null;
    details: string | null;
    createdAt: string;
  }>;
  resetCodes: ResetCodeItem[];
}

interface AdminPlatformModulesProps {
  section:
    | 'reports'
    | 'notifications'
    | 'automations'
    | 'permissions'
    | 'billing'
    | 'settings'
    | 'profile'
    | 'platform_admin';
  profile: ProfileDTO;
  organization?: OrganizationDTO | null;
  currentMember: MemberDTO | null;
  overview: OverviewPayload | null;
  notifications: NotificationRecord[];
  automations: AutomationRecord[];
  permissions: RolePermissionDTO[];
  invitations: InvitationRecord[];
  payments: PaymentRecord[];
  tickets: SupportTicketRecord[];
  leads: Array<{ source: string; estimatedValue: number; status: string }>;
  deals: Array<{ title: string; stage: string; value: number; status: string }>;
  onSignOut: () => void;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

type SuperAdminTab =
  | 'overview'
  | 'visitors'
  | 'companies'
  | 'users'
  | 'plans'
  | 'purchases'
  | 'support';

const ROLE_ORDER: OrgRole[] = [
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

function parseWeekends(raw?: string | null): string[] {
  if (!raw) return ['Sat', 'Sun'];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((d) => (WEEKDAY_NAMES as readonly string[]).includes(d));
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxDim = 256;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas image compression is unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 480_000) {
          reject(new Error('Compressed image is still too large. Please pick a smaller image.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminAndPlatformModules({
  section,
  profile,
  organization,
  currentMember,
  overview,
  notifications,
  automations,
  permissions,
  invitations,
  payments,
  tickets,
  leads,
  deals,
  onSignOut,
  onRefresh,
  onError,
}: AdminPlatformModulesProps) {
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [ruleName, setRuleName] = useState('');
  const [ruleTrigger, setRuleTrigger] = useState('lead.created');
  const [ruleAction, setRuleAction] = useState('notify_owner');
  const [permRole, setPermRole] = useState<OrgRole>('hr');

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    organization?.billingCycle === 'annual' ? 'annual' : 'monthly',
  );
  const [livePlans, setLivePlans] = useState<PlatformPlanDTO[]>([]);

  // Settings form
  const [orgName, setOrgName] = useState(organization?.name ?? '');
  const [orgTimezone, setOrgTimezone] = useState(organization?.timezone ?? 'UTC');
  const [orgCurrency, setOrgCurrency] = useState(organization?.currency ?? 'USD');
  const [startTime, setStartTime] = useState(organization?.attendanceStartTime ?? '09:00');
  const [endTime, setEndTime] = useState(organization?.attendanceEndTime ?? '18:00');
  const [graceMin, setGraceMin] = useState(String(organization?.graceMinutes ?? 15));
  const [breakMin, setBreakMin] = useState(String(organization?.breakMinutes ?? 60));
  const [weekendDays, setWeekendDays] = useState<string[]>(() =>
    parseWeekends(organization?.weekendDays),
  );
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    if (organization) {
      setOrgName(organization.name);
      setOrgTimezone(organization.timezone);
      setOrgCurrency(organization.currency);
      setStartTime(organization.attendanceStartTime);
      setEndTime(organization.attendanceEndTime);
      setGraceMin(String(organization.graceMinutes));
      setBreakMin(String(organization.breakMinutes));
      setWeekendDays(parseWeekends(organization.weekendDays));
    }
  }, [organization]);

  // Support ticket form
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketPriority, setTicketPriority] = useState('Normal');
  const [ticketMsg, setTicketMsg] = useState('');

  // Profile & Photo Upload & Change Password form
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [twoFactor, setTwoFactor] = useState(profile.twoFactorEnabled);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(profile.avatarUrl);
  const [avatarDirty, setAvatarDirty] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setFullName(profile.fullName);
    setPhone(profile.phone ?? '');
    setTwoFactor(profile.twoFactorEnabled);
    setAvatarPreview(profile.avatarUrl);
    setAvatarDirty(false);
  }, [profile]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaved, setPasswordSaved] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Super Admin Control Center State
  const [superTab, setSuperTab] = useState<SuperAdminTab>('overview');
  const [platformData, setPlatformData] = useState<PlatformOverviewPayload | null>(null);
  const [planEdits, setPlanEdits] = useState<Record<string, PlatformPlanDTO>>({});
  const [savingPlanTier, setSavingPlanTier] = useState<string | null>(null);
  const [planSavedTier, setPlanSavedTier] = useState<string | null>(null);
  const [confirmDeleteOrgId, setConfirmDeleteOrgId] = useState<number | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<number | null>(null);
  const [confirmDeletePlanTier, setConfirmDeletePlanTier] = useState<string | null>(null);
  const [revealedPassIds, setRevealedPassIds] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [companySearch, setCompanySearch] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Create / Edit Company Modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<PlatformOrgItem | null>(null);
  const [coName, setCoName] = useState('');
  const [coIndustry, setCoIndustry] = useState('Software & Technology');
  const [coCountry, setCoCountry] = useState('United States');
  const [coWebsite, setCoWebsite] = useState('');
  const [coPlanTier, setCoPlanTier] = useState('pro');
  const [coBillingCycle, setCoBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [coStatus, setCoStatus] = useState<'active' | 'suspended'>('active');
  const [coOwnerEmail, setCoOwnerEmail] = useState('');
  const [coStartTime, setCoStartTime] = useState('09:00');
  const [coEndTime, setCoEndTime] = useState('18:00');
  const [coGraceMin, setCoGraceMin] = useState('15');
  const [coWeekends, setCoWeekends] = useState('Sat,Sun');

  // Create / Edit User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PlatformUserItem | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');

  // Create Plan Modal
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [npTier, setNpTier] = useState('');
  const [npName, setNpName] = useState('');
  const [npAudience, setNpAudience] = useState('For specialized teams');
  const [npMonthly, setNpMonthly] = useState('149');
  const [npAnnual, setNpAnnual] = useState('119');
  const [npMaxSeats, setNpMaxSeats] = useState('150');
  const [npStorage, setNpStorage] = useState('500 GB');
  const [npFeatures, setNpFeatures] = useState('Full CRM, HR, Attendance, and Priority Support');

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 2800);
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const loadPlatformData = async () => {
    try {
      const r = await authFetch('/api/platform/overview');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Failed to load platform analytics.');
      setPlatformData(data);
      const map: Record<string, PlatformPlanDTO> = {};
      (data.plans ?? []).forEach((p: PlatformPlanDTO) => {
        map[p.tier] = { ...p };
      });
      setPlanEdits(map);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to load platform analytics.');
    }
  };

  useEffect(() => {
    if (section === 'platform_admin' && profile.isSuperAdmin) {
      loadPlatformData();
    }
  }, [section, profile.isSuperAdmin]);

  useEffect(() => {
    if (section === 'billing') {
      fetch('/api/plans')
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.plans)) setLivePlans(d.plans);
        })
        .catch(() => {});
    }
  }, [section]);

  const handleMarkAllRead = async () => {
    if (!organization) return;
    try {
      await authFetch('/api/org/notifications/read-all', { method: 'PATCH' }, organization.id);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleToggleRule = async (id: number, isActive: boolean) => {
    if (!organization) return;
    try {
      await authFetch(
        `/api/org/automations/${id}`,
        { method: 'PATCH', body: JSON.stringify({ isActive }) },
        organization.id,
      );
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to update rule.');
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization) return;
    try {
      const res = await authFetch(
        '/api/org/automations',
        {
          method: 'POST',
          body: JSON.stringify({
            name: ruleName,
            triggerEvent: ruleTrigger,
            actionType: ruleAction,
          }),
        },
        organization.id,
      );
      if (!res.ok) throw new Error('Failed to create rule.');
      setRuleName('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Create rule failed.');
    }
  };

  const handleTogglePermission = async (
    perm: RolePermissionDTO,
    field: 'canView' | 'canCreate' | 'canEdit' | 'canDelete',
  ) => {
    if (!organization) return;
    try {
      await authFetch(
        `/api/org/permissions/${perm.id}`,
        { method: 'PATCH', body: JSON.stringify({ [field]: !perm[field] }) },
        organization.id,
      );
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Permission update failed.');
    }
  };

  const handleChangePlan = async (planTier: string) => {
    if (!organization) return;
    try {
      const res = await authFetch(
        '/api/org/billing/change-plan',
        {
          method: 'POST',
          body: JSON.stringify({ planTier, billingCycle }),
        },
        organization.id,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Plan update failed.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Billing update failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization) return;
    try {
      const res = await authFetch(
        '/api/org/settings',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: orgName,
            timezone: orgTimezone,
            currency: orgCurrency,
            attendanceStartTime: startTime,
            attendanceEndTime: endTime,
            graceMinutes: Number(graceMin) || 15,
            breakMinutes: Number(breakMin) || 60,
            weekendDays: weekendDays.join(','),
          }),
        },
        organization.id,
      );
      if (!res.ok) throw new Error('Failed to update settings.');
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization) return;
    try {
      const res = await authFetch(
        '/api/org/support-tickets',
        {
          method: 'POST',
          body: JSON.stringify({
            subject: ticketSubj,
            priority: ticketPriority,
            message: ticketMsg,
          }),
        },
        organization.id,
      );
      if (!res.ok) throw new Error('Failed to submit ticket.');
      setTicketSubj('');
      setTicketMsg('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Ticket submission failed.');
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onError('Please upload a PNG, JPG, or WebP image file.');
      return;
    }
    setUploadingAvatar(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setAvatarPreview(compressed);
      setAvatarDirty(true);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body: Record<string, unknown> = {
        fullName,
        phone,
        twoFactorEnabled: twoFactor,
      };
      if (avatarDirty) {
        body.avatarUrl = avatarPreview;
      }
      const res = await authFetch('/api/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save profile.');
      setAvatarDirty(false);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Profile update failed.');
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSaved(null);
    if (newPassword.length < 6) {
      onError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      onError('New passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await authFetch('/api/me/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordSaved('Your login password has been updated securely.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setPasswordBusy(false);
    }
  };

  // --- Super Admin CRUD handlers ---
  const openCreateCompany = () => {
    setEditingCompany(null);
    setCoName('');
    setCoIndustry('Software & Technology');
    setCoCountry('United States');
    setCoWebsite('');
    setCoPlanTier('pro');
    setCoBillingCycle('monthly');
    setCoStatus('active');
    setCoOwnerEmail('');
    setCoStartTime('09:00');
    setCoEndTime('18:00');
    setCoGraceMin('15');
    setCoWeekends('Sat,Sun');
    setCompanyModalOpen(true);
  };

  const openEditCompany = (org: PlatformOrgItem) => {
    setEditingCompany(org);
    setCoName(org.name);
    setCoIndustry(org.industry);
    setCoCountry(org.country);
    setCoWebsite(org.website ?? '');
    setCoPlanTier(org.planTier);
    setCoBillingCycle(org.billingCycle === 'annual' ? 'annual' : 'monthly');
    setCoStatus(org.status === 'suspended' ? 'suspended' : 'active');
    setCoOwnerEmail(org.ownerEmail);
    setCoStartTime(org.attendanceStartTime || '09:00');
    setCoEndTime(org.attendanceEndTime || '18:00');
    setCoGraceMin(String(org.graceMinutes ?? 15));
    setCoWeekends(org.weekendDays || 'Sat,Sun');
    setCompanyModalOpen(true);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = editingCompany
        ? {
            name: coName,
            industry: coIndustry,
            country: coCountry,
            website: coWebsite,
            planTier: coPlanTier,
            billingCycle: coBillingCycle,
            status: coStatus,
            attendanceStartTime: coStartTime,
            attendanceEndTime: coEndTime,
            graceMinutes: Number(coGraceMin) || 15,
            weekendDays: coWeekends,
          }
        : {
            name: coName,
            industry: coIndustry,
            country: coCountry,
            website: coWebsite,
            planTier: coPlanTier,
            billingCycle: coBillingCycle,
            ownerEmail: coOwnerEmail,
          };

      const res = await authFetch(
        editingCompany
          ? `/api/platform/organizations/${editingCompany.id}`
          : '/api/platform/organizations',
        {
          method: editingCompany ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save company.');
      setCompanyModalOpen(false);
      flashNotice(editingCompany ? 'Company updated.' : 'Company created.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Company save failed.');
    }
  };

  const handlePlatformOrgStatus = async (
    orgId: number,
    status: 'active' | 'suspended',
  ) => {
    try {
      const res = await authFetch(`/api/platform/organizations/${orgId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Status update failed.');
      flashNotice(`Company marked ${status}.`);
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handlePlatformOrgPlan = async (orgId: number, planTier: string, billingCycleVal: string) => {
    try {
      const res = await authFetch(`/api/platform/organizations/${orgId}/plan`, {
        method: 'PATCH',
        body: JSON.stringify({ planTier, billingCycle: billingCycleVal }),
      });
      if (!res.ok) throw new Error('Failed to update organization plan.');
      flashNotice('Company plan updated.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Plan update failed.');
    }
  };

  const handlePlatformOrgDelete = async (orgId: number) => {
    try {
      const res = await authFetch(`/api/platform/organizations/${orgId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete company.');
      setConfirmDeleteOrgId(null);
      flashNotice('Company deleted.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setUName('');
    setUEmail('');
    setUPhone('');
    setUPassword('');
    setUserModalOpen(true);
  };

  const openEditUser = (u: PlatformUserItem) => {
    setEditingUser(u);
    setUName(u.fullName);
    setUEmail(u.email);
    setUPhone(u.phone ?? '');
    setUPassword('');
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(
        editingUser ? `/api/platform/users/${editingUser.id}` : '/api/platform/users',
        {
          method: editingUser ? 'PATCH' : 'POST',
          body: JSON.stringify(
            editingUser
              ? {
                  fullName: uName,
                  email: uEmail,
                  phone: uPhone,
                  newPassword: uPassword || undefined,
                }
              : {
                  fullName: uName,
                  email: uEmail,
                  phone: uPhone,
                  password: uPassword,
                },
          ),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save user account.');
      setUserModalOpen(false);
      flashNotice(editingUser ? 'User account updated.' : 'User account created.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'User save failed.');
    }
  };

  const handlePlatformUserDelete = async (userId: number) => {
    try {
      const res = await authFetch(`/api/platform/users/${userId}`, {
        method: 'DELETE',
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to delete user.');
      setConfirmDeleteUserId(null);
      flashNotice('User deleted.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete user failed.');
    }
  };

  const handleCreatePlatformPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/platform/plans', {
        method: 'POST',
        body: JSON.stringify({
          tier: npTier.trim().toLowerCase(),
          name: npName.trim(),
          audience: npAudience.trim(),
          monthlyPriceCents: (Number(npMonthly) || 0) * 100,
          annualPriceCents: (Number(npAnnual) || 0) * 100,
          maxEmployees: Number(npMaxSeats) || 50,
          storageLabel: npStorage.trim(),
          featuresSummary: npFeatures.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to create plan.');
      setCreatePlanOpen(false);
      setNpTier('');
      setNpName('');
      flashNotice('New website plan published.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Create plan failed.');
    }
  };

  const handleSavePlatformPlan = async (tier: string) => {
    const edited = planEdits[tier];
    if (!edited) return;
    setSavingPlanTier(tier);
    try {
      const res = await authFetch(`/api/platform/plans/${tier}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: edited.name,
          audience: edited.audience,
          monthlyPriceCents: edited.monthlyPriceCents,
          annualPriceCents: edited.annualPriceCents,
          maxEmployees: edited.maxEmployees,
          storageLabel: edited.storageLabel,
          featuresSummary: edited.featuresSummary,
        }),
      });
      if (!res.ok) throw new Error('Failed to update plan configuration.');
      setPlanSavedTier(tier);
      flashNotice(`Plan "${edited.name}" saved.`);
      setTimeout(() => setPlanSavedTier(null), 2500);
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Plan save failed.');
    } finally {
      setSavingPlanTier(null);
    }
  };

  const handleDeletePlatformPlan = async (tier: string) => {
    try {
      const res = await authFetch(`/api/platform/plans/${tier}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Cannot delete plan.');
      setConfirmDeletePlanTier(null);
      flashNotice('Plan removed.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete plan failed.');
    }
  };

  const handleUpdatePurchaseStatus = async (id: number, status: 'paid' | 'pending' | 'refunded') => {
    try {
      const res = await authFetch(`/api/platform/purchases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Failed to update payment status.');
      flashNotice('Purchase status updated.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Purchase update failed.');
    }
  };

  const handleDeletePurchase = async (id: number) => {
    try {
      const res = await authFetch(`/api/platform/purchases/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete purchase record.');
      flashNotice('Purchase record deleted.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handlePlatformTicketStatus = async (
    ticketId: number,
    status: 'Open' | 'In Progress' | 'Resolved',
  ) => {
    try {
      const res = await authFetch(`/api/platform/support-tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Ticket update failed.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Ticket update failed.');
    }
  };

  const handleDeleteTicket = async (ticketId: number) => {
    try {
      const res = await authFetch(`/api/platform/support-tickets/${ticketId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete ticket.');
      flashNotice('Ticket deleted.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Ticket delete failed.');
    }
  };

  const handleDeleteAuditLog = async (logId: number) => {
    try {
      const res = await authFetch(`/api/platform/audit-logs/${logId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete audit log.');
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Log delete failed.');
    }
  };

  if (section !== 'platform_admin' && section !== 'profile' && !organization) {
    return null;
  }

  // REPORTS & ANALYTICS
  if (section === 'reports') {
    const sourceMap = new Map<string, number>();
    leads.forEach((l) => {
      sourceMap.set(l.source, (sourceMap.get(l.source) ?? 0) + 1);
    });
    const leadSourceChart = Array.from(sourceMap.entries()).map(([source, count]) => ({
      source,
      count,
    }));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Business Intelligence &amp; Exports
            </h2>
            <p className="text-xs text-slate-500">
              Sales conversion, lead attribution, and operational reporting
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => downloadCsv('sales-deals-report.csv', deals)}
              className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Sales CSV</span>
            </button>
            <button
              type="button"
              onClick={() => downloadCsv('lead-attribution-report.csv', leads)}
              className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Leads CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
              Deals by Pipeline Stage
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview?.stageBreakdown ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="stage" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#0f172a',
                    }}
                  />
                  <Bar dataKey="value" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
              Lead Sources Breakdown
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leadSourceChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="source" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#0f172a',
                    }}
                  />
                  <Bar dataKey="count" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // NOTIFICATIONS
  if (section === 'notifications') {
    const visibleNotifs = notifications.filter((n) =>
      notifFilter === 'unread' ? !n.isRead : true,
    );
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex p-1 rounded-lg bg-white border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setNotifFilter('all')}
              className={`px-3 py-1 rounded ${
                notifFilter === 'all' ? 'bg-emerald-600 text-white font-medium' : 'text-slate-600'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setNotifFilter('unread')}
              className={`px-3 py-1 rounded ${
                notifFilter === 'unread' ? 'bg-emerald-600 text-white font-medium' : 'text-slate-600'
              }`}
            >
              Unread ({notifications.filter((n) => !n.isRead).length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleMarkAllRead}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-emerald-700 flex items-center gap-1.5"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All as Read</span>
          </button>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 shadow-xs">
          {visibleNotifs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No notifications in this view.
            </div>
          ) : (
            visibleNotifs.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${
                  !n.isRead ? 'bg-emerald-50/70' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      n.isRead ? 'text-slate-400' : 'text-emerald-600'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                    <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  </div>
                </div>
                <span className="font-mono-num text-[11px] text-slate-500 shrink-0">
                  {new Date(n.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // AUTOMATIONS
  if (section === 'automations') {
    return (
      <div className="space-y-5">
        <form
          onSubmit={handleCreateRule}
          className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-end gap-3 text-xs shadow-xs"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-slate-700 font-medium mb-1">Rule Name</label>
            <input
              type="text"
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="Notify team on new qualified lead"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-slate-700 font-medium mb-1">Trigger Event</label>
            <select
              value={ruleTrigger}
              onChange={(e) => setRuleTrigger(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
            >
              <option value="lead.created">lead.created</option>
              <option value="lead.converted">lead.converted</option>
              <option value="attendance.late">attendance.late</option>
              <option value="leave.requested">leave.requested</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-700 font-medium mb-1">Action</label>
            <select
              value={ruleAction}
              onChange={(e) => setRuleAction(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
            >
              <option value="notify_owner">Notify Owner</option>
              <option value="notify_managers">Notify Managers</option>
              <option value="create_contact_and_deal">Create Contact &amp; Deal</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Rule</span>
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {automations.map((rule) => (
            <div
              key={rule.id}
              className="p-5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-4 shadow-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Workflow className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-semibold text-slate-900">{rule.name}</h3>
                </div>
                <div className="font-mono-num text-[11px] text-slate-500">
                  Trigger: {rule.triggerEvent} · Action: {rule.actionType} ·{' '}
                  {rule.executionsCount} runs
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleRule(rule.id, !rule.isActive)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  rule.isActive
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500 border border-slate-200'
                }`}
              >
                {rule.isActive ? 'Active' : 'Paused'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // TEAM & PERMISSIONS
  if (section === 'permissions') {
    const rolePerms = permissions.filter((p) => p.role === permRole);
    return (
      <div className="space-y-6">
        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Team Invitations ({invitations.length})
          </h3>
          {invitations.length === 0 ? (
            <p className="text-xs text-slate-500">
              No invitations sent yet. You can directly create employees or invite them from the Employees directory.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {invitations.map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">{inv.email}</div>
                    <div className="text-slate-500">
                      Role: <span className="font-medium">{formatRoleLabel(inv.role)}</span> · Token:{' '}
                      <span className="font-mono-num text-emerald-700">{inv.token}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="capitalize text-slate-700">{inv.status}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!organization) return;
                        await authFetch(
                          `/api/org/invitations/${inv.id}`,
                          { method: 'DELETE' },
                          organization.id,
                        );
                        await onRefresh();
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-600" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Role-Based Access Control Matrix
                </h3>
                <p className="text-[11px] text-slate-500">
                  Hierarchy: Main Admin → Company Admin → HR Manager → Line Manager → Dotted Supervisor → Supervisor → Team Leader → Employee
                </p>
              </div>
            </div>
            <div className="flex flex-wrap p-1 rounded-lg bg-slate-100 border border-slate-200 text-xs gap-1">
              {ROLE_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPermRole(r)}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    permRole === r
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {formatRoleLabel(r)}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Module</th>
                  <th className="py-2.5 px-3 font-medium">View</th>
                  <th className="py-2.5 px-3 font-medium">Create</th>
                  <th className="py-2.5 px-3 font-medium">Edit</th>
                  <th className="py-2.5 px-3 font-medium">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rolePerms.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      Permissions will appear once this workspace initializes role rows.
                    </td>
                  </tr>
                ) : (
                  rolePerms.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 capitalize text-slate-900 font-medium">
                        {p.module}
                      </td>
                      {(['canView', 'canCreate', 'canEdit', 'canDelete'] as const).map(
                        (field) => (
                          <td key={field} className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={p[field]}
                              disabled={permRole === 'owner'}
                              onChange={() => handleTogglePermission(p, field)}
                              className="accent-emerald-600 cursor-pointer"
                            />
                          </td>
                        ),
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // SUBSCRIPTION & BILLING
  if (section === 'billing') {
    const fallbackPlans: PlatformPlanDTO[] = [
      {
        id: 1,
        tier: 'free',
        name: 'Starter Free',
        audience: 'For early-stage teams testing operations',
        monthlyPriceCents: 0,
        annualPriceCents: 0,
        maxEmployees: 5,
        storageLabel: '25 GB',
        featuresSummary: 'Up to 5 employees · Core CRM · Basic Attendance · 25 GB storage',
      },
      {
        id: 2,
        tier: 'pro',
        name: 'Pro Growth',
        audience: 'For growing sales & HR operations',
        monthlyPriceCents: 9900,
        annualPriceCents: 7900,
        maxEmployees: 50,
        storageLabel: '250 GB',
        featuresSummary: 'Up to 50 employees · Full Pipeline & Automations · Reports · 250 GB storage',
      },
      {
        id: 3,
        tier: 'enterprise',
        name: 'Enterprise Scale',
        audience: 'For multi-department scale & compliance',
        monthlyPriceCents: 29900,
        annualPriceCents: 24900,
        maxEmployees: 1000,
        storageLabel: '2 TB',
        featuresSummary: 'Unlimited seats · Custom RBAC · Priority support · 2 TB storage',
      },
    ];
    const displayPlans = livePlans.length > 0 ? livePlans : fallbackPlans;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Subscription &amp; Billing
            </h2>
            <p className="text-xs text-slate-500">
              Current Plan:{' '}
              <strong className="capitalize text-emerald-700">{organization?.planTier}</strong> (
              {organization?.billingCycle})
            </p>
          </div>
          <div className="flex p-1 rounded-lg bg-white border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1 rounded ${
                billingCycle === 'monthly'
                  ? 'bg-emerald-600 text-white font-medium'
                  : 'text-slate-600'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`px-3 py-1 rounded ${
                billingCycle === 'annual'
                  ? 'bg-emerald-600 text-white font-medium'
                  : 'text-slate-600'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {displayPlans.map((p) => {
            const isCurrent = organization?.planTier === p.tier;
            const priceUsd = Math.round(
              (billingCycle === 'annual' ? p.annualPriceCents : p.monthlyPriceCents) / 100,
            );
            return (
              <div
                key={p.tier}
                className={`p-5 rounded-xl border space-y-4 ${
                  isCurrent
                    ? 'bg-emerald-50/70 border-emerald-500 shadow-sm'
                    : 'bg-white border-slate-200 shadow-xs'
                }`}
              >
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">{p.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{p.audience}</p>
                </div>
                <div className="font-mono-num text-3xl font-bold text-slate-900">
                  ${priceUsd}
                  <span className="text-xs font-normal text-slate-500">/month</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{p.featuresSummary}</p>
                <button
                  type="button"
                  disabled={
                    isCurrent ||
                    (currentMember?.role !== 'owner' && currentMember?.role !== 'admin')
                  }
                  onClick={() => handleChangePlan(p.tier)}
                  className={`w-full py-2 rounded-lg text-xs font-semibold ${
                    isCurrent
                      ? 'bg-emerald-100 text-emerald-800 cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40'
                  }`}
                >
                  {isCurrent ? 'Active Plan' : 'Switch to Plan'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Payment &amp; Invoice History
            </h3>
          </div>
          {payments.length === 0 ? (
            <p className="text-xs text-slate-500">No invoices billed yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-2 px-3">Invoice</th>
                  <th className="py-2 px-3">Plan</th>
                  <th className="py-2 px-3">Amount</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="py-2.5 px-3 font-mono-num text-slate-900">
                      {pay.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-slate-700">{pay.planTier}</td>
                    <td className="py-2.5 px-3 font-mono-num text-emerald-700 font-semibold">
                      {formatCurrency(Math.round(pay.amountCents / 100), pay.currency)}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-slate-600">{pay.status}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-500">
                      {new Date(pay.paidAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // WORKSPACE SETTINGS & SUPPORT
  if (section === 'settings') {
    const toggleWeekendDay = (day: string) => {
      setWeekendDays((prev) =>
        prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
      );
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 p-6 rounded-xl bg-white border border-slate-200 space-y-4 text-xs shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Organization &amp; Attendance Rules
            </h3>
            {settingsSaved && (
              <span className="text-emerald-700 font-medium flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-medium mb-1">Company Name</label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Timezone</label>
              <select
                value={orgTimezone}
                onChange={(e) => setOrgTimezone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              >
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
                <option value="Europe/London">Europe/London</option>
                <option value="Asia/Dhaka">Asia/Dhaka</option>
                <option value="Asia/Singapore">Asia/Singapore</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Currency</label>
              <select
                value={orgCurrency}
                onChange={(e) => setOrgCurrency(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="BDT">BDT (৳)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Office Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Office End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Late Grace Period (min)</label>
              <input
                type="number"
                value={graceMin}
                onChange={(e) => setGraceMin(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Standard Break (min)</label>
              <input
                type="number"
                value={breakMin}
                onChange={(e) => setBreakMin(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-medium mb-1.5">Weekly Weekend Days</label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_NAMES.map((day) => {
                  const selected = weekendDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleWeekendDay(day)}
                      className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-400'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            Save Configuration
          </button>
        </form>

        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleSubmitTicket}
            className="p-5 rounded-xl bg-white border border-slate-200 space-y-3 text-xs shadow-xs"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Submit Support Request
            </h3>
            <input
              type="text"
              required
              value={ticketSubj}
              onChange={(e) => setTicketSubj(e.target.value)}
              placeholder="Ticket subject"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
            <select
              value={ticketPriority}
              onChange={(e) => setTicketPriority(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            >
              <option>Normal</option>
              <option>High</option>
              <option>Urgent</option>
            </select>
            <textarea
              rows={3}
              required
              value={ticketMsg}
              onChange={(e) => setTicketMsg(e.target.value)}
              placeholder="Describe your request..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              Send Support Ticket
            </button>

            {tickets.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                {tickets.slice(0, 3).map((t) => (
                  <div key={t.id} className="flex justify-between text-[11px]">
                    <span className="text-slate-700 truncate">{t.subject}</span>
                    <span className="text-emerald-700 font-medium shrink-0">{t.status}</span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // USER PROFILE + IMAGE UPLOAD + SELF-SERVICE PASSWORD CHANGE (ALL ROLES)
  if (section === 'profile') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 p-6 rounded-xl bg-white border border-slate-200 space-y-5 text-xs shadow-xs"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt={profile.fullName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover border-2 border-emerald-200 shadow-xs"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-emerald-100 border-2 border-emerald-200 flex items-center justify-center text-lg font-bold text-emerald-700">
                    {profile.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Upload profile picture"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center border-2 border-white shadow-sm"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-slate-900 truncate">
                  {profile.fullName}
                </h2>
                <p className="text-slate-500 truncate">{profile.email}</p>
                {currentMember && (
                  <p className="text-[11px] font-medium text-emerald-700 mt-0.5 truncate">
                    {formatRoleLabel(currentMember.role)} · {currentMember.jobTitle}
                    {currentMember.employeeCode ? ` · ${currentMember.employeeCode}` : ''}
                  </p>
                )}
                <div className="flex items-center gap-2 mt-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleAvatarSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-semibold text-[11px]"
                  >
                    {uploadingAvatar ? 'Processing...' : avatarPreview ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarPreview(null);
                        setAvatarDirty(true);
                      }}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 font-medium text-[11px]"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
            {profileSaved && (
              <span className="text-emerald-700 font-semibold flex items-center gap-1 shrink-0">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
          </div>

          {avatarDirty && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px]">
              Photo updated in preview — click <strong>Save Profile</strong> below to apply permanently.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-slate-700 font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={twoFactor}
                onChange={(e) => setTwoFactor(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>Enable Two-Factor Authentication Preference</span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium hover:bg-red-100"
            >
              Sign Out
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              Save Profile
            </button>
          </div>
        </form>

        <form
          onSubmit={handleChangeOwnPassword}
          className="lg:col-span-6 p-6 rounded-xl bg-white border border-slate-200 space-y-4 text-xs shadow-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <KeyRound className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Change Login Password
            </h3>
          </div>

          <p className="text-slate-500 leading-relaxed">
            Update your workspace sign-in password below. Changes apply immediately on your next login.
          </p>

          {passwordSaved && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
              {passwordSaved}
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-medium mb-1">
              Current Password (if already set)
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-medium mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-medium mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={passwordBusy}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60"
            >
              {passwordBusy ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // EXECUTIVE SUPER ADMIN CONTROL CENTER (STANDALONE PLATFORM PORTAL)
  // =========================================================================
  const navTabs: Array<{
    id: SuperAdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: Globe },
    { id: 'visitors', label: 'Live Visitors', icon: TrendingUp },
    { id: 'companies', label: 'Companies', icon: Building2 },
    {
      id: 'users',
      label: 'Users & Vault',
      icon: Lock,
      badge: platformData?.stats.pendingResetCodes || undefined,
    },
    { id: 'plans', label: 'Plans', icon: Sliders },
    { id: 'purchases', label: 'Purchases', icon: Receipt },
    {
      id: 'support',
      label: 'Tickets & Logs',
      icon: MessageSquare,
      badge: platformData?.stats.openTickets || undefined,
    },
  ];

  const filteredCompanies = (platformData?.organizations ?? []).filter((o) => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      o.name.toLowerCase().includes(q) ||
      o.ownerEmail.toLowerCase().includes(q) ||
      o.industry.toLowerCase().includes(q)
    );
  });

  const filteredUsers = (platformData?.users ?? []).filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Executive Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <Shield className="w-3.5 h-3.5" />
            <span>Aetheris Executive Platform Governance</span>
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Super Admin Command Center
          </h2>
          <p className="text-xs text-emerald-100/80 max-w-2xl">
            Full lifecycle control over tenant companies, user accounts &amp; saved password vault, active reset codes, plans, billing ledger, support queue, and live website traffic.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {statusNotice && (
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-xs font-medium text-emerald-100 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              {statusNotice}
            </span>
          )}
          <button
            type="button"
            onClick={loadPlatformData}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Live Data</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-white border border-slate-200 shadow-xs">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const active = superTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSuperTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badge ? (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {!platformData ? (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: EXECUTIVE OVERVIEW */}
          {superTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>MRR</span>
                    <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-700">
                    ${platformData.stats.mrr.toLocaleString()}
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-500">
                    ARR ${platformData.stats.arr.toLocaleString()}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Companies</span>
                    <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.totalCompanies}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-medium">
                    {platformData.stats.activeCompanies} active
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Users &amp; Seats</span>
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.totalUsers}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {platformData.stats.totalMemberships} active seats
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Total Visits</span>
                    <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.totalVisits.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-teal-700 font-medium">
                    {platformData.stats.todayVisits.toLocaleString()} today
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Unique Visitors</span>
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.uniqueVisitors.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {platformData.stats.todayUnique.toLocaleString()} today unique
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Action Items</span>
                    <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.openTickets + platformData.stats.pendingResetCodes}
                  </div>
                  <div className="text-[11px] text-amber-700 font-medium">
                    {platformData.stats.openTickets} tickets · {platformData.stats.pendingResetCodes} resets
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Website Traffic Trend (Last 14 Days)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSuperTab('visitors')}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Open visitor analytics
                    </button>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={platformData.visitorAnalytics?.dailyTrend ?? []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                        <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderColor: '#cbd5e1',
                            fontSize: '12px',
                            borderRadius: '8px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="visits"
                          stroke="#16a34a"
                          fill="#bbf7d0"
                          strokeWidth={2}
                          name="Total Visits"
                        />
                        <Area
                          type="monotone"
                          dataKey="uniqueVisitors"
                          stroke="#0d9488"
                          fill="#99f6e4"
                          strokeWidth={2}
                          name="Unique Visitors"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
                    Companies by Plan Tier
                  </h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={platformData.planDistribution ?? []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="tier" stroke="#64748b" fontSize={11} />
                        <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderColor: '#cbd5e1',
                            fontSize: '12px',
                            borderRadius: '8px',
                          }}
                        />
                        <Bar dataKey="count" fill="#16a34a" radius={[6, 6, 0, 0]} name="Companies" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Top Visited Pages
                  </h3>
                  {(platformData.visitorAnalytics?.topPages ?? []).length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      Visit counts appear here automatically as people browse.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {platformData.visitorAnalytics.topPages.slice(0, 6).map((pg) => (
                        <div key={pg.path} className="py-2 flex items-center justify-between gap-3">
                          <span className="font-mono-num text-slate-800 truncate">{pg.path}</span>
                          <span className="font-mono-num text-emerald-700 font-semibold shrink-0">
                            {pg.visits} views ({pg.uniqueVisitors} uniq)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Latest Plan Purchases
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSuperTab('purchases')}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Manage all purchases
                    </button>
                  </div>
                  {platformData.purchases.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      No paid plan purchases recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {platformData.purchases.slice(0, 5).map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {p.buyerName} · <span className="text-emerald-700">{p.companyName}</span>
                            </div>
                            <div className="text-slate-500 truncate">
                              {p.buyerEmail} · <span className="capitalize">{p.planTier}</span> ({p.billingCycle})
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono-num font-bold text-emerald-700">
                              {formatCurrency(Math.round(p.amountCents / 100), p.currency)}
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              {new Date(p.paidAt).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE WEBSITE VISITOR ANALYTICS */}
          {superTab === 'visitors' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">All-Time Visits</div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">
                    {platformData.visitorAnalytics.totalVisits.toLocaleString()}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">Unique Visitors</div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                    {platformData.visitorAnalytics.uniqueVisitors.toLocaleString()}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">Today&apos;s Visits</div>
                  <div className="font-mono-num text-2xl font-bold text-teal-700 mt-1">
                    {platformData.visitorAnalytics.todayVisits.toLocaleString()}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">Today Unique</div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                    {platformData.visitorAnalytics.todayUnique.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
                  Daily Traffic &amp; Unique Visitors
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={platformData.visitorAnalytics.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderColor: '#cbd5e1',
                          fontSize: '12px',
                        }}
                      />
                      <Area type="monotone" dataKey="visits" stroke="#16a34a" fill="#bbf7d0" strokeWidth={2} name="Visits" />
                      <Area type="monotone" dataKey="uniqueVisitors" stroke="#0d9488" fill="#99f6e4" strokeWidth={2} name="Unique" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                  <div className="p-4 border-b border-slate-200 font-display text-sm font-semibold text-slate-900">
                    Top Pages Breakdown
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Path</th>
                        <th className="py-2.5 px-4 font-medium text-right">Visits</th>
                        <th className="py-2.5 px-4 font-medium text-right">Unique</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {platformData.visitorAnalytics.topPages.map((pg) => (
                        <tr key={pg.path}>
                          <td className="py-2.5 px-4 font-mono-num text-slate-800">{pg.path}</td>
                          <td className="py-2.5 px-4 font-mono-num font-semibold text-emerald-700 text-right">
                            {pg.visits}
                          </td>
                          <td className="py-2.5 px-4 font-mono-num text-slate-600 text-right">
                            {pg.uniqueVisitors}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                  <div className="p-4 border-b border-slate-200 font-display text-sm font-semibold text-slate-900">
                    Recent Unique Visits Log
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Page</th>
                          <th className="py-2.5 px-4 font-medium">Visitor ID</th>
                          <th className="py-2.5 px-4 font-medium">Account</th>
                          <th className="py-2.5 px-4 font-medium text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {platformData.visitorAnalytics.recentVisits.map((v) => (
                          <tr key={v.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-mono-num text-slate-900">{v.path}</td>
                            <td className="py-2.5 px-4 font-mono-num text-slate-500 truncate max-w-[140px]">
                              {v.visitorId}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">
                              {v.userEmail || 'Guest'}
                            </td>
                            <td className="py-2.5 px-4 font-mono-num text-slate-500 text-right">
                              {new Date(v.visitedAt).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: COMPANIES FULL CRUD */}
          {superTab === 'companies' && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Registered Tenant Companies ({filteredCompanies.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Create, inspect, edit settings, change plans, suspend, or delete any company workspace
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    type="search"
                    value={companySearch}
                    onChange={(e) => setCompanySearch(e.target.value)}
                    placeholder="Filter companies..."
                    className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={openCreateCompany}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Company</span>
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-3 px-4 font-medium">Company</th>
                      <th className="py-3 px-4 font-medium">Owner / Main Admin</th>
                      <th className="py-3 px-4 font-medium">Seats</th>
                      <th className="py-3 px-4 font-medium">Plan</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCompanies.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No tenant companies matched your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredCompanies.map((org) => (
                        <tr key={org.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{org.name}</div>
                            <div className="text-slate-500">
                              {org.industry} · {org.country} · Weekends: {org.weekendDays || 'Sat,Sun'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-slate-900 font-medium">{org.ownerName}</div>
                            <div className="text-slate-500">{org.ownerEmail}</div>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-700">
                            {org.memberCount}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Change plan for ${org.name}`}
                              value={org.planTier}
                              onChange={(e) =>
                                handlePlatformOrgPlan(org.id, e.target.value, org.billingCycle)
                              }
                              className="px-2.5 py-1 rounded bg-slate-50 border border-slate-200 text-xs text-slate-900 capitalize"
                            >
                              {(platformData.plans ?? []).map((pl) => (
                                <option key={pl.tier} value={pl.tier}>
                                  {pl.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold capitalize ${
                                org.status === 'active' ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {org.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditCompany(org)}
                              className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handlePlatformOrgStatus(
                                  org.id,
                                  org.status === 'active' ? 'suspended' : 'active',
                                )
                              }
                              className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800"
                            >
                              {org.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                            {confirmDeleteOrgId === org.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handlePlatformOrgDelete(org.id)}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOrgId(null)}
                                  className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[11px]"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrgId(org.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600"
                                aria-label="Delete company"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: USERS, SAVED PASSWORD VAULT & RESET CODES */}
          {superTab === 'users' && (
            <div className="space-y-5">
              {/* Active 6-digit Password Reset Codes */}
              <div className="rounded-xl bg-white border border-amber-200 overflow-hidden shadow-xs">
                <div className="p-4 border-b border-amber-100 bg-amber-50/70 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-700" />
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        Active Password Reset Verification Codes ({platformData.resetCodes?.length ?? 0})
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Share a user&apos;s active 6-digit code only after verifying their identity (codes expire after 15 minutes)
                      </p>
                    </div>
                  </div>
                </div>
                {!platformData.resetCodes || platformData.resetCodes.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">
                    No active password reset requests right now.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Account Email</th>
                          <th className="py-2.5 px-4 font-medium">6-Digit Code</th>
                          <th className="py-2.5 px-4 font-medium text-right">Expires At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {platformData.resetCodes.map((rc) => (
                          <tr key={rc.id}>
                            <td className="py-2.5 px-4 font-medium text-slate-900">{rc.email}</td>
                            <td className="py-2.5 px-4">
                              <span className="inline-flex items-center gap-2 font-mono-num font-bold tracking-widest text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded">
                                {rc.code}
                                <button
                                  type="button"
                                  onClick={() => copyText(`rc-${rc.id}`, rc.code)}
                                  aria-label="Copy reset code"
                                  className="text-amber-700 hover:text-amber-900"
                                >
                                  {copiedId === `rc-${rc.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-mono-num text-slate-500 text-right">
                              {new Date(rc.expiresAt).toLocaleTimeString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Users & Saved Password Vault */}
              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      All Platform Users &amp; Saved Password Vault ({filteredUsers.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Securely inspect saved login passwords to help locked-out users, or create/edit/delete any account
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search users..."
                      className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={openCreateUser}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add User</span>
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                      <tr>
                        <th className="py-3 px-4 font-medium">User</th>
                        <th className="py-3 px-4 font-medium">Workspaces &amp; Roles</th>
                        <th className="py-3 px-4 font-medium">Saved Password</th>
                        <th className="py-3 px-4 font-medium">Joined</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => {
                        const revealed = Boolean(revealedPassIds[u.id]);
                        return (
                          <tr key={u.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                {u.avatarUrl ? (
                                  <img
                                    src={u.avatarUrl}
                                    alt={u.fullName}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {u.fullName.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div>
                                  <div className="font-semibold text-slate-900">
                                    {u.fullName}{' '}
                                    {u.isSuperAdmin && (
                                      <span className="text-[10px] font-semibold text-emerald-700 ml-1">
                                        (Owner)
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-slate-500">{u.email}</div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {u.workspaces && u.workspaces.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {u.workspaces.map((ws, idx) => (
                                    <span
                                      key={idx}
                                      className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] text-slate-700"
                                    >
                                      {ws.orgName}: {formatRoleLabel(ws.role)}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-400">No workspace yet</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {u.savedPassword ? (
                                <div className="inline-flex items-center gap-2 font-mono-num">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-900">
                                    {revealed ? u.savedPassword : '••••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedPassIds((prev) => ({
                                        ...prev,
                                        [u.id]: !prev[u.id],
                                      }))
                                    }
                                    aria-label="Toggle password visibility"
                                    className="text-slate-500 hover:text-emerald-700"
                                  >
                                    {revealed ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => copyText(`pw-${u.id}`, u.savedPassword || '')}
                                    aria-label="Copy password"
                                    className="text-slate-500 hover:text-emerald-700"
                                  >
                                    {copiedId === `pw-${u.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400">Google / Not set</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-slate-500">
                              {new Date(u.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditUser(u)}
                                className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" /> Edit
                              </button>
                              {!u.isSuperAdmin &&
                                (confirmDeleteUserId === u.id ? (
                                  <span className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handlePlatformUserDelete(u.id)}
                                      className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[11px]"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(u.id)}
                                    className="p-1.5 text-slate-400 hover:text-red-600"
                                    aria-label="Delete user"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: WEBSITE PLANS CRUD */}
          {superTab === 'plans' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
                <span>
                  Edits saved here publish immediately to the public pricing page and company billing portal (cache auto-invalidates).
                </span>
                <button
                  type="button"
                  onClick={() => setCreatePlanOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Plan</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {(platformData.plans ?? []).map((planRow) => {
                  const tier = planRow.tier;
                  const p = planEdits[tier];
                  if (!p) return null;
                  const isCore = ['free', 'pro', 'enterprise'].includes(tier);
                  return (
                    <div
                      key={tier}
                      className="p-5 rounded-xl bg-white border border-slate-200 space-y-3.5 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                        <span className="font-display text-sm font-bold text-slate-900 uppercase">
                          {tier} Tier
                        </span>
                        <div className="flex items-center gap-2">
                          {planSavedTier === tier && (
                            <span className="text-emerald-700 font-semibold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Saved
                            </span>
                          )}
                          {!isCore &&
                            (confirmDeletePlanTier === tier ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeletePlatformPlan(tier)}
                                  className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-semibold"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePlanTier(null)}
                                  className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px]"
                                >
                                  No
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlanTier(tier)}
                                className="text-slate-400 hover:text-red-600"
                                aria-label="Delete custom plan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-medium mb-1">Display Name</label>
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) =>
                            setPlanEdits((prev) => ({
                              ...prev,
                              [tier]: { ...prev[tier], name: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-medium mb-1">Target Audience</label>
                        <input
                          type="text"
                          value={p.audience}
                          onChange={(e) =>
                            setPlanEdits((prev) => ({
                              ...prev,
                              [tier]: { ...prev[tier], audience: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-700 font-medium mb-1">
                            Monthly ($ USD)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={Math.round(p.monthlyPriceCents / 100)}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [tier]: {
                                  ...prev[tier],
                                  monthlyPriceCents: (Number(e.target.value) || 0) * 100,
                                },
                              }))
                            }
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 font-medium mb-1">
                            Annual ($/mo USD)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={Math.round(p.annualPriceCents / 100)}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [tier]: {
                                  ...prev[tier],
                                  annualPriceCents: (Number(e.target.value) || 0) * 100,
                                },
                              }))
                            }
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 font-medium mb-1">Max Seats</label>
                          <input
                            type="number"
                            min={1}
                            value={p.maxEmployees}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [tier]: {
                                  ...prev[tier],
                                  maxEmployees: Number(e.target.value) || 5,
                                },
                              }))
                            }
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 font-medium mb-1">Storage</label>
                          <input
                            type="text"
                            value={p.storageLabel}
                            onChange={(e) =>
                              setPlanEdits((prev) => ({
                                ...prev,
                                [tier]: { ...prev[tier], storageLabel: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-medium mb-1">
                          Features Summary
                        </label>
                        <textarea
                          rows={3}
                          value={p.featuresSummary}
                          onChange={(e) =>
                            setPlanEdits((prev) => ({
                              ...prev,
                              [tier]: { ...prev[tier], featuresSummary: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={savingPlanTier === tier}
                        onClick={() => handleSavePlatformPlan(tier)}
                        className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                      >
                        {savingPlanTier === tier ? 'Saving...' : 'Save Plan Details'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 6: PURCHASES CRUD */}
          {superTab === 'purchases' && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Plan Purchase &amp; Payment History ({platformData.purchases.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Update payment status, remove records, or export full CSV ledger
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadCsv('platform-purchases.csv', platformData.purchases)}
                  className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Export Ledger CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-3 px-4 font-medium">Buyer &amp; Company</th>
                      <th className="py-3 px-4 font-medium">Plan &amp; Cycle</th>
                      <th className="py-3 px-4 font-medium">Invoice #</th>
                      <th className="py-3 px-4 font-medium">Amount</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Date &amp; Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {platformData.purchases.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No plan purchases yet.
                        </td>
                      </tr>
                    ) : (
                      platformData.purchases.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{p.buyerName}</div>
                            <div className="text-slate-500">
                              {p.companyName} · {p.buyerEmail}
                            </div>
                          </td>
                          <td className="py-3 px-4 capitalize text-emerald-700 font-medium">
                            {p.planTier} · {p.billingCycle}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-600">
                            {p.invoiceNumber}
                          </td>
                          <td className="py-3 px-4 font-mono-num font-bold text-emerald-700">
                            {formatCurrency(Math.round(p.amountCents / 100), p.currency)}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Purchase ${p.id} status`}
                              value={p.status}
                              onChange={(e) =>
                                handleUpdatePurchaseStatus(
                                  p.id,
                                  e.target.value as 'paid' | 'pending' | 'refunded',
                                )
                              }
                              className="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs capitalize text-slate-900"
                            >
                              <option value="paid">Paid</option>
                              <option value="pending">Pending</option>
                              <option value="refunded">Refunded</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="font-mono-num text-slate-500 mr-2">
                              {new Date(p.paidAt).toLocaleDateString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeletePurchase(p.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              aria-label="Delete purchase"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: TICKETS & AUDIT LOGS */}
          {superTab === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Platform Support Queue ({platformData.tickets?.length ?? 0})
                  </h3>
                </div>
                {!platformData.tickets || platformData.tickets.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No support tickets submitted across workspaces yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                    {platformData.tickets.map((t) => (
                      <div
                        key={t.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900 truncate">
                            {t.subject}{' '}
                            {t.companyName ? (
                              <span className="font-normal text-emerald-700">({t.companyName})</span>
                            ) : null}
                          </div>
                          <div className="text-slate-500 truncate mt-0.5">
                            Priority: {t.priority} · {t.message}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Ticket ${t.id} status`}
                            value={t.status}
                            onChange={(e) =>
                              handlePlatformTicketStatus(
                                t.id,
                                e.target.value as 'Open' | 'In Progress' | 'Resolved',
                              )
                            }
                            className="px-2.5 py-1 rounded bg-slate-50 border border-slate-200 text-xs text-slate-900"
                          >
                            <option value="Open">Open</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Resolved">Resolved</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteTicket(t.id)}
                            className="p-1 text-slate-400 hover:text-red-600"
                            aria-label="Delete ticket"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Global System Audit Logs
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
                  {(platformData.auditLogs ?? []).map((log) => (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          {log.details || log.action}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {log.actorEmail || 'System'} · {log.action}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {new Date(log.createdAt).toLocaleDateString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteAuditLog(log.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          aria-label="Delete audit log"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* CREATE / EDIT COMPANY MODAL */}
      {companyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleSaveCompany}
            className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingCompany ? `Edit ${editingCompany.name}` : 'Create Tenant Company'}
              </h3>
              <button
                type="button"
                onClick={() => setCompanyModalOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-slate-700 font-medium mb-1">Company Name *</label>
                <input
                  type="text"
                  required
                  value={coName}
                  onChange={(e) => setCoName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Industry</label>
                <input
                  type="text"
                  value={coIndustry}
                  onChange={(e) => setCoIndustry(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Country</label>
                <input
                  type="text"
                  value={coCountry}
                  onChange={(e) => setCoCountry(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Website</label>
                <input
                  type="text"
                  value={coWebsite}
                  onChange={(e) => setCoWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              {!editingCompany && (
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Owner Email (optional)</label>
                  <input
                    type="email"
                    value={coOwnerEmail}
                    onChange={(e) => setCoOwnerEmail(e.target.value)}
                    placeholder="Defaults to owner"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              )}
              <div>
                <label className="block text-slate-700 font-medium mb-1">Plan Tier</label>
                <select
                  value={coPlanTier}
                  onChange={(e) => setCoPlanTier(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  {(platformData?.plans ?? []).map((pl) => (
                    <option key={pl.tier} value={pl.tier}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Billing Cycle</label>
                <select
                  value={coBillingCycle}
                  onChange={(e) => setCoBillingCycle(e.target.value as 'monthly' | 'annual')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              {editingCompany && (
                <>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Status</label>
                    <select
                      value={coStatus}
                      onChange={(e) => setCoStatus(e.target.value as 'active' | 'suspended')}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Weekend Days</label>
                    <input
                      type="text"
                      value={coWeekends}
                      onChange={(e) => setCoWeekends(e.target.value)}
                      placeholder="Fri,Sat"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Start Time</label>
                    <input
                      type="time"
                      value={coStartTime}
                      onChange={(e) => setCoStartTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">End Time</label>
                    <input
                      type="time"
                      value={coEndTime}
                      onChange={(e) => setCoEndTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Grace Period (min)</label>
                    <input
                      type="number"
                      min={0}
                      value={coGraceMin}
                      onChange={(e) => setCoGraceMin(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCompanyModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {editingCompany ? 'Save Changes' : 'Create Company'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE / EDIT USER MODAL */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleSaveUser}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingUser ? `Edit ${editingUser.fullName}` : 'Create Platform User'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Phone</label>
                <input
                  type="text"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  {editingUser ? 'New Password (optional — leave blank to keep current)' : 'Password * (min 6 chars)'}
                </label>
                <input
                  type="text"
                  required={!editingUser}
                  minLength={editingUser ? 0 : 6}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder={editingUser ? 'Leave blank to keep existing' : 'Enter login password'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {editingUser ? 'Update Account' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE PLAN MODAL */}
      {createPlanOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreatePlatformPlan}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-3.5 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Create Custom Pricing Plan
              </h3>
              <button
                type="button"
                onClick={() => setCreatePlanOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Tier Slug *</label>
                <input
                  type="text"
                  required
                  value={npTier}
                  onChange={(e) => setNpTier(e.target.value)}
                  placeholder="business"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Display Name *</label>
                <input
                  type="text"
                  required
                  value={npName}
                  onChange={(e) => setNpName(e.target.value)}
                  placeholder="Business Plus"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-700 font-medium mb-1">Audience</label>
                <input
                  type="text"
                  value={npAudience}
                  onChange={(e) => setNpAudience(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Monthly ($)</label>
                <input
                  type="number"
                  min={0}
                  value={npMonthly}
                  onChange={(e) => setNpMonthly(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Annual ($/mo)</label>
                <input
                  type="number"
                  min={0}
                  value={npAnnual}
                  onChange={(e) => setNpAnnual(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Max Seats</label>
                <input
                  type="number"
                  min={1}
                  value={npMaxSeats}
                  onChange={(e) => setNpMaxSeats(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Storage</label>
                <input
                  type="text"
                  value={npStorage}
                  onChange={(e) => setNpStorage(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-700 font-medium mb-1">Features Summary</label>
                <textarea
                  rows={2}
                  value={npFeatures}
                  onChange={(e) => setNpFeatures(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreatePlanOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Publish Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
