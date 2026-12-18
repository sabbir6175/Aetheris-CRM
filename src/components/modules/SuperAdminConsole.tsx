import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Database,
  DollarSign,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  UserCog,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../../lib/firebase.ts';
import { formatRoleLabel, type PlatformPlanDTO, type ProfileDTO } from '../../shared/types.ts';

interface SuperAdminConsoleProps {
  profile: ProfileDTO;
  onRefreshProfile: () => Promise<void>;
  onReturnToWebsite: () => void;
  onSignOut: () => void;
  onError: (msg: string) => void;
}

type AdminTab =
  | 'overview'
  | 'visitors'
  | 'companies'
  | 'users'
  | 'plans'
  | 'purchases'
  | 'support'
  | 'owner_profile';

interface PlatformStats {
  totalCompanies: number;
  activeCompanies: number;
  suspendedCompanies?: number;
  totalUsers: number;
  passwordEnabledUsers?: number;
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
}

interface CrmContentStats {
  contacts: number;
  leads: number;
  deals: number;
  totalDealValue: number;
  wonDealValue: number;
  crmCompanies: number;
  departments: number;
  projects: number;
  activeProjects: number;
  tasks: number;
  openTasks: number;
  completedTasks: number;
  events: number;
  documents: number;
  attendanceLogs: number;
  presentLogs: number;
  lateLogs: number;
  leaveRequests: number;
  pendingLeaves: number;
  companyNotices: number;
  companyPolicies: number;
  emailLogs: number;
  automations: number;
  activeAutomations: number;
  invitations: number;
  pendingInvitations: number;
  totalPayrollMonthly: number;
}

interface PlatformOrgRow {
  id: number;
  name: string;
  slug: string;
  industry: string;
  country: string;
  website: string | null;
  planTier: string;
  billingCycle: string;
  status: string;
  ownerName: string;
  ownerEmail: string;
  memberCount: number;
  nextBillingDate: string | null;
  mrr?: number;
  attendanceStartTime: string;
  attendanceEndTime: string;
  graceMinutes: number;
  weekendDays: string;
  createdAt: string;
}

interface PlatformUserRow {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
  hasPassword: boolean;
  savedPassword: string | null;
  workspaces: Array<{ orgName: string; role: string }>;
  createdAt: string;
}

interface PlatformPurchaseRow {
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
}

interface PlatformTicketRow {
  id: number;
  companyName: string;
  subject: string;
  priority: string;
  status: string;
  message: string;
  createdAt: string;
}

interface PlatformAuditRow {
  id: number;
  actorEmail: string | null;
  action: string;
  entityType: string;
  details: string | null;
  createdAt: string;
}

interface PlatformResetCodeRow {
  id: number;
  email: string;
  code: string;
  expiresAt: string;
}

interface OwnerAccountPayload {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  phone: string | null;
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
  hasPassword: boolean;
  createdAt?: string;
}

interface PlatformOverviewPayload {
  ownerAccount?: OwnerAccountPayload;
  stats: PlatformStats;
  crmContentStats?: CrmContentStats;
  roleDistribution?: Array<{ role: string; count: number }>;
  visitorAnalytics: {
    totalVisits: number;
    uniqueVisitors: number;
    todayVisits: number;
    todayUnique: number;
    dailyTrend: Array<{ date: string; visits: number; uniqueVisitors: number }>;
    topPages: Array<{ path: string; visits: number; uniqueVisitors: number }>;
    recentVisits: Array<{
      id: number;
      date: string;
      path: string;
      userEmail: string | null;
      visitorId: string;
      visitedAt: string;
    }>;
  };
  planDistribution: Array<{ tier: string; name: string; count: number; mrr?: number }>;
  organizations: PlatformOrgRow[];
  users: PlatformUserRow[];
  purchases: PlatformPurchaseRow[];
  plans: PlatformPlanDTO[];
  tickets: PlatformTicketRow[];
  auditLogs: PlatformAuditRow[];
  resetCodes: PlatformResetCodeRow[];
}

const PIE_COLORS = ['#64748b', '#059669', '#0284c7', '#d97706', '#7c3aed'];

function getPlanColor(tier: string, fallbackIndex: number): string {
  const key = tier.toLowerCase();
  if (key === 'free') return '#64748b';
  if (key === 'pro') return '#059669';
  if (key === 'enterprise') return '#0284c7';
  return PIE_COLORS[fallbackIndex % PIE_COLORS.length];
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'SA';
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat('en-US').format(n || 0);
}

