import React, { useMemo, useState } from 'react';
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
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarOff,
  CheckCircle2,
  CheckSquare,
  Clock,
  DollarSign,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  IdCard,
  MapPin,
  Megaphone,
  Pin,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv, formatCurrency } from '../../lib/exportCsv.ts';
import {
  formatRoleLabel,
  WEEKDAY_NAMES,
  type CompanyNoticeDTO,
  type CompanyPolicyDTO,
  type MemberDTO,
  type OrganizationDTO,
  type OrgRole,
} from '../../shared/types.ts';
import type { NavSectionId } from '../layout/AppShell.tsx';

export interface OverviewPayload {
  stats: {
    totalEmployees: number;
    activeEmployees: number;
    totalCustomers: number;
    totalLeads: number;
    activeDeals: number;
    totalRevenue: number;
    pipelineValue: number;
    pendingTasks: number;
    attendanceRate: number;
    conversionRate: number;
    pendingLeaves: number;
    unreadNotifications: number;
  };
  myActiveAttendance?: {
    id: number;
    checkInAt: string;
    location: string | null;
  } | null;
  stageBreakdown: Array<{ stage: string; count: number; value: number }>;
  monthlyPerformance: Array<{
    month: string;
    revenue: number;
    target: number;
    leads: number;
  }>;
  recentLeads: Array<{
    id: number;
    fullName: string;
    companyName: string | null;
    status: string;
    estimatedValue: number;
    score: number;
  }>;
  recentDeals: Array<{
    id: number;
    title: string;
    companyName: string | null;
    stage: string;
    value: number;
    probability: number;
  }>;
  pendingTaskItems: Array<{
    id: number;
    title: string;
    priority: string;
    status: string;
    dueDate: string | null;
  }>;
  upcomingEvents: Array<{
    id: number;
    title: string;
    category: string;
    startTime: string;
    location: string | null;
  }>;
  todayAttendance: Array<{
    id: number;
    memberId: number;
    status: string;
    checkInAt: string;
    location: string | null;
  }>;
  recentAudits: Array<{
    id: number;
    action: string;
    actorEmail: string | null;
    details: string | null;
    createdAt: string;
  }>;
}

interface AttendanceLite {
  id: number;
  memberId: number;
  date: string;
  checkInAt: string;
  checkOutAt: string | null;
  status: string;
  location: string | null;
  workMinutes: number;
}

