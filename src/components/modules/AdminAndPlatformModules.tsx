import React, { useEffect, useState } from 'react';
import {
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
  Check,
  CheckCheck,
  CreditCard,
  DollarSign,
  Download,
  Globe,
  KeyRound,
  Layers,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Users,
  Workflow,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv, formatCurrency } from '../../lib/exportCsv.ts';
import type {
  MemberDTO,
  OrganizationDTO,
  OrgRole,
  PlatformPlanDTO,
  ProfileDTO,
  RolePermissionDTO,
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
  };
  planDistribution: Array<{ tier: string; count: number }>;
  organizations: Array<{
    id: number;
    name: string;
    industry: string;
    country: string;
    planTier: string;
    billingCycle: string;
    status: string;
    ownerName: string;
    ownerEmail: string;
    memberCount: number;
    nextBillingDate: string | null;
    createdAt: string;
  }>;
  users: Array<{
    id: number;
    fullName: string;
    email: string;
    phone: string | null;
    isSuperAdmin: boolean;
    createdAt: string;
  }>;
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
  | 'purchases'
  | 'companies'
  | 'plans'
  | 'users'
  | 'support';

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
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Support ticket form
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketPriority, setTicketPriority] = useState('Normal');
  const [ticketMsg, setTicketMsg] = useState('');

  // Profile & Change Password form
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [twoFactor, setTwoFactor] = useState(profile.twoFactorEnabled);
  const [profileSaved, setProfileSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaved, setPasswordSaved] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Super Admin Control Center
  const [superTab, setSuperTab] = useState<SuperAdminTab>('overview');
  const [platformData, setPlatformData] = useState<PlatformOverviewPayload | null>(null);
  const [planEdits, setPlanEdits] = useState<Record<string, PlatformPlanDTO>>({});
  const [savingPlanTier, setSavingPlanTier] = useState<string | null>(null);
  const [planSavedTier, setPlanSavedTier] = useState<string | null>(null);
  const [confirmDeleteOrgId, setConfirmDeleteOrgId] = useState<number | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<number | null>(null);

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

  const handleChangePlan = async (planTier: 'free' | 'pro' | 'enterprise') => {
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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          twoFactorEnabled: twoFactor,
        }),
      });
      if (!res.ok) throw new Error('Failed to save profile.');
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
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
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
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete user failed.');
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
      setTimeout(() => setPlanSavedTier(null), 2500);
      await loadPlatformData();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Plan save failed.');
    } finally {
      setSavingPlanTier(null);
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
                      Role: <span className="capitalize">{inv.role.replace('_', ' ')}</span> · Token:{' '}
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
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Role-Based Access Control Matrix
              </h3>
            </div>
            <div className="flex flex-wrap p-1 rounded-lg bg-slate-100 border border-slate-200 text-xs gap-1">
              {(
                ['owner', 'admin', 'hr', 'supervisor', 'team_leader', 'manager', 'sales_rep', 'employee'] as OrgRole[]
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPermRole(r)}
                  className={`px-2.5 py-1 rounded capitalize ${
                    permRole === r
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r.replace('_', ' ')}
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
                {rolePerms.map((p) => (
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
                ))}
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
                  onClick={() =>
                    handleChangePlan(p.tier as 'free' | 'pro' | 'enterprise')
                  }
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

  // USER PROFILE + SELF-SERVICE PASSWORD CHANGE (ALL ROLES)
  if (section === 'profile') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 p-6 rounded-xl bg-white border border-slate-200 space-y-4 text-xs shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center text-sm font-bold text-emerald-700">
                  {profile.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {profile.fullName}
                </h2>
                <p className="text-slate-500">{profile.email}</p>
                {currentMember && (
                  <p className="text-[11px] font-medium text-emerald-700 capitalize mt-0.5">
                    Role: {currentMember.role.replace('_', ' ')} · {currentMember.jobTitle}
                  </p>
                )}
              </div>
            </div>
            {profileSaved && (
              <span className="text-emerald-700 font-medium flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Updated
              </span>
            )}
          </div>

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

          <div className="pt-2">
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

        {/* Change Password Card for HR, Supervisor, Team Leader, Employee, Admin */}
        <form
          onSubmit={handleChangeOwnPassword}
          className="lg:col-span-6 p-6 rounded-xl bg-white border border-slate-200 space-y-4 text-xs shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-600" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Change Login Password
              </h3>
            </div>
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

  // PRIVATE SUPER ADMIN CONTROL CENTER (STANDALONE PLATFORM PORTAL)
  const navTabs: Array<{ id: SuperAdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Globe },
    { id: 'purchases', label: 'Purchase Ledger', icon: Receipt },
    { id: 'companies', label: 'Companies', icon: Building2 },
    { id: 'plans', label: 'Website Plans', icon: Sliders },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'support', label: 'Tickets & Logs', icon: MessageSquare },
  ];

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Globe className="w-3.5 h-3.5" />
            <span>Private Owner Platform Portal</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Platform Super Admin Control Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete website governance: plan pricing, customer purchases, registered companies, users, and support tickets
          </p>
        </div>

        <button
          type="button"
          onClick={loadPlatformData}
          className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5 shadow-xs"
        >
          <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
          <span>Refresh Live Data</span>
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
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
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {!platformData ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW */}
          {superTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Monthly Recurring Revenue</span>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                      <DollarSign className="w-4 h-4 text-emerald-600" />
                    </div>
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-700">
                    ${platformData.stats.mrr.toLocaleString()}
                  </div>
                  <div className="font-mono-num text-xs text-slate-500">
                    ARR ${platformData.stats.arr.toLocaleString()} · Collected $
                    {platformData.stats.totalRevenueCollected.toLocaleString()}
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Registered Companies</span>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                      <Building2 className="w-4 h-4 text-emerald-600" />
                    </div>
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.totalCompanies}
                  </div>
                  <div className="text-xs text-emerald-700">
                    {platformData.stats.activeCompanies} active workspaces
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Plan Purchases</span>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                    </div>
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.totalPurchases}
                  </div>
                  <div className="text-xs text-slate-500">
                    {platformData.stats.totalSubscriptions} total subscription records
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Registered Users</span>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                      <Users className="w-4 h-4 text-emerald-600" />
                    </div>
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900">
                    {platformData.stats.totalUsers}
                  </div>
                  <div className="text-xs text-slate-500">
                    {platformData.stats.totalMemberships} employee seats active
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
                    Companies by Plan Tier
                  </h3>
                  <div className="h-56">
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
                          }}
                        />
                        <Bar dataKey="count" fill="#16a34a" radius={[4, 4, 0, 0]} name="Companies" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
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
                      View full ledger
                    </button>
                  </div>
                  {platformData.purchases.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">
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

          {/* TAB 2: PURCHASE LEDGER */}
          {superTab === 'purchases' && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Plan Purchase &amp; Payment History ({platformData.purchases.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Full record of who purchased each subscription, their company, invoice ID, and exact purchase timestamp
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
                      <th className="py-3 px-4 font-medium">Buyer Name &amp; Email</th>
                      <th className="py-3 px-4 font-medium">Company</th>
                      <th className="py-3 px-4 font-medium">Plan &amp; Cycle</th>
                      <th className="py-3 px-4 font-medium">Invoice #</th>
                      <th className="py-3 px-4 font-medium">Amount</th>
                      <th className="py-3 px-4 font-medium text-right">Purchase Date &amp; Time</th>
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
                            <div className="text-slate-500">{p.buyerEmail}</div>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-800">{p.companyName}</td>
                          <td className="py-3 px-4 capitalize text-emerald-700 font-medium">
                            {p.planTier} · {p.billingCycle}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-600">
                            {p.invoiceNumber}
                          </td>
                          <td className="py-3 px-4 font-mono-num font-bold text-emerald-700">
                            {formatCurrency(Math.round(p.amountCents / 100), p.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num text-slate-500">
                            {new Date(p.paidAt).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: COMPANIES CONTROL */}
          {superTab === 'companies' && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 font-display text-sm font-semibold text-slate-900">
                All Registered Tenant Companies ({platformData.organizations.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-3 px-4 font-medium">Company</th>
                      <th className="py-3 px-4 font-medium">Owner / Main Admin</th>
                      <th className="py-3 px-4 font-medium">Seats</th>
                      <th className="py-3 px-4 font-medium">Plan Tier</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {platformData.organizations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No tenant companies registered yet.
                        </td>
                      </tr>
                    ) : (
                      platformData.organizations.map((org) => (
                        <tr key={org.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{org.name}</div>
                            <div className="text-slate-500">
                              {org.industry} · {org.country}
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
                              <option value="free">Free</option>
                              <option value="pro">Pro</option>
                              <option value="enterprise">Enterprise</option>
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

          {/* TAB 4: WEBSITE PLANS & PRICING EDITOR */}
          {superTab === 'plans' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                Changes saved here update the public website pricing plans and company billing upgrades immediately.
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {(['free', 'pro', 'enterprise'] as const).map((tier) => {
                  const p = planEdits[tier];
                  if (!p) return null;
                  return (
                    <div
                      key={tier}
                      className="p-5 rounded-xl bg-white border border-slate-200 space-y-3.5 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                        <span className="font-display text-sm font-bold text-slate-900 uppercase">
                          {tier} Tier
                        </span>
                        {planSavedTier === tier && (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Saved
                          </span>
                        )}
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

          {/* TAB 5: PLATFORM USERS */}
          {superTab === 'users' && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 font-display text-sm font-semibold text-slate-900">
                Registered Platform Users ({platformData.users?.length ?? 0})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-3 px-4 font-medium">Full Name</th>
                      <th className="py-3 px-4 font-medium">Email</th>
                      <th className="py-3 px-4 font-medium">Platform Role</th>
                      <th className="py-3 px-4 font-medium">Joined</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(platformData.users ?? []).map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900">{u.fullName}</td>
                        <td className="py-3 px-4 text-slate-600">{u.email}</td>
                        <td className="py-3 px-4">
                          <span
                            className={
                              u.isSuperAdmin
                                ? 'text-emerald-700 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            {u.isSuperAdmin ? 'Platform Super Admin' : 'Workspace User'}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-slate-500">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!u.isSuperAdmin && (
                            confirmDeleteUserId === u.id ? (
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
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: TICKETS & AUDIT LOGS */}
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
                      <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