function formatDateTime(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const dataUrl = canvas.toDataURL('image/webp', 0.85);
        if (dataUrl.length > 320_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SuperAdminConsole({
  profile,
  onRefreshProfile,
  onReturnToWebsite,
  onSignOut,
  onError,
}: SuperAdminConsoleProps) {
  const [data, setData] = useState<PlatformOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [trafficChartMode, setTrafficChartMode] = useState<'auto' | 'bar' | 'area'>('auto');
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & Reveals
  const [companySearch, setCompanySearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [revealedPasswords, setRevealedPasswords] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Company Modal
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<PlatformOrgRow | null>(null);
  const [orgForm, setOrgForm] = useState({
    name: '',
    industry: 'Technology',
    country: 'United States',
    website: '',
    planTier: 'pro',
    billingCycle: 'monthly',
    status: 'active',
    ownerEmail: '',
    attendanceStartTime: '09:00',
    attendanceEndTime: '18:00',
    graceMinutes: 15,
    weekendDays: 'Sat,Sun',
  });

  // User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PlatformUserRow | null>(null);
  const [userForm, setUserForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });

  // Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlatformPlanDTO | null>(null);
  const [planForm, setPlanForm] = useState({
    tier: '',
    name: '',
    audience: '',
    monthlyPrice: '0',
    annualPrice: '0',
    maxEmployees: '50',
    storageLabel: '100 GB',
    featuresSummary: '',
  });

  // Owner Profile & Password Forms
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ownerForm, setOwnerForm] = useState({
    fullName: profile.fullName,
    phone: profile.phone ?? '',
    twoFactorEnabled: profile.twoFactorEnabled,
    avatarUrl: profile.avatarUrl ?? '',
  });
  const [savingOwnerProfile, setSavingOwnerProfile] = useState(false);
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPwFields, setShowPwFields] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const fetchOverview = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      try {
        const res = await authFetch('/api/platform/overview');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load platform analytics.');
        setData(json);
        setLastSyncedAt(new Date());
      } catch (err: unknown) {
        onError(err instanceof Error ? err.message : 'Platform load failed.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onError],
  );

  useEffect(() => {
    void fetchOverview(false);
  }, [fetchOverview]);

  useEffect(() => {
    const src = data?.ownerAccount ?? profile;
    setOwnerForm({
      fullName: src.fullName,
      phone: src.phone ?? '',
      twoFactorEnabled: src.twoFactorEnabled,
      avatarUrl: src.avatarUrl ?? '',
    });
  }, [data?.ownerAccount, profile]);

  const ownerInfo = data?.ownerAccount ?? {
    ...profile,
    hasPassword: false,
  };
  const ownerHasPassword = Boolean(data?.ownerAccount?.hasPassword);

  const stats = data?.stats;
  const content = data?.crmContentStats;
  const trend = useMemo(() => data?.visitorAnalytics.dailyTrend ?? [], [data]);

  const effectiveTrafficChart: 'bar' | 'area' = useMemo(() => {
    if (trafficChartMode !== 'auto') return trafficChartMode;
    return trend.length <= 2 ? 'bar' : 'area';
  }, [trafficChartMode, trend.length]);

  const filteredOrgs = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    const list = data?.organizations ?? [];
    if (!q) return list;
    return list.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.ownerEmail.toLowerCase().includes(q) ||
        o.planTier.toLowerCase().includes(q) ||
        o.industry.toLowerCase().includes(q),
    );
  }, [data?.organizations, companySearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = data?.users ?? [];
    if (!q) return list;
    return list.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.workspaces.some((w) => w.orgName.toLowerCase().includes(q)),
    );
  }, [data?.users, userSearch]);

  const roleChartData = useMemo(
    () =>
      (data?.roleDistribution ?? []).map((r) => ({
        label: formatRoleLabel(r.role),
        count: r.count,
      })),
    [data?.roleDistribution],
  );

  const maxPageViews = useMemo(() => {
    const top = data?.visitorAnalytics.topPages ?? [];
    return Math.max(1, ...top.map((p) => p.visits));
  }, [data?.visitorAnalytics.topPages]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onError('Could not copy to clipboard.');
    }
  };

  // --- CRUD Handlers ---
  const openCreateOrg = () => {
    setEditingOrg(null);
    setOrgForm({
      name: '',
      industry: 'Technology',
      country: 'United States',
      website: '',
      planTier: data?.plans[0]?.tier ?? 'pro',
      billingCycle: 'monthly',
      status: 'active',
      ownerEmail: '',
      attendanceStartTime: '09:00',
      attendanceEndTime: '18:00',
      graceMinutes: 15,
      weekendDays: 'Sat,Sun',
    });
    setOrgModalOpen(true);
  };

  const openEditOrg = (org: PlatformOrgRow) => {
    setEditingOrg(org);
    setOrgForm({
      name: org.name,
      industry: org.industry,
      country: org.country,
      website: org.website ?? '',
      planTier: org.planTier,
      billingCycle: org.billingCycle,
      status: org.status,
      ownerEmail: org.ownerEmail,
      attendanceStartTime: org.attendanceStartTime || '09:00',
      attendanceEndTime: org.attendanceEndTime || '18:00',
      graceMinutes: org.graceMinutes ?? 15,
      weekendDays: org.weekendDays || 'Sat,Sun',
    });
    setOrgModalOpen(true);
  };

  const submitOrgForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingOrg
        ? `/api/platform/organizations/${editingOrg.id}`
        : '/api/platform/organizations';
      const method = editingOrg ? 'PATCH' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          ...orgForm,
          graceMinutes: Number(orgForm.graceMinutes) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save company.');
      setOrgModalOpen(false);
      flashNotice(editingOrg ? 'Company updated.' : 'Company created.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const toggleOrgStatus = async (org: PlatformOrgRow) => {
    try {
      const next = org.status === 'active' ? 'suspended' : 'active';
      const res = await authFetch(`/api/platform/organizations/${org.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error('Status change failed.');
      flashNotice(`${org.name} set to ${next}.`);
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const changeOrgPlan = async (org: PlatformOrgRow, tier: string) => {
    try {
      const res = await authFetch(`/api/platform/organizations/${org.id}/plan`, {
        method: 'PATCH',
        body: JSON.stringify({ planTier: tier, billingCycle: org.billingCycle }),
      });
      if (!res.ok) throw new Error('Plan update failed.');
      flashNotice(`Updated ${org.name} plan to ${tier}.`);
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Plan change failed.');
    }
  };

  const deleteOrg = async (org: PlatformOrgRow) => {
    if (!window.confirm(`Permanently delete "${org.name}" and all its workspace records?`)) return;
    try {
      const res = await authFetch(`/api/platform/organizations/${org.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      flashNotice(`Deleted "${org.name}".`);
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setUserForm({ fullName: '', email: '', phone: '', password: '' });
    setUserModalOpen(true);
  };

  const openEditUser = (u: PlatformUserRow) => {
    setEditingUser(u);
    setUserForm({
      fullName: u.fullName,
      email: u.email,
      phone: u.phone ?? '',
      password: '',
    });
    setUserModalOpen(true);
  };

  const submitUserForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingUser ? `/api/platform/users/${editingUser.id}` : '/api/platform/users';
      const method = editingUser ? 'PATCH' : 'POST';
      const payload = editingUser
        ? {
            fullName: userForm.fullName,
            email: userForm.email,
            phone: userForm.phone,
            ...(userForm.password.trim() ? { newPassword: userForm.password.trim() } : {}),
          }
        : {
            fullName: userForm.fullName,
            email: userForm.email,
            phone: userForm.phone,
            password: userForm.password,
          };
      const res = await authFetch(url, { method, body: JSON.stringify(payload) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save user.');
      setUserModalOpen(false);
      flashNotice(editingUser ? 'User account updated.' : 'User account created.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const deleteUser = async (u: PlatformUserRow) => {
    if (!window.confirm(`Delete user "${u.email}"?`)) return;
    try {
      const res = await authFetch(`/api/platform/users/${u.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Delete failed.');
      flashNotice(`Deleted user ${u.email}.`);
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanForm({
      tier: '',
      name: '',
      audience: 'For growing teams',
      monthlyPrice: '49',
      annualPrice: '39',
      maxEmployees: '100',
      storageLabel: '250 GB',
      featuresSummary: '',
    });
    setPlanModalOpen(true);
  };

  const openEditPlan = (p: PlatformPlanDTO) => {
    setEditingPlan(p);
    setPlanForm({
      tier: p.tier,
      name: p.name,
      audience: p.audience,
      monthlyPrice: String(Math.round(p.monthlyPriceCents / 100)),
      annualPrice: String(Math.round(p.annualPriceCents / 100)),
      maxEmployees: String(p.maxEmployees),
      storageLabel: p.storageLabel,
      featuresSummary: p.featuresSummary,
    });
    setPlanModalOpen(true);
  };

  const submitPlanForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body = {
        tier: planForm.tier.trim().toLowerCase(),
        name: planForm.name.trim(),
        audience: planForm.audience.trim(),
        monthlyPriceCents: Math.round(Number(planForm.monthlyPrice || 0) * 100),
        annualPriceCents: Math.round(Number(planForm.annualPrice || 0) * 100),
        maxEmployees: Number(planForm.maxEmployees || 50),
        storageLabel: planForm.storageLabel.trim(),
        featuresSummary: planForm.featuresSummary.trim(),
      };
      const res = await authFetch(
        editingPlan ? `/api/platform/plans/${editingPlan.tier}` : '/api/platform/plans',
        { method: editingPlan ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save plan.');
      setPlanModalOpen(false);
      flashNotice(editingPlan ? 'Plan updated and published live.' : 'New pricing plan created.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const deletePlan = async (tier: string) => {
    if (!window.confirm(`Delete pricing tier "${tier}"?`)) return;
    try {
      const res = await authFetch(`/api/platform/plans/${tier}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not delete plan.');
      flashNotice(`Deleted tier "${tier}".`);
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const updatePurchaseStatus = async (id: number, status: string) => {
    try {
      const res = await authFetch(`/api/platform/purchases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Update failed.');
      flashNotice('Purchase status updated.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const deletePurchase = async (id: number) => {
    if (!window.confirm('Delete this billing record?')) return;
    try {
      const res = await authFetch(`/api/platform/purchases/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      flashNotice('Billing record removed.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const exportPurchasesCsv = () => {
    const rows = data?.purchases ?? [];
    const header = ['Invoice', 'Company', 'Buyer', 'Email', 'Plan', 'Cycle', 'AmountUSD', 'Status', 'Date'];
    const csv = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.invoiceNumber,
          `"${r.companyName.replace(/"/g, '""')}"`,
          `"${r.buyerName.replace(/"/g, '""')}"`,
          r.buyerEmail,
          r.planTier,
          r.billingCycle,
          (r.amountCents / 100).toFixed(2),
          r.status,
          r.paidAt.slice(0, 10),
        ].join(','),
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aetheris-purchases-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateTicketStatus = async (id: number, status: string) => {
    try {
      const res = await authFetch(`/api/platform/support-tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Update failed.');
      flashNotice('Ticket status updated.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to update ticket.');
    }
  };

  const deleteTicket = async (id: number) => {
    try {
      const res = await authFetch(`/api/platform/support-tickets/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      flashNotice('Ticket deleted.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const deleteAuditLog = async (id: number) => {
    try {
      const res = await authFetch(`/api/platform/audit-logs/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      flashNotice('Audit entry removed.');
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  // --- Owner Profile & Password Handlers ---
  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarFile(file);
      setOwnerForm((prev) => ({ ...prev, avatarUrl: compressed }));
      const res = await authFetch('/api/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: compressed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update photo.');
      flashNotice('Profile photo updated.');
      await Promise.all([onRefreshProfile(), fetchOverview(false)]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Photo upload failed.');
    }
  };

  const handleSaveOwnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOwnerProfile(true);
    try {
      const res = await authFetch('/api/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: ownerForm.fullName.trim(),
          phone: ownerForm.phone.trim(),
          twoFactorEnabled: ownerForm.twoFactorEnabled,
          avatarUrl: ownerForm.avatarUrl || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update profile.');
      flashNotice('Owner profile saved.');
      await Promise.all([onRefreshProfile(), fetchOverview(false)]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingOwnerProfile(false);
    }
  };

  const handleSaveOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      onError('New password must be at least 6 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      onError('New password and confirmation do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await authFetch('/api/me/change-password', {
        method: 'POST',
        body: JSON.stringify({
          ...(ownerHasPassword ? { currentPassword: pwForm.currentPassword } : {}),
          newPassword: pwForm.newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not set password.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwModalOpen(false);
      flashNotice(
        ownerHasPassword
          ? 'Super Admin password updated! You can sign in with email & password.'
          : 'Email & password login is now ENABLED for your Super Admin account!',
      );
      await fetchOverview(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Password save failed.');
    } finally {
      setSavingPassword(false);
    }
  };

  const navGroups: Array<{
    label: string;
    items: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }>;
  }> = [
    {
      label: 'Executive',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'visitors', label: 'Live Visitors', icon: TrendingUp },
      ],
    },
    {
      label: 'Operations',
      items: [
        { id: 'companies', label: 'Companies', icon: Building2, badge: stats?.totalCompanies },
        {
          id: 'users',
          label: 'Users & Vault',
          icon: Users,
          badge: stats?.pendingResetCodes ? stats.pendingResetCodes : undefined,
        },
        { id: 'plans', label: 'Plans & Pricing', icon: SlidersHorizontal },
        { id: 'purchases', label: 'Purchases', icon: CreditCard },
      ],
    },
    {
      label: 'Governance',
      items: [
        {
          id: 'support',
          label: 'Support & Logs',
          icon: MessageSquare,
          badge: stats?.openTickets ? stats.openTickets : undefined,
        },
        { id: 'owner_profile', label: 'Owner Profile', icon: UserCog },
      ],
    },
  ];

  const tabTitles: Record<AdminTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'Platform Overview',
      subtitle: 'Complete live snapshot across every company, user, module, and revenue stream.',
    },
    visitors: {
      title: 'Live Website Visitors',
      subtitle: 'Track daily traffic trends, unique reach, popular pages, and recent visits.',
    },
    companies: {
      title: 'Tenant Companies',
      subtitle: 'Create, edit schedules, switch plans, suspend, or remove workspace companies.',
    },
    users: {
      title: 'Users & Password Vault',
      subtitle: 'Manage every registered account, reveal saved passwords, and assist with reset codes.',
    },
    plans: {
      title: 'Plans & Pricing Tiers',
      subtitle: 'Control subscription tiers, limits, and pricing synced across the public website.',
    },
    purchases: {
      title: 'Purchases & Billing Ledger',
      subtitle: 'Review invoice history, update payment statuses, and export financial CSV reports.',
    },
    support: {
      title: 'Support Queue & Audit Logs',
      subtitle: 'Resolve workspace support tickets and monitor platform-wide administrative actions.',
    },
    owner_profile: {
      title: 'Owner Profile & Login Security',
      subtitle: 'Update your Super Admin identity, profile photo, and email/password login credentials.',
    },
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#071a22] via-[#082628] to-[#061b1e] text-slate-100">
      {/* Full-Width High-Readability Brand Header */}
      <div className="bg-white shrink-0">
        <div className="px-3 py-2 flex items-center justify-center overflow-hidden">
          <img
            src="/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png"
            alt="Aetheris CRM"
            className="w-full h-auto max-h-[148px] object-contain"
          />
        </div>
        <div className="h-[3px] bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-500" />
      </div>

      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] font-medium text-teal-200/90">
        <span>Platform Owner Console</span>
        <span className="font-mono text-emerald-300">SA</span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold text-teal-300/65 tracking-wide mb-1.5">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-950/40 font-semibold'
                      : 'text-slate-200/85 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white/10 text-emerald-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Owner Card + Quick Links */}
      <div className="p-3 border-t border-white/10 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('owner_profile');
            setMobileMenuOpen(false);
          }}
          className="w-full p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 flex items-center gap-2.5 text-left transition-colors"
        >
          {ownerInfo.avatarUrl ? (
            <img
              src={ownerInfo.avatarUrl}
              alt={ownerInfo.fullName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-emerald-400/50 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
              {getInitials(ownerInfo.fullName)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{ownerInfo.fullName}</p>
            <p className="text-[11px] text-teal-200/80 truncate">{ownerInfo.email}</p>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onReturnToWebsite}
            className="px-2.5 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Website</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-2.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/20 text-rose-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative z-10 min-h-screen flex bg-[#f4f7fa] text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[276px] shrink-0 sticky top-0 h-screen border-r border-slate-900/20 shadow-xl">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[280px] max-w-[85vw] h-full shadow-2xl">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-slate-900/80 text-white"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-5 lg:px-8 py-3.5 flex items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Super Admin</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-teal-700">{tabTitles[activeTab].title}</span>
              </div>
              <h1 className="font-display text-lg font-bold text-slate-900 truncate">
                {tabTitles[activeTab].title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {lastSyncedAt && (
              <span className="hidden md:inline text-xs text-slate-500 tabular-nums whitespace-nowrap">
                Synced {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            {data && !ownerHasPassword && (
              <button
                type="button"
                onClick={() => setPwModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Set Login Password</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchOverview(true)}
              disabled={refreshing}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-60 whitespace-nowrap shrink-0 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </header>

        {/* Notice Toast */}
        {notice && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-emerald-950 text-emerald-50 border border-emerald-700 text-xs font-medium shadow-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <main className="flex-1 px-5 lg:px-8 py-6 max-w-[1460px] w-full mx-auto space-y-6">
          {loading || !data ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="md:col-span-3 h-40 rounded-2xl bg-emerald-950/10 animate-pulse" />
              {[1, 2, 3, 4, 5, 6].map((k) => (
                <div key={k} className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              ))}
              <div className="md:col-span-2 h-80 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              <div className="h-80 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            </div>
          ) : (
            <>
              {/* ============================================================ */}
              {/* TAB 1: OVERVIEW (EYE-CATCHING EXECUTIVE COMMAND CENTER)      */}
              {/* ============================================================ */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* HERO OWNER IDENTITY BANNER */}
                  <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#071c26] via-[#0a3c3c] to-[#0b5650] text-white p-6 lg:p-8 shadow-lg border border-white/10">
                    <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-sky-400/20 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-24 left-1/4 w-72 h-72 rounded-full bg-emerald-400/20 blur-3xl" />

                    <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                      {/* Owner Identity */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setActiveTab('owner_profile')}
                          title="Edit Profile Photo"
                          className="group relative w-20 h-20 rounded-2xl overflow-hidden border-2 border-teal-300/60 shadow-lg shrink-0 bg-slate-800 flex items-center justify-center"
                        >
                          {ownerInfo.avatarUrl ? (
                            <img
                              src={ownerInfo.avatarUrl}
                              alt={ownerInfo.fullName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-display text-2xl font-bold text-white">
                              {getInitials(ownerInfo.fullName)}
                            </span>
                          )}
                          <span className="absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[11px] font-medium">
                            Edit Photo
                          </span>
                        </button>

                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-teal-200 font-medium">
                            <span>Platform Owner &amp; Super Admin</span>
                            <span aria-hidden="true">·</span>
                            <span className={ownerHasPassword ? 'text-emerald-300' : 'text-amber-300'}>
                              {ownerHasPassword
                                ? 'Email & Password Login Ready'
                                : 'Google Sign-In Only (Password Not Set)'}
                            </span>
                          </div>
                          <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-white">
                            Welcome back, {ownerInfo.fullName}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-100/90">
                            <span className="flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-sky-300" />
                              <span className="truncate">{ownerInfo.email}</span>
                            </span>
                            {ownerInfo.phone && (
                              <span className="flex items-center gap-1.5">
                                <Phone className="w-3.5 h-3.5 text-sky-300" />
                                <span>{ownerInfo.phone}</span>
                              </span>
                            )}
                            <span className="flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                              <span>Full Website Control</span>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-2">
                            <button
                              type="button"
                              onClick={() => setPwModalOpen(true)}
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shadow-sm"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>
                                {ownerHasPassword ? 'Change Login Password' : 'Set Email & Password'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('owner_profile')}
                              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Owner Profile</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('companies')}
                              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              <span>Manage Companies</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Right Executive Snapshot Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-3 shrink-0 xl:min-w-[295px]">
                        <div className="rounded-2xl bg-white/[0.09] backdrop-blur-sm border border-white/15 px-4 py-3">
                          <p className="text-[11px] text-teal-100/85">Monthly Recurring</p>
                          <p className="font-mono text-xl font-bold tabular-nums text-white mt-0.5">
                            {formatMoney(data.stats.mrr)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/[0.09] backdrop-blur-sm border border-white/15 px-4 py-3">
                          <p className="text-[11px] text-teal-100/85">Annual Run Rate</p>
                          <p className="font-mono text-xl font-bold tabular-nums text-emerald-300 mt-0.5">
                            {formatMoney(data.stats.arr)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/[0.09] backdrop-blur-sm border border-white/15 px-4 py-3">
                          <p className="text-[11px] text-teal-100/85">Website Visits</p>
                          <p className="font-mono text-xl font-bold tabular-nums text-sky-300 mt-0.5">
                            {formatCompact(data.stats.totalVisits)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/[0.09] backdrop-blur-sm border border-white/15 px-4 py-3">
                          <p className="text-[11px] text-teal-100/85">Companies / Users</p>
                          <p className="font-mono text-xl font-bold tabular-nums text-white mt-0.5">
                            {data.stats.totalCompanies} / {data.stats.totalUsers}
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* PASSWORD SETUP CALLOUT (Only visible until owner sets password) */}
                  {!ownerHasPassword && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 lg:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-amber-950">
                            Email &amp; Password Login Is Not Configured Yet
                          </h3>
                          <p className="text-xs text-amber-900/80 mt-0.5 leading-relaxed">
                            Your account <span className="font-semibold">{ownerInfo.email}</span>{' '}
                            was created with Google Sign-In, so no login password is saved yet.
                            Click the button to choose your own password and sign in anytime with
                            email &amp; password at <span className="font-mono">/super-admin</span>.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPwModalOpen(true)}
                        className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        Create Owner Password
                      </button>
                    </div>
                  )}

                  {/* 6 VIVID EXECUTIVE KPI CARDS */}
                  <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
                    {[
                      {
                        label: 'MRR Revenue',
                        value: formatMoney(data.stats.mrr),
                        meta: `ARR ${formatMoney(data.stats.arr)}`,
                        icon: DollarSign,
                        tint: 'bg-emerald-50 text-emerald-700',
                        valueTone: 'text-emerald-700',
                        tab: 'purchases' as AdminTab,
                      },
                      {
                        label: 'Total Collected',
                        value: formatMoney(data.stats.totalRevenueCollected),
                        meta: `${data.stats.totalPurchases} recorded invoices`,
                        icon: CreditCard,
                        tint: 'bg-teal-50 text-teal-700',
                        valueTone: 'text-slate-900',
                        tab: 'purchases' as AdminTab,
                      },
                      {
                        label: 'Companies',
                        value: String(data.stats.totalCompanies),
                        meta: `${data.stats.activeCompanies} active · ${data.stats.suspendedCompanies ?? 0} suspended`,
                        icon: Building2,
                        tint: 'bg-sky-50 text-sky-700',
                        valueTone: 'text-slate-900',
                        tab: 'companies' as AdminTab,
                      },
                      {
                        label: 'Users & Vault',
                        value: String(data.stats.totalUsers),
                        meta: `${data.stats.totalMemberships} active seats · ${data.stats.passwordEnabledUsers ?? 0} w/ pw`,
                        icon: Users,
                        tint: 'bg-indigo-50 text-indigo-700',
                        valueTone: 'text-slate-900',
                        tab: 'users' as AdminTab,
                      },
                      {
                        label: 'Total Visits',
                        value: formatCompact(data.stats.totalVisits),
                        meta: `${formatCompact(data.stats.todayVisits)} today · ${formatCompact(data.stats.uniqueVisitors)} unique`,
                        icon: Globe,
                        tint: 'bg-cyan-50 text-cyan-700',
                        valueTone: 'text-slate-900',
                        tab: 'visitors' as AdminTab,
                      },
                      {
                        label: 'Action Queue',
                        value: String(data.stats.openTickets + data.stats.pendingResetCodes),
                        meta: `${data.stats.openTickets} tickets · ${data.stats.pendingResetCodes} resets`,
                        icon: Bell,
                        tint: 'bg-amber-50 text-amber-700',
                        valueTone:
                          data.stats.openTickets + data.stats.pendingResetCodes > 0
                            ? 'text-amber-700'
                            : 'text-slate-900',
                        tab: 'support' as AdminTab,
                      },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.label}
                          type="button"
                          onClick={() => setActiveTab(card.tab)}
                          className="group text-left bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-400 p-4 transition-all hover:shadow-md flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-500">{card.label}</span>
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.tint}`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                          </div>
                          <div>
                            <p
                              className={`font-display text-2xl font-bold tabular-nums leading-none ${card.valueTone}`}
                            >
                              {card.value}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between gap-1">
                              <span className="truncate">{card.meta}</span>
                              <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </section>

                  {/* ANALYTICS ROW: FIXED TRAFFIC CHART + PLAN TIER DONUT */}
                  <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
                    {/* Traffic Chart (2 cols) */}
                    <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 lg:p-6 flex flex-col gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Website Traffic Trend (Last 14 Days)
                          </h3>
                          <p className="text-xs text-slate-500">
                            Total visits and unique visitors across all public pages and workspaces.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            <button
                              type="button"
                              onClick={() => setTrafficChartMode('bar')}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                                effectiveTrafficChart === 'bar'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Bar
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrafficChartMode('area')}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                                effectiveTrafficChart === 'area'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Area
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('visitors')}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                          >
                            View details
                          </button>
                        </div>
                      </div>

                      <div className="h-[260px] w-full">
                        {trend.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-slate-400">
                            Traffic records will appear as users visit pages.
                          </div>
                        ) : effectiveTrafficChart === 'bar' ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={trend} barGap={14} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                              <defs>
                                <linearGradient id="saVisitsGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#059669" />
                                  <stop offset="100%" stopColor="#34d399" />
                                </linearGradient>
                                <linearGradient id="saUniqueGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#0284c7" />
                                  <stop offset="100%" stopColor="#38bdf8" />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                              <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                              <Tooltip
                                cursor={{ fill: 'rgba(14, 165, 233, 0.06)' }}
                                contentStyle={{
                                  borderRadius: 12,
                                  border: '1px solid #e2e8f0',
                                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                                  fontSize: 12,
                                }}
                              />
                              <Bar dataKey="visits" name="Total Visits" fill="url(#saVisitsGrad)" radius={[8, 8, 0, 0]} maxBarSize={68} />
                              <Bar dataKey="uniqueVisitors" name="Unique Visitors" fill="url(#saUniqueGrad)" radius={[8, 8, 0, 0]} maxBarSize={68} />
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={trend} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                              <defs>
                                <linearGradient id="saAreaVisits" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                                </linearGradient>
                                <linearGradient id="saAreaUnique" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.3} />
                                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.02} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                              <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                              <Tooltip
                                contentStyle={{
                                  borderRadius: 12,
                                  border: '1px solid #e2e8f0',
                                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                                  fontSize: 12,
                                }}
                              />
                              <Area type="monotone" dataKey="visits" name="Total Visits" stroke="#059669" strokeWidth={2.5} fill="url(#saAreaVisits)" />
                              <Area type="monotone" dataKey="uniqueVisitors" name="Unique Visitors" stroke="#0284c7" strokeWidth={2} fill="url(#saAreaUnique)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                        <span className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                          Total Visits ({data.stats.totalVisits})
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-sm bg-sky-500" />
                          Unique Visitors ({data.stats.uniqueVisitors})
                        </span>
                        <span className="ml-auto text-slate-500 tabular-nums">
                          {data.visitorAnalytics.todayVisits} visits recorded today
                        </span>
                      </div>
                    </div>

                    {/* Plan Tier Donut Card */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 lg:p-6 flex flex-col justify-between gap-4">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          Companies by Plan Tier
                        </h3>
                        <p className="text-xs text-slate-500">
                          Active subscription mix and monthly recurring contribution.
                        </p>
                      </div>

                      <div className="relative h-[190px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={data.planDistribution.filter((p) => p.count > 0)}
                              dataKey="count"
                              nameKey="name"
                              innerRadius={56}
                              outerRadius={80}
                              paddingAngle={3}
                            >
                              {data.planDistribution
                                .filter((p) => p.count > 0)
                                .map((entry, idx) => (
                                  <Cell
                                    key={entry.tier}
                                    fill={getPlanColor(entry.tier, idx)}
                                  />
                                ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                borderRadius: 10,
                                border: '1px solid #e2e8f0',
                                fontSize: 12,
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="font-display text-2xl font-bold tabular-nums text-slate-900">
                            {data.stats.totalCompanies}
                          </span>
                          <span className="text-[11px] text-slate-500">Companies</span>
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        {data.planDistribution.map((plan, idx) => (
                          <div
                            key={plan.tier}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="flex items-center gap-2 text-slate-700 font-medium">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: getPlanColor(plan.tier, idx) }}
                              />
                              <span className="capitalize">{plan.name}</span>
                            </span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {plan.count} org{plan.count === 1 ? '' : 's'} · {formatMoney(plan.mrr ?? 0)}/mo
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>

                  {/* FULL WEBSITE DATA & MODULES OVERVIEW */}
                  {content && (
                    <section className="bg-white rounded-2xl border border-slate-200/90 p-5 lg:p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Full Website Data Overview
                          </h3>
                          <p className="text-xs text-slate-500">
                            Live database totals across every CRM, HR, Productivity, and Governance module on Aetheris CRM.
                          </p>
                        </div>
                        <span className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                          <Database className="w-3.5 h-3.5" />
                          <span className="tabular-nums">
                            {formatMoney(content.totalDealValue)} pipeline · {formatMoney(content.totalPayrollMonthly)}/mo payroll
                          </span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-3">
                        {[
                          { label: 'Leads', value: content.leads, sub: 'Captured', icon: Sparkles, color: 'text-emerald-700 bg-emerald-50' },
                          { label: 'Contacts', value: content.contacts, sub: 'CRM records', icon: Users, color: 'text-teal-700 bg-teal-50' },
                          { label: 'Deals', value: content.deals, sub: formatMoney(content.wonDealValue) + ' won', icon: DollarSign, color: 'text-sky-700 bg-sky-50' },
                          { label: 'CRM Clients', value: content.crmCompanies, sub: 'Accounts', icon: Building2, color: 'text-indigo-700 bg-indigo-50' },
                          { label: 'Projects', value: content.projects, sub: `${content.activeProjects} active`, icon: FolderKanban, color: 'text-violet-700 bg-violet-50' },
                          { label: 'Tasks', value: content.tasks, sub: `${content.openTasks} open`, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50' },
                          { label: 'Attendance', value: content.attendanceLogs, sub: `${content.lateLogs} late`, icon: Clock, color: 'text-amber-700 bg-amber-50' },
                          { label: 'Leaves', value: content.leaveRequests, sub: `${content.pendingLeaves} pending`, icon: Calendar, color: 'text-rose-700 bg-rose-50' },
                          { label: 'Departments', value: content.departments, sub: 'Org units', icon: LayoutDashboard, color: 'text-slate-700 bg-slate-100' },
                          { label: 'Events', value: content.events, sub: 'Meetings', icon: Calendar, color: 'text-cyan-700 bg-cyan-50' },
                          { label: 'Documents', value: content.documents, sub: 'Files stored', icon: FileText, color: 'text-sky-700 bg-sky-50' },
                          { label: 'Notices', value: content.companyNotices, sub: 'Published', icon: Megaphone, color: 'text-amber-700 bg-amber-50' },
                          { label: 'Policies', value: content.companyPolicies, sub: 'Active rules', icon: ScrollText, color: 'text-teal-700 bg-teal-50' },
                          { label: 'Emails', value: content.emailLogs, sub: 'Sent logs', icon: Mail, color: 'text-indigo-700 bg-indigo-50' },
                          { label: 'Automations', value: content.automations, sub: `${content.activeAutomations} active`, icon: Zap, color: 'text-emerald-700 bg-emerald-50' },
                          { label: 'Invitations', value: content.invitations, sub: `${content.pendingInvitations} pending`, icon: UserCheck, color: 'text-slate-700 bg-slate-100' },
                        ].map((m) => {
                          const Icon = m.icon;
                          return (
                            <div
                              key={m.label}
                              className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-3 hover:border-emerald-300 transition-colors"
                            >
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center mb-2 ${m.color}`}>
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <p className="font-mono text-lg font-bold tabular-nums text-slate-900 leading-none">
                                {m.value}
                              </p>
                              <p className="text-xs font-semibold text-slate-800 mt-1 truncate">
                                {m.label}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">{m.sub}</p>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* ROLE HIERARCHY & TOP PAGES */}
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Role Distribution Chart */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 lg:p-6 space-y-4">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          Workforce Role Distribution
                        </h3>
                        <p className="text-xs text-slate-500">
                          Active seats organized across your company role hierarchy.
                        </p>
                      </div>
                      <div className="h-[240px] w-full">
                        {roleChartData.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-slate-400">
                            No workspace members assigned yet.
                          </div>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={roleChartData}
                              layout="vertical"
                              margin={{ top: 4, right: 20, left: 24, bottom: 0 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                              <YAxis
                                type="category"
                                dataKey="label"
                                width={120}
                                tick={{ fontSize: 12, fill: '#334155' }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <Tooltip
                                contentStyle={{
                                  borderRadius: 10,
                                  border: '1px solid #e2e8f0',
                                  fontSize: 12,
                                }}
                              />
                              <Bar dataKey="count" name="Members" fill="#059669" radius={[0, 6, 6, 0]} maxBarSize={24} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </div>

                    {/* Top Visited Pages */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 lg:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Top Visited Pages
                          </h3>
                          <p className="text-xs text-slate-500">
                            Most viewed public and workspace routes across Aetheris CRM.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('visitors')}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          All traffic
                        </button>
                      </div>
                      <div className="space-y-3">
                        {(data.visitorAnalytics.topPages ?? []).slice(0, 6).map((p) => {
                          const pct = Math.max(6, Math.round((p.visits / maxPageViews) * 100));
                          return (
                            <div key={p.path} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-mono font-medium text-slate-800 truncate">
                                  {p.path}
                                </span>
                                <span className="font-mono tabular-nums text-emerald-700 font-semibold whitespace-nowrap">
                                  {p.visits} views · {p.uniqueVisitors} uniq
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {(data.visitorAnalytics.topPages ?? []).length === 0 && (
                          <p className="text-xs text-slate-400 py-6 text-center">
                            No page traffic logged yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* OPERATIONAL SNAPSHOT: COMPANIES & PURCHASES */}
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Recent Companies */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Registered Companies
                          </h3>
                          <p className="text-xs text-slate-500">All tenant workspaces on the platform</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('companies')}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          Manage all
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {data.organizations.slice(0, 5).map((org) => (
                          <div
                            key={org.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {org.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {org.ownerName} · {org.ownerEmail}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-semibold text-slate-800 capitalize">
                                {org.planTier} · {formatMoney(org.mrr ?? 0)}/mo
                              </p>
                              <p
                                className={`text-[11px] font-medium ${
                                  org.status === 'active' ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {org.memberCount} seats · {org.status}
                              </p>
                            </div>
                          </div>
                        ))}
                        {data.organizations.length === 0 && (
                          <p className="p-6 text-center text-xs text-slate-400">
                            No companies registered yet.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Latest Plan Purchases */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Latest Plan Purchases
                          </h3>
                          <p className="text-xs text-slate-500">Recent subscription invoices and buyers</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('purchases')}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          Open ledger
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {data.purchases.slice(0, 5).map((p) => (
                          <div
                            key={p.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {p.buyerName} · <span className="text-emerald-700">{p.companyName}</span>
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {p.buyerEmail} · {p.planTier} ({p.billingCycle})
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                                {formatMoney(p.amountCents / 100)}
                              </p>
                              <p className="text-[11px] text-slate-500 capitalize">
                                {p.status} · {formatShortDate(p.paidAt)}
                              </p>
                            </div>
                          </div>
                        ))}
                        {data.purchases.length === 0 && (
                          <p className="p-6 text-center text-xs text-slate-400">
                            No plan purchases recorded yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* LOWER GOVERNANCE: RECENT USERS + AUDIT FEED */}
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Recent Users */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            User Accounts &amp; Auth Status
                          </h3>
                          <p className="text-xs text-slate-500">Password readiness across registered accounts</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('users')}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          Open vault
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {data.users.slice(0, 5).map((u) => (
                          <div
                            key={u.id}
                            className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {u.avatarUrl ? (
                                <img
                                  src={u.avatarUrl}
                                  alt={u.fullName}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0">
                                  {getInitials(u.fullName)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {u.fullName} {u.isSuperAdmin ? '· Owner' : ''}
                                </p>
                                <p className="text-xs text-slate-500 truncate">{u.email}</p>
                              </div>
                            </div>
                            <span
                              className={`text-xs font-medium shrink-0 ${
                                u.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {u.hasPassword ? 'Password Ready' : 'Google Only'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Recent Global Audit Activity */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Recent Platform Activity
                          </h3>
                          <p className="text-xs text-slate-500">Latest audit entries across workspaces</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('support')}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          All logs
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {data.auditLogs.slice(0, 5).map((log) => (
                          <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 truncate">
                                {log.details || log.action}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                {log.actorEmail || 'System'} · {log.action}
                              </p>
                            </div>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                              {formatDateTime(log.createdAt)}
                            </span>
                          </div>
                        ))}
                        {data.auditLogs.length === 0 && (
                          <p className="p-6 text-center text-xs text-slate-400">
                            No audit logs recorded yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* ============================================================ */}
              {/* TAB 2: LIVE VISITORS                                         */}
              {/* ============================================================ */}
              {activeTab === 'visitors' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Page Visits', value: formatCompact(data.stats.totalVisits), sub: 'All-time tracked hits' },
                      { label: 'Unique Visitors', value: formatCompact(data.stats.uniqueVisitors), sub: 'Distinct visitor IDs' },
                      { label: "Today's Visits", value: formatCompact(data.stats.todayVisits), sub: 'Since midnight UTC' },
                      { label: "Today's Unique", value: formatCompact(data.stats.todayUnique), sub: 'Active unique browsers' },
                    ].map((k) => (
                      <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-5">
                        <p className="text-xs font-medium text-slate-500">{k.label}</p>
                        <p className="font-display text-3xl font-bold tabular-nums text-slate-900 mt-1">
                          {k.value}
                        </p>
                        <p className="text-xs text-emerald-700 mt-1">{k.sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 lg:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Daily Traffic Breakdown
                      </h3>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setTrafficChartMode('bar')}
                          className={`px-3 py-1 text-xs font-medium rounded-md ${
                            effectiveTrafficChart === 'bar'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Bar Chart
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrafficChartMode('area')}
                          className={`px-3 py-1 text-xs font-medium rounded-md ${
                            effectiveTrafficChart === 'area'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Area Chart
                        </button>
                      </div>
                    </div>
                    <div className="h-[300px] w-full">
                      {effectiveTrafficChart === 'bar' ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={trend} barGap={12}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#475569' }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                            <Tooltip />
                            <Bar dataKey="visits" name="Visits" fill="#059669" radius={[8, 8, 0, 0]} maxBarSize={72} />
                            <Bar dataKey="uniqueVisitors" name="Unique" fill="#0284c7" radius={[8, 8, 0, 0]} maxBarSize={72} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={trend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#475569' }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                            <Tooltip />
                            <Area type="monotone" dataKey="visits" name="Visits" stroke="#059669" fill="#10b98133" />
                            <Area type="monotone" dataKey="uniqueVisitors" name="Unique" stroke="#0284c7" fill="#0ea5e922" />
                          </AreaChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100">
                        <h3 className="font-display text-sm font-bold text-slate-900">Top Pages</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                            <tr>
                              <th className="px-5 py-3">Route Path</th>
                              <th className="px-4 py-3 text-right">Total Views</th>
                              <th className="px-5 py-3 text-right">Unique</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.visitorAnalytics.topPages.map((p) => (
                              <tr key={p.path} className="hover:bg-slate-50">
                                <td className="px-5 py-3 font-mono text-slate-800">{p.path}</td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">{p.visits}</td>
                                <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600">{p.uniqueVisitors}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100">
                        <h3 className="font-display text-sm font-bold text-slate-900">Recent Visits</h3>
                      </div>
                      <div className="overflow-x-auto max-h-[380px]">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                            <tr>
                              <th className="px-5 py-3">Page</th>
                              <th className="px-4 py-3">Visitor / User</th>
                              <th className="px-5 py-3 text-right">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.visitorAnalytics.recentVisits.map((v) => (
                              <tr key={v.id} className="hover:bg-slate-50">
                                <td className="px-5 py-2.5 font-mono text-slate-800">{v.path}</td>
                                <td className="px-4 py-2.5 text-slate-600 truncate max-w-[180px]">
                                  {v.userEmail || v.visitorId.slice(0, 10)}
                                </td>
                                <td className="px-5 py-2.5 text-right text-slate-500 tabular-nums whitespace-nowrap">
                                  {formatDateTime(v.visitedAt)}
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

              {/* ============================================================ */}
              {/* TAB 3: COMPANIES (FULL CRUD)                                 */}
              {/* ============================================================ */}
              {activeTab === 'companies' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                      <input
                        type="text"
                        value={companySearch}
                        onChange={(e) => setCompanySearch(e.target.value)}
                        placeholder="Search companies, owner emails, industries..."
                        className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={openCreateOrg}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create Company</span>
                    </button>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-5 py-3">Company</th>
                            <th className="px-4 py-3">Owner</th>
                            <th className="px-4 py-3">Plan Tier</th>
                            <th className="px-4 py-3 text-right">Seats</th>
                            <th className="px-4 py-3 text-right">MRR</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-5 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredOrgs.map((org) => (
                            <tr key={org.id} className="hover:bg-slate-50">
                              <td className="px-5 py-3.5">
                                <p className="font-semibold text-slate-900">{org.name}</p>
                                <p className="text-[11px] text-slate-500">
                                  {org.industry} · {org.country}
                                </p>
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="text-slate-800">{org.ownerName}</p>
                                <p className="text-[11px] text-slate-500">{org.ownerEmail}</p>
                              </td>
                              <td className="px-4 py-3.5">
                                <select
                                  value={org.planTier}
                                  onChange={(e) => void changeOrgPlan(org, e.target.value)}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium capitalize"
                                >
                                  {data.plans.map((p) => (
                                    <option key={p.tier} value={p.tier}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium">
                                {org.memberCount}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                                {formatMoney(org.mrr ?? 0)}
                              </td>
                              <td className="px-4 py-3.5">
                                <button
                                  type="button"
                                  onClick={() => void toggleOrgStatus(org)}
                                  className={`text-xs font-semibold hover:underline capitalize ${
                                    org.status === 'active' ? 'text-emerald-700' : 'text-red-600'
                                  }`}
                                >
                                  {org.status}
                                </button>
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditOrg(org)}
                                    className="p-1.5 rounded-lg border border-slate-200 hover:border-emerald-400 text-slate-600 hover:text-emerald-700"
                                    title="Edit company"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void deleteOrg(org)}
                                    className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 text-slate-500 hover:text-red-600"
                                    title="Delete company"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {filteredOrgs.length === 0 && (
                            <tr>
                              <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                                No matching companies found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* TAB 4: USERS & SAVED PASSWORD VAULT                          */}
              {/* ============================================================ */}
              {activeTab === 'users' && (
                <div className="space-y-5">
                  {/* Active Reset Codes */}
                  {data.resetCodes.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
                      <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
                        <KeyRound className="w-4 h-4 text-amber-700" />
                        <span>Active 6-Digit Password Reset Codes ({data.resetCodes.length})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {data.resetCodes.map((rc) => (
                          <div
                            key={rc.id}
                            className="bg-white rounded-xl border border-amber-200 px-4 py-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">{rc.email}</p>
                              <p className="font-mono text-lg font-bold tracking-widest text-amber-700 mt-0.5">
                                {rc.code}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopy(rc.code, `rc-${rc.id}`)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-1"
                            >
                              {copiedId === `rc-${rc.id}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedId === `rc-${rc.id}` ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search user name, email, or workspace..."
                        className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={openCreateUser}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create User</span>
                    </button>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-5 py-3">Account</th>
                            <th className="px-4 py-3">Workspaces &amp; Roles</th>
                            <th className="px-4 py-3">Auth Method</th>
                            <th className="px-4 py-3">Saved Password Vault</th>
                            <th className="px-5 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredUsers.map((u) => {
                            const isRevealed = Boolean(revealedPasswords[u.id]);
                            return (
                              <tr key={u.id} className="hover:bg-slate-50">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-3">
                                    {u.avatarUrl ? (
                                      <img
                                        src={u.avatarUrl}
                                        alt={u.fullName}
                                        referrerPolicy="no-referrer"
                                        className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                      />
                                    ) : (
                                      <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0">
                                        {getInitials(u.fullName)}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-semibold text-slate-900">
                                        {u.fullName}{' '}
                                        {u.isSuperAdmin && (
                                          <span className="text-emerald-700 font-medium">· Super Admin</span>
                                        )}
                                      </p>
                                      <p className="text-[11px] text-slate-500">{u.email}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-slate-600">
                                  {u.workspaces.length > 0
                                    ? u.workspaces.map((w) => `${w.orgName} (${formatRoleLabel(w.role)})`).join(' · ')
                                    : 'No workspace assigned'}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`font-semibold ${
                                      u.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {u.hasPassword ? 'Email + Password' : 'Google Only'}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5">
                                  {u.savedPassword ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-xs text-slate-800 bg-slate-100 px-2 py-1 rounded">
                                        {isRevealed ? u.savedPassword : '••••••••'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRevealedPasswords((prev) => ({
                                            ...prev,
                                            [u.id]: !prev[u.id],
                                          }))
                                        }
                                        className="p-1 text-slate-500 hover:text-slate-900"
                                        title={isRevealed ? 'Hide' : 'Reveal'}
                                      >
                                        {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopy(u.savedPassword!, `pw-${u.id}`)}
                                        className="p-1 text-slate-500 hover:text-emerald-700"
                                        title="Copy password"
                                      >
                                        {copiedId === `pw-${u.id}` ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">
                                      No password saved yet
                                    </span>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditUser(u)}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-emerald-400 text-slate-700 hover:text-emerald-700 text-xs font-medium"
                                    >
                                      Edit / Set PW
                                    </button>
                                    {u.id !== ownerInfo.id && (
                                      <button
                                        type="button"
                                        onClick={() => void deleteUser(u)}
                                        className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 text-slate-500 hover:text-red-600"
                                        title="Delete user"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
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

              {/* ============================================================ */}
              {/* TAB 5: PLANS & PRICING                                       */}
              {/* ============================================================ */}
              {activeTab === 'plans' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-600">
                      Changes made here update pricing cards live on the public Aetheris CRM website.
                    </p>
                    <button
                      type="button"
                      onClick={openCreatePlan}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>New Pricing Tier</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {data.plans.map((p) => (
                      <div
                        key={p.tier}
                        className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-4 hover:border-emerald-400 transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="font-display text-lg font-bold text-slate-900">
                              {p.name}
                            </h3>
                            <span className="font-mono text-xs text-slate-500">{p.tier}</span>
                          </div>
                          <p className="text-xs text-slate-500">{p.audience}</p>
                          <div className="flex items-baseline gap-2 pt-2">
                            <span className="font-display text-3xl font-bold tabular-nums text-emerald-700">
                              {formatMoney(p.monthlyPriceCents / 100)}
                            </span>
                            <span className="text-xs text-slate-500">/ mo · {formatMoney(p.annualPriceCents / 100)} annual</span>
                          </div>
                          <p className="text-xs text-slate-600 pt-2">
                            Up to <span className="font-semibold tabular-nums">{p.maxEmployees}</span> seats · {p.storageLabel} storage
                          </p>
                          <p className="text-xs text-slate-500 leading-relaxed">{p.featuresSummary}</p>
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => openEditPlan(p)}
                            className="flex-1 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Plan</span>
                          </button>
                          {!['free', 'pro', 'enterprise'].includes(p.tier) && (
                            <button
                              type="button"
                              onClick={() => void deletePlan(p.tier)}
                              className="px-3 py-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* TAB 6: PURCHASES & BILLING                                   */}
              {/* ============================================================ */}
              {activeTab === 'purchases' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4 text-xs text-slate-600">
                      <span>
                        Total Collected:{' '}
                        <strong className="font-mono text-emerald-700 tabular-nums">
                          {formatMoney(data.stats.totalRevenueCollected)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{data.purchases.length} invoices</span>
                    </div>
                    <button
                      type="button"
                      onClick={exportPurchasesCsv}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-5 py-3">Invoice</th>
                            <th className="px-4 py-3">Buyer &amp; Company</th>
                            <th className="px-4 py-3">Plan</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-5 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.purchases.map((p) => (
                            <tr key={p.id} className="hover:bg-slate-50">
                              <td className="px-5 py-3.5 font-mono text-slate-700">{p.invoiceNumber}</td>
                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-slate-900">{p.buyerName} · {p.companyName}</p>
                                <p className="text-[11px] text-slate-500">{p.buyerEmail}</p>
                              </td>
                              <td className="px-4 py-3.5 capitalize text-slate-700">
                                {p.planTier} ({p.billingCycle})
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono tabular-nums font-bold text-emerald-700">
                                {formatMoney(p.amountCents / 100)}
                              </td>
                              <td className="px-4 py-3.5">
                                <select
                                  value={p.status}
                                  onChange={(e) => void updatePurchaseStatus(p.id, e.target.value)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium capitalize"
                                >
                                  <option value="paid">Paid</option>
                                  <option value="pending">Pending</option>
                                  <option value="refunded">Refunded</option>
                                </select>
                              </td>
                              <td className="px-4 py-3.5 text-slate-500 tabular-nums whitespace-nowrap">
                                {formatShortDate(p.paidAt)}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => void deletePurchase(p.id)}
                                  className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 text-slate-500 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                          {data.purchases.length === 0 && (
                            <tr>
                              <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                                No purchases logged yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* TAB 7: SUPPORT QUEUE & GLOBAL AUDIT LOGS                     */}
              {/* ============================================================ */}
              {activeTab === 'support' && (
                <div className="space-y-6">
                  {/* Tickets */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Support Tickets ({data.tickets.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {data.tickets.map((t) => (
                        <div key={t.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-semibold text-slate-900">{t.subject}</p>
                            <p className="text-xs text-slate-600">{t.message}</p>
                            <p className="text-[11px] text-slate-500">
                              {t.companyName} · Priority: {t.priority} · {formatDateTime(t.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={t.status}
                              onChange={(e) => void updateTicketStatus(t.id, e.target.value)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                            >
                              <option value="Open">Open</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Resolved">Resolved</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => void deleteTicket(t.id)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 text-slate-500 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {data.tickets.length === 0 && (
                        <p className="p-6 text-center text-xs text-slate-400">
                          All clear — no support tickets submitted.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Audit Logs */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Global Audit Logs ({data.auditLogs.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-5 py-3">Action</th>
                            <th className="px-4 py-3">Actor</th>
                            <th className="px-4 py-3">Details</th>
                            <th className="px-4 py-3">Timestamp</th>
                            <th className="px-5 py-3 text-right">Delete</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.auditLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50">
                              <td className="px-5 py-3 font-mono text-emerald-700 whitespace-nowrap">{log.action}</td>
                              <td className="px-4 py-3 text-slate-700">{log.actorEmail || 'System'}</td>
                              <td className="px-4 py-3 text-slate-600">{log.details || '—'}</td>
                              <td className="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap">
                                {formatDateTime(log.createdAt)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => void deleteAuditLog(log.id)}
                                  className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 text-slate-500 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* TAB 8: OWNER PROFILE & EMAIL/PASSWORD LOGIN SECURITY         */}
              {/* ============================================================ */}
              {activeTab === 'owner_profile' && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {/* Owner Identity & Photo Card */}
                  <form
                    onSubmit={handleSaveOwnerProfile}
                    className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
                  >
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        Super Admin Identity
                      </h3>
                      <p className="text-xs text-slate-500">
                        Your name, contact phone, and avatar shown across the Platform Owner Console.
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-emerald-200 bg-emerald-100 flex items-center justify-center shrink-0">
                        {ownerForm.avatarUrl ? (
                          <img
                            src={ownerForm.avatarUrl}
                            alt={ownerForm.fullName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="font-display text-2xl font-bold text-emerald-800">
                            {getInitials(ownerForm.fullName)}
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleAvatarSelected}
                          className="hidden"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload Photo</span>
                          </button>
                          {ownerForm.avatarUrl && (
                            <button
                              type="button"
                              onClick={() => setOwnerForm((prev) => ({ ...prev, avatarUrl: '' }))}
                              className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">PNG, JPG, or WebP. Automatically resized.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={ownerForm.fullName}
                          onChange={(e) => setOwnerForm((p) => ({ ...p, fullName: e.target.value }))}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Phone Number
                        </label>
                        <input
                          type="text"
                          value={ownerForm.phone}
                          onChange={(e) => setOwnerForm((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="+880 1XXX-XXXXXX"
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Authorized Owner Email
                      </label>
                      <input
                        type="email"
                        disabled
                        value={ownerInfo.email}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 bg-slate-50 rounded-xl text-slate-600 cursor-not-allowed"
                      />
                    </div>

                    <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">Two-Factor Preference</p>
                        <p className="text-[11px] text-slate-500">Flag this owner account for extra sign-in verification.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={ownerForm.twoFactorEnabled}
                        onChange={(e) =>
                          setOwnerForm((p) => ({ ...p, twoFactorEnabled: e.target.checked }))
                        }
                        className="w-4 h-4 accent-emerald-600"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={savingOwnerProfile}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      {savingOwnerProfile ? 'Saving Profile...' : 'Save Owner Profile'}
                    </button>
                  </form>

                  {/* Email & Password Login Setup Card */}
                  <form
                    onSubmit={handleSaveOwnerPassword}
                    className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          Email &amp; Password Login
                        </h3>
                        <span
                          className={`text-xs font-semibold ${
                            ownerHasPassword ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {ownerHasPassword ? 'Enabled' : 'Not Set Yet'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {ownerHasPassword
                          ? `You can sign in to /super-admin anytime with ${ownerInfo.email} and your password, or continue using Google Sign-In.`
                          : `Your owner account (${ownerInfo.email}) currently only uses Google Sign-In. Set a password below to enable Email & Password login on /super-admin.`}
                      </p>
                    </div>

                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-950 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Login Details</span>
                      </p>
                      <p>Email: <span className="font-mono font-semibold">{ownerInfo.email}</span></p>
                      <p>Portal URL: <span className="font-mono font-semibold">/super-admin</span></p>
                    </div>

                    {ownerHasPassword && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Current Password
                        </label>
                        <input
                          type={showPwFields ? 'text' : 'password'}
                          required
                          value={pwForm.currentPassword}
                          onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                          placeholder="Enter current password"
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        New Login Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                        <input
                          type={showPwFields ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={pwForm.newPassword}
                          onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                          placeholder="Minimum 6 characters"
                          className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwFields((v) => !v)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                        >
                          {showPwFields ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        type={showPwFields ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={pwForm.confirmPassword}
                        onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                        placeholder="Re-enter password"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="w-full py-2.5 rounded-xl bg-emerald-950 hover:bg-emerald-900 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>
                        {savingPassword
                          ? 'Saving Password...'
                          : ownerHasPassword
                          ? 'Update Login Password'
                          : 'Enable Email & Password Login'}
                      </span>
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ================================================================= */}
      {/* QUICK SET / CHANGE OWNER PASSWORD MODAL                           */}
      {/* ================================================================= */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {ownerHasPassword ? 'Change Super Admin Password' : 'Set Super Admin Password'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Account: <span className="font-semibold text-slate-800">{ownerInfo.email}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOwnerPassword} className="space-y-3.5">
              {ownerHasPassword && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Current Password
                  </label>
                  <input
                    type={showPwFields ? 'text' : 'password'}
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password
                </label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                  placeholder="At least 6 characters"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password
                </label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  placeholder="Repeat new password"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={showPwFields}
                  onChange={(e) => setShowPwFields(e.target.checked)}
                />
                <span>Show password</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {savingPassword ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* COMPANY CREATE / EDIT MODAL                                       */}
      {/* ================================================================= */}
      {orgModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingOrg ? `Edit ${editingOrg.name}` : 'Create Tenant Company'}
              </h3>
              <button type="button" onClick={() => setOrgModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitOrgForm} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
                <input
                  required
                  value={orgForm.name}
                  onChange={(e) => setOrgForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Industry</label>
                <input
                  value={orgForm.industry}
                  onChange={(e) => setOrgForm((p) => ({ ...p, industry: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Country</label>
                <input
                  value={orgForm.country}
                  onChange={(e) => setOrgForm((p) => ({ ...p, country: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Plan Tier</label>
                <select
                  value={orgForm.planTier}
                  onChange={(e) => setOrgForm((p) => ({ ...p, planTier: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {(data?.plans ?? []).map((pl) => (
                    <option key={pl.tier} value={pl.tier}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Billing Cycle</label>
                <select
                  value={orgForm.billingCycle}
                  onChange={(e) => setOrgForm((p) => ({ ...p, billingCycle: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              {!editingOrg && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Owner Email (optional, defaults to you)
                  </label>
                  <input
                    type="email"
                    value={orgForm.ownerEmail}
                    onChange={(e) => setOrgForm((p) => ({ ...p, ownerEmail: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              {editingOrg && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={orgForm.status}
                      onChange={(e) => setOrgForm((p) => ({ ...p, status: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Grace Minutes</label>
                    <input
                      type="number"
                      min={0}
                      value={orgForm.graceMinutes}
                      onChange={(e) => setOrgForm((p) => ({ ...p, graceMinutes: Number(e.target.value) }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Shift Start</label>
                    <input
                      type="time"
                      value={orgForm.attendanceStartTime}
                      onChange={(e) => setOrgForm((p) => ({ ...p, attendanceStartTime: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Shift End</label>
                    <input
                      type="time"
                      value={orgForm.attendanceEndTime}
                      onChange={(e) => setOrgForm((p) => ({ ...p, attendanceEndTime: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Weekend Days</label>
                    <input
                      value={orgForm.weekendDays}
                      onChange={(e) => setOrgForm((p) => ({ ...p, weekendDays: e.target.value }))}
                      placeholder="Sat,Sun or Fri,Sat"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOrgModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  {editingOrg ? 'Save Changes' : 'Create Company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* USER CREATE / EDIT MODAL                                          */}
      {/* ================================================================= */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingUser ? `Edit ${editingUser.fullName}` : 'Create User Account'}
              </h3>
              <button type="button" onClick={() => setUserModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitUserForm} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={userForm.fullName}
                  onChange={(e) => setUserForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  value={userForm.phone}
                  onChange={(e) => setUserForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {editingUser ? 'Set / Reset Password (leave blank to keep)' : 'Login Password'}
                </label>
                <input
                  type="text"
                  required={!editingUser}
                  minLength={editingUser ? undefined : 6}
                  value={userForm.password}
                  onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Min 6 characters"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  {editingUser ? 'Save User' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PLAN CREATE / EDIT MODAL                                          */}
      {/* ================================================================= */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingPlan ? `Edit ${editingPlan.name}` : 'Create Pricing Tier'}
              </h3>
              <button type="button" onClick={() => setPlanModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitPlanForm} className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tier Slug</label>
                <input
                  required
                  disabled={Boolean(editingPlan)}
                  value={planForm.tier}
                  onChange={(e) => setPlanForm((p) => ({ ...p, tier: e.target.value }))}
                  placeholder="growth"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Display Name</label>
                <input
                  required
                  value={planForm.name}
                  onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Target Audience</label>
                <input
                  value={planForm.audience}
                  onChange={(e) => setPlanForm((p) => ({ ...p, audience: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly ($)</label>
                <input
                  type="number"
                  min={0}
                  value={planForm.monthlyPrice}
                  onChange={(e) => setPlanForm((p) => ({ ...p, monthlyPrice: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Annual / mo ($)</label>
                <input
                  type="number"
                  min={0}
                  value={planForm.annualPrice}
                  onChange={(e) => setPlanForm((p) => ({ ...p, annualPrice: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Employees</label>
                <input
                  type="number"
                  min={1}
                  value={planForm.maxEmployees}
                  onChange={(e) => setPlanForm((p) => ({ ...p, maxEmployees: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Storage Label</label>
                <input
                  value={planForm.storageLabel}
                  onChange={(e) => setPlanForm((p) => ({ ...p, storageLabel: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Features Summary</label>
                <textarea
                  rows={3}
                  value={planForm.featuresSummary}
                  onChange={(e) => setPlanForm((p) => ({ ...p, featuresSummary: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