interface DashboardViewProps {
  overview: OverviewPayload | null;
  organization: OrganizationDTO;
  currency: string;
  role: OrgRole;
  currentMember: MemberDTO | null;
  employees: MemberDTO[];
  attendanceRecords: AttendanceLite[];
  notices: CompanyNoticeDTO[];
  policies: CompanyPolicyDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNavigate: (section: NavSectionId) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function parseWeekendDays(raw?: string | null): string[] {
  if (!raw) return ['Sat', 'Sun'];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((d) => (WEEKDAY_NAMES as readonly string[]).includes(d));
}

function countWeekendDaysInCurrentMonth(weekendDays: string[]): number {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  let count = 0;
  for (let d = 1; d <= days; d++) {
    const name = WEEKDAY_NAMES[new Date(year, month, d).getDay()];
    if (weekendDays.includes(name)) count++;
  }
  return count;
}

function priorityClasses(priority: string): string {
  if (priority === 'Urgent') {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (priority === 'Important') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

export function DashboardView({
  overview,
  organization,
  currency,
  role,
  currentMember,
  employees,
  attendanceRecords,
  notices,
  policies,
  loading,
  onRefresh,
  onError,
  onNavigate,
}: DashboardViewProps) {
  const [dateRange, setDateRange] = useState<'30d' | '90d' | '6m'>('6m');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [showSalary, setShowSalary] = useState(true);
  const [payrollSearch, setPayrollSearch] = useState('');
  const [visibleWidgets, setVisibleWidgets] = useState({
    charts: true,
    payroll: true,
    dealsAndLeads: true,
    tasksAndMeetings: true,
    activity: true,
  });

  // Notice modal state (owner / admin / hr)
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<CompanyNoticeDTO | null>(null);
  const [nTitle, setNTitle] = useState('');
  const [nCategory, setNCategory] = useState('Announcement');
  const [nPriority, setNPriority] = useState<'Urgent' | 'Important' | 'Normal'>('Normal');
  const [nContent, setNContent] = useState('');
  const [nPinned, setNPinned] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);

  // Policy modal & reader state
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<CompanyPolicyDTO | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pCategory, setPCategory] = useState('HR & Leave');
  const [pSummary, setPSummary] = useState('');
  const [pContent, setPContent] = useState('');
  const [pEffectiveDate, setPEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [readingPolicy, setReadingPolicy] = useState<CompanyPolicyDTO | null>(null);

  const canManageCompanyComms = role === 'owner' || role === 'admin' || role === 'hr';

  const employeeMap = useMemo(() => {
    const map = new Map<number, MemberDTO>();
    employees.forEach((emp) => map.set(emp.id, emp));
    return map;
  }, [employees]);

  const myCode =
    currentMember?.employeeCode ||
    (currentMember ? `EMP-${100 + currentMember.id}` : 'EMP-000');
  const mySalary = currentMember?.monthlySalary ?? 0;
  const mySalaryCurrency = currentMember?.salaryCurrency || currency || 'USD';
  const myLocation =
    overview?.myActiveAttendance?.location ||
    currentMember?.workLocation ||
    'Headquarters';

  const myMonthlyAttendanceSummary = useMemo(() => {
    const now = new Date();
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const myMonthRecords = attendanceRecords.filter(
      (r) => r.memberId === currentMember?.id && r.date.startsWith(prefix),
    );
    const present = myMonthRecords.filter(
      (r) => r.status === 'present' || r.status === 'checked_out',
    ).length;
    const late = myMonthRecords.filter((r) => r.status === 'late').length;
    const totalMinutes = myMonthRecords.reduce((s, r) => s + (r.workMinutes || 0), 0);
    const weekends = countWeekendDaysInCurrentMonth(
      parseWeekendDays(organization.weekendDays),
    );
    return {
      present,
      late,
      weekends,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      chartData: [
        { name: 'Present', value: present, color: '#059669' },
        { name: 'Late', value: late, color: '#d97706' },
        { name: 'Weekends', value: weekends, color: '#64748b' },
      ].filter((d) => d.value > 0),
    };
  }, [attendanceRecords, currentMember?.id, organization.weekendDays]);

  const payrollRows = useMemo(() => {
    const q = payrollSearch.trim().toLowerCase();
    return employees.filter(
      (emp) =>
        !q ||
        emp.fullName.toLowerCase().includes(q) ||
        (emp.employeeCode ?? '').toLowerCase().includes(q) ||
        (emp.departmentName ?? '').toLowerCase().includes(q) ||
        formatRoleLabel(emp.role).toLowerCase().includes(q),
    );
  }, [employees, payrollSearch]);

  const totalPayroll = useMemo(
    () => employees.reduce((sum, emp) => sum + (emp.monthlySalary ?? 0), 0),
    [employees],
  );

  const openCreateNotice = () => {
    setEditingNotice(null);
    setNTitle('');
    setNCategory('Announcement');
    setNPriority('Normal');
    setNContent('');
    setNPinned(false);
    setNoticeModalOpen(true);
  };

  const openEditNotice = (n: CompanyNoticeDTO) => {
    setEditingNotice(n);
    setNTitle(n.title);
    setNCategory(n.category);
    setNPriority(
      n.priority === 'Urgent' || n.priority === 'Important' ? n.priority : 'Normal',
    );
    setNContent(n.content);
    setNPinned(n.isPinned);
    setNoticeModalOpen(true);
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNotice(true);
    try {
      const url = editingNotice
        ? `/api/org/notices/${editingNotice.id}`
        : '/api/org/notices';
      const res = await authFetch(
        url,
        {
          method: editingNotice ? 'PATCH' : 'POST',
          body: JSON.stringify({
            title: nTitle,
            category: nCategory,
            priority: nPriority,
            content: nContent,
            isPinned: nPinned,
          }),
        },
        organization.id,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save notice.');
      setNoticeModalOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save notice.');
    } finally {
      setSavingNotice(false);
    }
  };

  const handleDeleteNotice = async (id: number) => {
    try {
      const res = await authFetch(
        `/api/org/notices/${id}`,
        { method: 'DELETE' },
        organization.id,
      );
      if (!res.ok) throw new Error('Failed to delete notice.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to delete notice.');
    }
  };

  const openCreatePolicy = () => {
    setEditingPolicy(null);
    setPTitle('');
    setPCategory('HR & Leave');
    setPSummary('');
    setPContent('');
    setPEffectiveDate(new Date().toISOString().slice(0, 10));
    setPolicyModalOpen(true);
  };

  const openEditPolicy = (p: CompanyPolicyDTO) => {
    setEditingPolicy(p);
    setPTitle(p.title);
    setPCategory(p.category);
    setPSummary(p.summary);
    setPContent(p.content);
    setPEffectiveDate(p.effectiveDate);
    setPolicyModalOpen(true);
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const url = editingPolicy
        ? `/api/org/policies/${editingPolicy.id}`
        : '/api/org/policies';
      const res = await authFetch(
        url,
        {
          method: editingPolicy ? 'PATCH' : 'POST',
          body: JSON.stringify({
            title: pTitle,
            category: pCategory,
            summary: pSummary,
            content: pContent,
            effectiveDate: pEffectiveDate,
          }),
        },
        organization.id,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save policy.');
      setPolicyModalOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleDeletePolicy = async (id: number) => {
    try {
      const res = await authFetch(
        `/api/org/policies/${id}`,
        { method: 'DELETE' },
        organization.id,
      );
      if (!res.ok) throw new Error('Failed to delete policy.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to delete policy.');
    }
  };

  if (loading || !overview) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-2xl bg-emerald-900/15 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  const { stats } = overview;
  const isCheckedIn = Boolean(overview.myActiveAttendance);
  const formattedToday = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // REUSABLE PERSONAL IDENTITY HERO BANNER
  const heroBanner = (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-6 lg:p-7 shadow-md border border-emerald-800/60">
      <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-teal-300/10 blur-3xl" />

      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <div className="relative shrink-0">
            {currentMember?.avatarUrl ? (
              <img
                src={currentMember.avatarUrl}
                alt={currentMember.fullName}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-2xl object-cover ring-4 ring-emerald-400/35 shadow-lg"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-emerald-500/25 ring-4 ring-emerald-400/35 flex items-center justify-center font-display text-2xl font-bold text-white shadow-lg">
                {(currentMember?.fullName || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <span
              className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-emerald-950 ${
                isCheckedIn ? 'bg-emerald-400' : 'bg-slate-400'
              }`}
              title={isCheckedIn ? 'Checked In' : 'Not Checked In'}
            />
          </div>

          <div className="min-w-0 space-y-2">
            <div className="text-xs font-semibold tracking-wide text-emerald-300 uppercase">
              {formattedToday}
            </div>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-white">
              {getGreeting()}, {currentMember?.fullName || 'Team Member'}
            </h2>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 font-mono-num font-semibold text-white">
                <IdCard className="w-3.5 h-3.5 text-emerald-300" />
                {myCode}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/30 font-semibold text-emerald-100">
                <BadgeCheck className="w-3.5 h-3.5 text-emerald-300" />
                {formatRoleLabel(role)}
              </span>
              {currentMember?.jobTitle && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-emerald-50">
                  <Briefcase className="w-3.5 h-3.5 text-emerald-300" />
                  {currentMember.jobTitle}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-emerald-50">
                <Building2 className="w-3.5 h-3.5 text-emerald-300" />
                {currentMember?.departmentName || organization.name}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-emerald-50">
                <MapPin className="w-3.5 h-3.5 text-emerald-300" />
                {myLocation}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Personal Monthly Salary Tile & Quick Actions */}
        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <div className="px-4 py-3 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 min-w-[210px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-200 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                My Monthly Salary
              </span>
              <button
                type="button"
                onClick={() => setShowSalary((v) => !v)}
                className="text-emerald-200 hover:text-white transition-colors"
                aria-label={showSalary ? 'Hide salary' : 'Show salary'}
              >
                {showSalary ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="font-mono-num text-2xl font-bold text-white mt-1">
              {showSalary ? formatCurrency(mySalary, mySalaryCurrency) : '••••••••'}
            </div>
            <div className="text-[11px] text-emerald-200/90 mt-0.5">
              {mySalary > 0 ? `Paid monthly in ${mySalaryCurrency}` : 'Pending HR salary assignment'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-emerald-950 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{isCheckedIn ? 'View Shift' : 'Attendance'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors"
            >
              Edit Profile
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // REUSABLE COMPANY NOTICES & POLICIES SECTION (Visible to ALL roles)
  const noticesAndPoliciesSection = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* COMPANY NOTICES BOARD */}
      <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <Megaphone className="w-4.5 h-4.5 text-amber-700" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Company Notice Board
              </h3>
              <p className="text-xs text-slate-600">
                Official announcements from Main Admin &amp; HR
              </p>
            </div>
          </div>
          {canManageCompanyComms && (
            <button
              type="button"
              onClick={openCreateNotice}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Post Notice</span>
            </button>
          )}
        </div>

        {notices.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center">
            <Bell className="w-7 h-7 text-slate-400 mb-2" />
            <div className="text-sm font-semibold text-slate-800">No active notices right now</div>
            <p className="text-xs text-slate-600 mt-1 max-w-xs">
              {canManageCompanyComms
                ? 'Publish announcements, holiday schedules, or reminders so every employee sees them immediately.'
                : 'Any official announcement from Admin or HR will appear right here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {notices.map((notice) => (
              <div
                key={notice.id}
                className={`p-4 rounded-xl border transition-colors ${
                  notice.isPinned
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : 'bg-slate-50/60 border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {notice.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-bold uppercase">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${priorityClasses(
                          notice.priority,
                        )}`}
                      >
                        {notice.priority}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600">
                        {notice.category}
                      </span>
                    </div>
                    <h4 className="font-display text-sm font-bold text-slate-900">
                      {notice.title}
                    </h4>
                  </div>

                  {canManageCompanyComms && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditNotice(notice)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-emerald-700 hover:bg-white"
                        aria-label="Edit notice"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNotice(notice.id)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-white"
                        aria-label="Delete notice"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-700 leading-relaxed mt-2 whitespace-pre-line">
                  {notice.content}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-200/80 text-[11px] text-slate-600">
                  <span className="font-medium">
                    Posted by <strong className="text-slate-900">{notice.postedByName}</strong> ({notice.postedByRole})
                  </span>
                  <span className="font-mono-num">
                    {new Date(notice.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* COMPANY POLICIES HUB */}
      <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <BookOpen className="w-4.5 h-4.5 text-teal-700" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Company Policies
              </h3>
              <p className="text-xs text-slate-600">
                Attendance rules, leave policy, code of conduct &amp; handbooks
              </p>
            </div>
          </div>
          {canManageCompanyComms && (
            <button
              type="button"
              onClick={openCreatePolicy}
              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Policy</span>
            </button>
          )}
        </div>

        {policies.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center">
            <FileText className="w-7 h-7 text-slate-400 mb-2" />
            <div className="text-sm font-semibold text-slate-800">No company policies published yet</div>
            <p className="text-xs text-slate-600 mt-1 max-w-xs">
              {canManageCompanyComms
                ? 'Add attendance, remote work, or leave policies so every staff member can read them anytime.'
                : 'Your organization policies and guidelines will be listed here once published by HR or Admin.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {policies.map((policy) => (
              <div
                key={policy.id}
                className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 hover:border-teal-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold uppercase">
                        {policy.category}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-600">
                        Effective: {policy.effectiveDate}
                      </span>
                    </div>
                    <h4 className="font-display text-sm font-bold text-slate-900">
                      {policy.title}
                    </h4>
                  </div>

                  {canManageCompanyComms && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditPolicy(policy)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-white"
                        aria-label="Edit policy"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePolicy(policy.id)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-white"
                        aria-label="Delete policy"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                  {policy.summary}
                </p>

                <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-200/80">
                  <span className="text-[11px] text-slate-600">
                    Updated by <strong className="text-slate-800">{policy.updatedByName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReadingPolicy(policy)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-900"
                  >
                    Read Full Policy <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  // REUSABLE PAYROLL & PER-EMPLOYEE SALARY CARD (Main Admin, Company Admin, HR)
  const payrollOverviewCard = canManageCompanyComms ? (
    <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Payroll &amp; Employee Salary Breakdown
            </h3>
            <p className="text-xs text-slate-600">
              Visible exclusively to Main Admin, Company Admin &amp; HR Manager
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">
              Total Monthly Payroll
            </div>
            <div className="font-mono-num text-lg font-bold text-emerald-900">
              {showSalary ? formatCurrency(totalPayroll, currency) : '••••••••'}
            </div>
          </div>
          <input
            type="search"
            value={payrollSearch}
            onChange={(e) => setPayrollSearch(e.target.value)}
            placeholder="Filter staff..."
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            Edit Salaries
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-700">
            <tr>
              <th className="py-2.5 px-4 font-bold">Employee</th>
              <th className="py-2.5 px-4 font-bold">ID</th>
              <th className="py-2.5 px-4 font-bold">Role</th>
              <th className="py-2.5 px-4 font-bold">Department</th>
              <th className="py-2.5 px-4 font-bold">Location</th>
              <th className="py-2.5 px-4 font-bold text-right">Monthly Salary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payrollRows.map((emp) => (
              <tr key={emp.id} className="hover:bg-emerald-50/40">
                <td className="py-2.5 px-4">
                  <div className="font-semibold text-slate-900">{emp.fullName}</div>
                  <div className="text-[11px] text-slate-600">{emp.jobTitle}</div>
                </td>
                <td className="py-2.5 px-4 font-mono-num font-medium text-slate-700">
                  {emp.employeeCode || `EMP-${100 + emp.id}`}
                </td>
                <td className="py-2.5 px-4 text-emerald-800 font-semibold">
                  {formatRoleLabel(emp.role)}
                </td>
                <td className="py-2.5 px-4 text-slate-700">
                  {emp.departmentName || 'Unassigned'}
                </td>
                <td className="py-2.5 px-4 text-slate-700">
                  {emp.workLocation || 'Headquarters'}
                </td>
                <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900">
                  {showSalary
                    ? formatCurrency(emp.monthlySalary ?? 0, emp.salaryCurrency || currency)
                    : '••••••'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ) : null;

  // SHARED MODALS FOR NOTICES & POLICIES
  const sharedModals = (
    <>
      {/* NOTICE CREATE / EDIT MODAL */}
      {noticeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55">
          <form
            onSubmit={handleSaveNotice}
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editingNotice ? 'Edit Company Notice' : 'Publish Company Notice'}
                </h3>
                <p className="text-[11px] text-slate-600">
                  Shown directly on every employee&apos;s dashboard
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Notice Title *</label>
              <input
                type="text"
                required
                value={nTitle}
                onChange={(e) => setNTitle(e.target.value)}
                placeholder="e.g., Office Closed This Friday for Annual Retreat"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Category</label>
                <select
                  value={nCategory}
                  onChange={(e) => setNCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="Announcement">Announcement</option>
                  <option value="HR Update">HR Update</option>
                  <option value="Holiday">Holiday</option>
                  <option value="Payroll">Payroll</option>
                  <option value="Operations">Operations</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Priority</label>
                <select
                  value={nPriority}
                  onChange={(e) =>
                    setNPriority(e.target.value as 'Urgent' | 'Important' | 'Normal')
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Message *</label>
              <textarea
                rows={4}
                required
                value={nContent}
                onChange={(e) => setNContent(e.target.value)}
                placeholder="Write clear details for your team..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={nPinned}
                onChange={(e) => setNPinned(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>Pin this notice to the top of the board</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-800 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNotice}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
              >
                {savingNotice ? 'Publishing...' : editingNotice ? 'Save Changes' : 'Publish Notice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* POLICY CREATE / EDIT MODAL */}
      {policyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55">
          <form
            onSubmit={handleSavePolicy}
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editingPolicy ? 'Edit Company Policy' : 'Add Company Policy'}
                </h3>
                <p className="text-[11px] text-slate-600">
                  Accessible to all employees directly on their dashboard
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Policy Title *</label>
              <input
                type="text"
                required
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="e.g., Attendance & Late Request Policy"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Category</label>
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="HR & Leave">HR &amp; Leave</option>
                  <option value="Attendance">Attendance</option>
                  <option value="Compensation">Compensation</option>
                  <option value="Code of Conduct">Code of Conduct</option>
                  <option value="Remote Work">Remote Work</option>
                  <option value="Security">Security</option>
                  <option value="General">General</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Effective Date</label>
                <input
                  type="date"
                  required
                  value={pEffectiveDate}
                  onChange={(e) => setPEffectiveDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Short Summary *</label>
              <input
                type="text"
                required
                value={pSummary}
                onChange={(e) => setPSummary(e.target.value)}
                placeholder="Brief 1-sentence overview shown on the policy card"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Full Policy Details *</label>
              <textarea
                rows={6}
                required
                value={pContent}
                onChange={(e) => setPContent(e.target.value)}
                placeholder="Write the complete policy terms, rules, and exceptions..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-800 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPolicy}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold disabled:opacity-50"
              >
                {savingPolicy ? 'Saving...' : editingPolicy ? 'Save Policy' : 'Publish Policy'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FULL POLICY READER MODAL */}
      {readingPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold uppercase">
                    {readingPolicy.category}
                  </span>
                  <span className="font-mono-num text-xs text-slate-600">
                    Effective: {readingPolicy.effectiveDate}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {readingPolicy.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingPolicy(null)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 text-xs font-medium text-teal-950">
              {readingPolicy.summary}
            </div>

            <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {readingPolicy.content}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs text-slate-600">
              <span>Last updated by <strong className="text-slate-900">{readingPolicy.updatedByName}</strong></span>
              <button
                type="button"
                onClick={() => setReadingPolicy(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // ============================================================================
  // EMPLOYEE SELF-SERVICE VISUAL DASHBOARD
  // ============================================================================
  if (role === 'employee') {
    const annualLeft = currentMember?.annualLeaveBalance ?? 18;
    const sickLeft = currentMember?.sickLeaveBalance ?? 10;
    const casualLeft = currentMember?.casualLeaveBalance ?? 7;

    const employeeCards = [
      {
        label: 'My Shift Status',
        value: isCheckedIn ? 'Checked In' : 'Off Shift',
        meta: isCheckedIn
          ? `Started ${new Date(overview.myActiveAttendance!.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : 'Click Check In above to start shift',
        icon: Clock,
        tone: isCheckedIn
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-slate-100 border-slate-200 text-slate-700',
        onClick: () => onNavigate('attendance'),
      },
      {
        label: 'Monthly Salary',
        value: showSalary ? formatCurrency(mySalary, mySalaryCurrency) : '••••••',
        meta: `${mySalaryCurrency} · Net monthly rate`,
        icon: DollarSign,
        tone: 'bg-teal-50 border-teal-200 text-teal-700',
        onClick: () => setShowSalary((v) => !v),
      },
      {
        label: 'My Pending Tasks',
        value: String(stats.pendingTasks),
        meta: stats.pendingTasks === 0 ? 'All caught up!' : 'Assigned deliverables',
        icon: CheckSquare,
        tone: 'bg-indigo-50 border-indigo-200 text-indigo-700',
        onClick: () => onNavigate('tasks'),
      },
      {
        label: 'Upcoming Meetings',
        value: String(overview.upcomingEvents.length),
        meta: 'Scheduled calendar events',
        icon: Calendar,
        tone: 'bg-amber-50 border-amber-200 text-amber-700',
        onClick: () => onNavigate('calendar'),
      },
    ];

    return (
      <div className="space-y-6">
        {heroBanner}

        {/* Vivid KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {employeeCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    {card.label}
                  </span>
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${card.tone}`}>
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-3">
                  {card.value}
                </div>
                <div className="text-xs font-medium text-emerald-700 mt-1">{card.meta}</div>
              </button>
            );
          })}
        </div>

        {/* Visual Attendance Summary + Leave Progress Bars */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Monthly Attendance Overview
                </h3>
                <p className="text-xs text-slate-600">
                  Live breakdown for {new Date().toLocaleString(undefined, { month: 'long', year: 'numeric' })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Open Calendar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={
                        myMonthlyAttendanceSummary.chartData.length > 0
                          ? myMonthlyAttendanceSummary.chartData
                          : [{ name: 'No logs yet', value: 1, color: '#e2e8f0' }]
                      }
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {(myMonthlyAttendanceSummary.chartData.length > 0
                        ? myMonthlyAttendanceSummary.chartData
                        : [{ name: 'No logs yet', value: 1, color: '#e2e8f0' }]
                      ).map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="font-semibold text-emerald-900 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Present Days
                  </span>
                  <span className="font-mono-num text-sm font-bold text-emerald-900">
                    {myMonthlyAttendanceSummary.present}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="font-semibold text-amber-900 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> Late Days
                  </span>
                  <span className="font-mono-num text-sm font-bold text-amber-900">
                    {myMonthlyAttendanceSummary.late}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100 border border-slate-200">
                  <span className="font-semibold text-slate-800 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Weekends
                  </span>
                  <span className="font-mono-num text-sm font-bold text-slate-900">
                    {myMonthlyAttendanceSummary.weekends}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-slate-600 pt-1">
                  Logged hours this month:{' '}
                  <strong className="font-mono-num text-slate-900">
                    {myMonthlyAttendanceSummary.totalHours}h
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    My Leave Balances
                  </h3>
                  <p className="text-xs text-slate-600">
                    {stats.pendingLeaves} pending leave application(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('leaves')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800"
                >
                  Apply Leave
                </button>
              </div>

              <div className="space-y-4">
                {[
                  { label: 'Annual Leave', value: annualLeft, max: 18, bar: 'bg-emerald-600', text: 'text-emerald-800' },
                  { label: 'Sick Leave', value: sickLeft, max: 10, bar: 'bg-teal-600', text: 'text-teal-800' },
                  { label: 'Casual Leave', value: casualLeft, max: 7, bar: 'bg-amber-500', text: 'text-amber-800' },
                ].map((item) => {
                  const pct = Math.min(100, Math.round((item.value / Math.max(item.max, item.value, 1)) * 100));
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">{item.label}</span>
                        <span className={`font-mono-num font-bold ${item.text}`}>
                          {item.value} / {item.max} days left
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${item.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>Work Weekends: <strong className="text-slate-900">{organization.weekendDays || 'Sat,Sun'}</strong></span>
              <span className="font-mono-num">
                Shift: {organization.attendanceStartTime} – {organization.attendanceEndTime}
              </span>
            </div>
          </div>
        </div>

        {/* Company Notices & Company Policies */}
        {noticesAndPoliciesSection}

        {/* Assigned Tasks, Today's Attendance & Upcoming Meetings */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-emerald-600" />
                My Assigned Tasks
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Open tasks
              </button>
            </div>
            {overview.pendingTaskItems.length === 0 ? (
              <div className="py-6 px-3 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-emerald-900">All caught up!</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">No pending tasks assigned to you.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.pendingTaskItems.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{task.title}</div>
                      <div className="text-xs text-slate-600">
                        {task.status} · {task.priority} Priority
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-slate-600 shrink-0">
                      {task.dueDate || 'No date'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                My Attendance Today
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Full log
              </button>
            </div>
            {overview.todayAttendance.length === 0 ? (
              <div className="py-6 px-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center">
                <Clock className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-800">Not checked in today</p>
                <p className="text-[11px] text-slate-600 mt-0.5">Use the green Check In button above.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.todayAttendance.map((att) => (
                  <div key={att.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-800 font-semibold">{att.location || 'Headquarters'}</span>
                    <span
                      className={`font-mono-num font-bold capitalize ${
                        att.status === 'late' ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {new Date(att.checkInAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {att.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                Upcoming Meetings
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Calendar
              </button>
            </div>
            {overview.upcomingEvents.length === 0 ? (
              <div className="py-6 px-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center">
                <Calendar className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-800">No upcoming meetings</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{ev.title}</div>
                      <div className="text-slate-600 truncate">
                        {ev.category} · {ev.location || 'Virtual'}
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-emerald-700 shrink-0">
                      {ev.startTime.replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {sharedModals}
      </div>
    );
  }

  // ============================================================================
  // HR MANAGER DASHBOARD
  // ============================================================================
  if (role === 'hr') {
    const hrCards = [
      {
        label: 'Total Employees',
        value: String(stats.totalEmployees),
        meta: `${stats.activeEmployees} active staff`,
        icon: UserCheck,
        onClick: () => onNavigate('employees'),
      },
      {
        label: 'Monthly Payroll',
        value: showSalary ? formatCurrency(totalPayroll, currency) : '••••••',
        meta: 'Total staff compensation',
        icon: Wallet,
        onClick: () => onNavigate('employees'),
      },
      {
        label: 'Attendance Rate',
        value: `${stats.attendanceRate}%`,
        meta: `${overview.todayAttendance.length} checked in today`,
        icon: Clock,
        onClick: () => onNavigate('attendance'),
      },
      {
        label: 'Pending Leave Requests',
        value: String(stats.pendingLeaves),
        meta: 'Awaiting HR approval',
        icon: CalendarOff,
        onClick: () => onNavigate('leaves'),
      },
    ];

    return (
      <div className="space-y-6">
        {heroBanner}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {hrCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{card.label}</span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                    <Icon className="w-4.5 h-4.5 text-emerald-700" />
                  </div>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-3">
                  {card.value}
                </div>
                <div className="text-xs font-medium text-emerald-700 mt-1">{card.meta}</div>
              </button>
            );
          })}
        </div>

        {noticesAndPoliciesSection}
        {payrollOverviewCard}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Today&apos;s Workforce Attendance
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Attendance desk
              </button>
            </div>
            {overview.todayAttendance.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">No check-ins recorded today.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.todayAttendance.map((att) => {
                  const emp = employeeMap.get(att.memberId);
                  return (
                    <div key={att.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-900 font-semibold">
                        {emp?.fullName || `Member #${att.memberId}`}{' '}
                        <span className="font-mono-num text-slate-500 font-normal">
                          ({emp?.employeeCode || `EMP-${100 + att.memberId}`})
                        </span>
                      </span>
                      <span
                        className={`font-mono-num font-bold capitalize ${
                          att.status === 'late' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {new Date(att.checkInAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {att.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Upcoming HR &amp; Team Meetings
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Open calendar
              </button>
            </div>
            {overview.upcomingEvents.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">No upcoming meetings.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{ev.title}</div>
                      <div className="text-slate-600">
                        {ev.category} · {ev.location || 'Virtual'}
                      </div>
                    </div>
                    <span className="font-mono-num text-emerald-700 font-bold">
                      {ev.startTime.replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {sharedModals}
      </div>
    );
  }

  // ============================================================================
  // LINE MANAGER / DOTTED SUPERVISOR / SUPERVISOR / TEAM LEADER DASHBOARD
  // ============================================================================
  if (
    role === 'line_manager' ||
    role === 'dotted_supervisor' ||
    role === 'supervisor' ||
    role === 'team_leader'
  ) {
    const isAttendanceFocused =
      role === 'line_manager' || role === 'dotted_supervisor' || role === 'supervisor';

    const roleCards = [
      {
        label: 'Team Tasks Pending',
        value: String(stats.pendingTasks),
        meta: 'Active deliverables',
        icon: CheckSquare,
        onClick: () => onNavigate('tasks'),
      },
      {
        label: isAttendanceFocused ? 'Team Attendance Rate' : 'Active Deals',
        value: isAttendanceFocused ? `${stats.attendanceRate}%` : String(stats.activeDeals),
        meta: isAttendanceFocused
          ? `${overview.todayAttendance.length} checked in today`
          : `${stats.conversionRate}% lead conversion`,
        icon: isAttendanceFocused ? Clock : Briefcase,
        onClick: () => onNavigate(isAttendanceFocused ? 'attendance' : 'pipeline'),
      },
      {
        label: isAttendanceFocused ? 'Leave Approvals' : 'Total Leads',
        value: isAttendanceFocused ? String(stats.pendingLeaves) : String(stats.totalLeads),
        meta: isAttendanceFocused ? 'Requests awaiting review' : 'Active prospects',
        icon: isAttendanceFocused ? CalendarOff : Target,
        onClick: () => onNavigate(isAttendanceFocused ? 'leaves' : 'leads'),
      },
      {
        label: 'Scheduled Meetings',
        value: String(overview.upcomingEvents.length),
        meta: 'Team syncs & reviews',
        icon: FolderKanban,
        onClick: () => onNavigate('calendar'),
      },
    ];

    return (
      <div className="space-y-6">
        {heroBanner}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {roleCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{card.label}</span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                    <Icon className="w-4.5 h-4.5 text-emerald-700" />
                  </div>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-3">
                  {card.value}
                </div>
                <div className="text-xs font-medium text-emerald-700 mt-1">{card.meta}</div>
              </button>
            );
          })}
        </div>

        {noticesAndPoliciesSection}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Active Team Tasks
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Manage tasks
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.pendingTaskItems.length === 0 ? (
                <p className="text-xs text-slate-600 py-5 text-center">All tasks completed.</p>
              ) : (
                overview.pendingTaskItems.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{task.title}</div>
                      <div className="text-xs text-slate-600">
                        {task.status} · {task.priority} Priority
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-slate-600">
                      {task.dueDate || 'No date'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Active Pipeline Deals
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Open pipeline
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.recentDeals.length === 0 ? (
                <p className="text-xs text-slate-600 py-5 text-center">No active deals.</p>
              ) : (
                overview.recentDeals.map((deal) => (
                  <div key={deal.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{deal.title}</div>
                      <div className="text-xs text-slate-600">
                        {deal.companyName || 'Account'} · {deal.stage}
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-emerald-700">
                      {formatCurrency(deal.value, currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {sharedModals}
      </div>
    );
  }

  // ============================================================================
  // MAIN ADMIN / COMPANY ADMIN / MANAGER / SALES REP EXECUTIVE DASHBOARD
  // ============================================================================
  const kpiCards = [
    {
      label: 'Total Revenue (Won)',
      value: formatCurrency(stats.totalRevenue, currency),
      meta: `Pipeline ${formatCurrency(stats.pipelineValue, currency)}`,
      icon: DollarSign,
      onClick: () => onNavigate('deals'),
    },
    {
      label: 'Active Deals',
      value: String(stats.activeDeals),
      meta: `${stats.conversionRate}% lead conversion`,
      icon: Briefcase,
      onClick: () => onNavigate('pipeline'),
    },
    {
      label: 'Total Leads',
      value: String(stats.totalLeads),
      meta: 'Scored prospects',
      icon: Target,
      onClick: () => onNavigate('leads'),
    },
    {
      label: 'Total Customers',
      value: String(stats.totalCustomers),
      meta: 'Active CRM contacts',
      icon: Users,
      onClick: () => onNavigate('contacts'),
    },
    {
      label: 'Total Employees',
      value: String(stats.totalEmployees),
      meta: `${stats.activeEmployees} active seats`,
      icon: UserCheck,
      onClick: () => onNavigate('employees'),
    },
    {
      label: 'Attendance Rate',
      value: `${stats.attendanceRate}%`,
      meta: `${overview.todayAttendance.length} checked in today`,
      icon: Clock,
      onClick: () => onNavigate('attendance'),
    },
    {
      label: 'Pending Tasks',
      value: String(stats.pendingTasks),
      meta: 'Active deliverables',
      icon: CheckSquare,
      onClick: () => onNavigate('tasks'),
    },
    {
      label: 'Leave Requests',
      value: String(stats.pendingLeaves),
      meta: 'Awaiting review',
      icon: CalendarOff,
      onClick: () => onNavigate('leaves'),
    },
  ];

  const chartSeries =
    dateRange === '30d'
      ? overview.monthlyPerformance.slice(-2)
      : dateRange === '90d'
        ? overview.monthlyPerformance.slice(-3)
        : overview.monthlyPerformance;

  const handleExportDashboard = () => {
    downloadCsv('company-dashboard-summary.csv', [
      { Metric: 'Total Revenue', Value: stats.totalRevenue },
      { Metric: 'Pipeline Value', Value: stats.pipelineValue },
      { Metric: 'Total Employees', Value: stats.totalEmployees },
      { Metric: 'Active Employees', Value: stats.activeEmployees },
      { Metric: 'Monthly Payroll', Value: canManageCompanyComms ? totalPayroll : 0 },
      { Metric: 'Total Customers', Value: stats.totalCustomers },
      { Metric: 'Total Leads', Value: stats.totalLeads },
      { Metric: 'Active Deals', Value: stats.activeDeals },
      { Metric: 'Attendance Rate (%)', Value: stats.attendanceRate },
    ]);
  };

  return (
    <div className="space-y-6">
      {heroBanner}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>
            {role === 'owner' || role === 'admin'
              ? 'Company Main Admin Executive Controls'
              : 'Workspace Executive Overview'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg text-xs">
            {(
              [
                { id: '30d', label: '30 Days' },
                { id: '90d', label: '90 Days' },
                { id: '6m', label: '6 Months' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateRange(opt.id)}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  dateRange === opt.id
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
            <span>Widgets</span>
          </button>

          <button
            type="button"
            onClick={handleExportDashboard}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {customizeOpen && (
        <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-6 text-xs shadow-xs">
          <span className="font-bold text-slate-900">Visible Dashboard Sections:</span>
          {(
            [
              { key: 'charts', label: 'Revenue & Pipeline Charts' },
              { key: 'payroll', label: 'Payroll & Salary Breakdown' },
              { key: 'dealsAndLeads', label: 'Recent Leads & Deals' },
              { key: 'tasksAndMeetings', label: 'Tasks & Meetings' },
              { key: 'activity', label: 'Attendance & Audit Feed' },
            ] as const
          ).map((item) => (
            <label key={item.key} className="flex items-center gap-2 text-slate-800 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={visibleWidgets[item.key]}
                onChange={(e) =>
                  setVisibleWidgets((prev) => ({
                    ...prev,
                    [item.key]: e.target.checked,
                  }))
                }
                className="accent-emerald-600"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      )}

      {/* 8 KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="group text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-600 group-hover:text-slate-900 transition-colors">
                  {card.label}
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                  <Icon className="w-4.5 h-4.5 text-emerald-700" />
                </div>
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 mt-3">
                {card.value}
              </div>
              <div className="text-xs font-medium text-emerald-700 mt-1">{card.meta}</div>
            </button>
          );
        })}
      </div>

      {/* Notices & Company Policies */}
      {noticesAndPoliciesSection}

      {/* Payroll Breakdown (Admin / Owner) */}
      {visibleWidgets.payroll && payrollOverviewCard}

      {/* Analytics Charts */}
      {visibleWidgets.charts && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Monthly Revenue Performance
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Closed revenue vs. monthly target
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-emerald-600 inline-block" />
                  Revenue
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-teal-500 inline-block" />
                  Target
                </span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries}>
                  <defs>
                    <linearGradient id="revGradGreen" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16a34a" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" stroke="#475569" fontSize={12} />
                  <YAxis stroke="#475569" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#16a34a"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#revGradGreen)"
                    name="Revenue"
                  />
                  <Area
                    type="monotone"
                    dataKey="target"
                    stroke="#0d9488"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                    name="Target"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Pipeline Stage Value
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Deal distribution across Kanban stages
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.stageBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="stage" stroke="#475569" fontSize={10} />
                  <YAxis stroke="#475569" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="value" fill="#16a34a" radius={[4, 4, 0, 0]} name="Stage Value" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recent Leads & Deals */}
      {visibleWidgets.dealsAndLeads && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">Recent Leads</h3>
              <button
                type="button"
                onClick={() => onNavigate('leads')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                View all
              </button>
            </div>
            {overview.recentLeads.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">No leads captured yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.recentLeads.map((lead) => (
                  <div key={lead.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {lead.fullName}
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {lead.companyName || 'Direct'} · {lead.status} · Score {lead.score}
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-slate-900 shrink-0">
                      {formatCurrency(lead.estimatedValue, currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">Active Deals</h3>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Open pipeline
              </button>
            </div>
            {overview.recentDeals.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">No deals in pipeline.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.recentDeals.map((deal) => (
                  <div key={deal.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{deal.title}</div>
                      <div className="text-xs text-slate-600 truncate">
                        {deal.companyName || 'Account'} · {deal.stage} · {deal.probability}% prob
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-emerald-700 shrink-0">
                      {formatCurrency(deal.value, currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tasks & Upcoming Meetings */}
      {visibleWidgets.tasksAndMeetings && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">Pending Tasks</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Manage tasks
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.pendingTaskItems.length === 0 ? (
                <p className="text-xs text-slate-600 py-5 text-center">All tasks completed.</p>
              ) : (
                overview.pendingTaskItems.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-900 font-semibold truncate">
                        {task.title}
                      </div>
                      <div className="text-xs text-slate-600">
                        {task.status} · {task.priority} Priority
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-slate-600 shrink-0">
                      {task.dueDate || 'No date'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Upcoming Meetings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Open calendar
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.upcomingEvents.length === 0 ? (
                <p className="text-xs text-slate-600 py-5 text-center">No scheduled meetings.</p>
              ) : (
                overview.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-900 font-semibold truncate">{ev.title}</div>
                      <div className="text-xs text-slate-600 truncate">
                        {ev.category} · {ev.location || 'Virtual'}
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-emerald-700 font-bold shrink-0">
                      {ev.startTime.replace('T', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attendance & Activity */}
      {visibleWidgets.activity && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Today&apos;s Attendance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                Attendance desk
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.todayAttendance.length === 0 ? (
                <p className="text-xs text-slate-600 py-5 text-center">
                  No check-ins recorded today.
                </p>
              ) : (
                overview.todayAttendance.map((att) => {
                  const emp = employeeMap.get(att.memberId);
                  return (
                    <div key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-900 font-semibold">
                        {emp?.fullName || `Member #${att.memberId}`}{' '}
                        <span className="font-mono-num text-slate-500 font-normal">
                          ({emp?.employeeCode || `EMP-${100 + att.memberId}`})
                        </span>
                      </div>
                      <div className="font-mono-num text-xs text-slate-700">
                        {new Date(att.checkInAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        ·{' '}
                        <span
                          className={`capitalize font-bold ${
                            att.status === 'late' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {att.status}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Workspace Audit Activity
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.recentAudits.length === 0 ? (
                <p className="text-xs text-slate-600 py-5 text-center">
                  No audit events logged yet.
                </p>
              ) : (
                overview.recentAudits.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {log.details || log.action}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {log.actorEmail || 'System'}
                      </div>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-500 shrink-0">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {sharedModals}
    </div>
  );
}
