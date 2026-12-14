import React, { useState } from 'react';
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
  Briefcase,
  Calendar,
  CalendarOff,
  CheckSquare,
  Clock,
  DollarSign,
  Download,
  FolderKanban,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { downloadCsv, formatCurrency } from '../../lib/exportCsv.ts';
import type { MemberDTO, OrgRole } from '../../shared/types.ts';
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

interface DashboardViewProps {
  overview: OverviewPayload | null;
  currency: string;
  role: OrgRole;
  currentMember: MemberDTO | null;
  loading: boolean;
  onNavigate: (section: NavSectionId) => void;
}

export function DashboardView({
  overview,
  currency,
  role,
  currentMember,
  loading,
  onNavigate,
}: DashboardViewProps) {
  const [dateRange, setDateRange] = useState<'30d' | '90d' | '6m'>('6m');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [visibleWidgets, setVisibleWidgets] = useState({
    charts: true,
    dealsAndLeads: true,
    tasksAndMeetings: true,
    activity: true,
  });

  if (loading || !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  const { stats } = overview;

  // ISOLATED EMPLOYEE DASHBOARD
  if (role === 'employee') {
    const employeeCards = [
      {
        label: 'My Shift Status',
        value: overview.myActiveAttendance ? 'Checked In' : 'Not Checked In',
        meta: overview.myActiveAttendance
          ? `Started ${new Date(overview.myActiveAttendance.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : 'Click Check In above to start shift',
        icon: Clock,
        onClick: () => onNavigate('attendance'),
      },
      {
        label: 'My Pending Tasks',
        value: String(stats.pendingTasks),
        meta: 'Assigned deliverables',
        icon: CheckSquare,
        onClick: () => onNavigate('tasks'),
      },
      {
        label: 'Annual Leave Balance',
        value: `${currentMember?.annualLeaveBalance ?? 18} days`,
        meta: `${stats.pendingLeaves} pending leave request(s)`,
        icon: CalendarOff,
        onClick: () => onNavigate('leaves'),
      },
      {
        label: 'Upcoming Meetings',
        value: String(overview.upcomingEvents.length),
        meta: 'Scheduled calendar events',
        icon: Calendar,
        onClick: () => onNavigate('calendar'),
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Employee Self-Service Dashboard
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your personal attendance, assigned tasks, leave balances, and schedule
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-emerald-700"
          >
            Change Password &amp; Profile
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {employeeCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 transition-all shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">{card.label}</span>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-emerald-600" />
                  </div>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-2">
                  {card.value}
                </div>
                <div className="text-xs text-emerald-700 mt-1">{card.meta}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                My Assigned Tasks
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Open tasks
              </button>
            </div>
            {overview.pendingTaskItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No pending tasks assigned.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.pendingTaskItems.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{task.title}</div>
                      <div className="text-xs text-slate-500">
                        {task.status} · {task.priority} Priority
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-slate-500">
                      {task.dueDate || 'No due date'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                My Attendance Today
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Full log
              </button>
            </div>
            {overview.todayAttendance.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No check-in recorded today yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.todayAttendance.map((att) => (
                  <div key={att.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-700 font-medium">{att.location || 'Workspace'}</span>
                    <span className="font-mono-num text-emerald-700 font-semibold">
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
        </div>
      </div>
    );
  }

  // ISOLATED HR DASHBOARD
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
      {
        label: 'Scheduled Meetings',
        value: String(overview.upcomingEvents.length),
        meta: 'HR & interviews calendar',
        icon: Calendar,
        onClick: () => onNavigate('calendar'),
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              HR &amp; People Operations Dashboard
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Employee onboarding, directory management, attendance tracking, and leave approvals
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('employees')}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white"
            >
              Manage Employees
            </button>
            <button
              type="button"
              onClick={() => onNavigate('leaves')}
              className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
            >
              Review Leaves
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {hrCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 transition-all shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">{card.label}</span>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-emerald-600" />
                  </div>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-2">
                  {card.value}
                </div>
                <div className="text-xs text-emerald-700 mt-1">{card.meta}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Today&apos;s Workforce Attendance
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Attendance desk
              </button>
            </div>
            {overview.todayAttendance.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No check-ins recorded today.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.todayAttendance.map((att) => (
                  <div key={att.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-800 font-medium">
                      Member #{att.memberId} · {att.location || 'Office'}
                    </span>
                    <span
                      className={`font-mono-num font-semibold ${
                        att.status === 'late' ? 'text-amber-600' : 'text-emerald-700'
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

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Upcoming HR &amp; Team Meetings
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Open calendar
              </button>
            </div>
            {overview.upcomingEvents.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No upcoming meetings.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{ev.title}</div>
                      <div className="text-slate-500">
                        {ev.category} · {ev.location || 'Virtual'}
                      </div>
                    </div>
                    <span className="font-mono-num text-emerald-700 font-medium">
                      {ev.startTime.replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ISOLATED SUPERVISOR OR TEAM LEADER DASHBOARD
  if (role === 'supervisor' || role === 'team_leader') {
    const isSupervisor = role === 'supervisor';
    const roleCards = [
      {
        label: 'Team Tasks Pending',
        value: String(stats.pendingTasks),
        meta: 'Active deliverables',
        icon: CheckSquare,
        onClick: () => onNavigate('tasks'),
      },
      {
        label: isSupervisor ? 'Team Attendance Rate' : 'Active Deals',
        value: isSupervisor ? `${stats.attendanceRate}%` : String(stats.activeDeals),
        meta: isSupervisor
          ? `${overview.todayAttendance.length} checked in today`
          : `${stats.conversionRate}% lead conversion`,
        icon: isSupervisor ? Clock : Briefcase,
        onClick: () => onNavigate(isSupervisor ? 'attendance' : 'pipeline'),
      },
      {
        label: isSupervisor ? 'Leave Approvals' : 'Total Leads',
        value: isSupervisor ? String(stats.pendingLeaves) : String(stats.totalLeads),
        meta: isSupervisor ? 'Requests awaiting review' : 'Active prospects',
        icon: isSupervisor ? CalendarOff : Target,
        onClick: () => onNavigate(isSupervisor ? 'leaves' : 'leads'),
      },
      {
        label: 'Projects & Meetings',
        value: String(overview.upcomingEvents.length),
        meta: 'Scheduled team syncs',
        icon: FolderKanban,
        onClick: () => onNavigate('projects'),
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {isSupervisor ? 'Supervisor Operations Dashboard' : 'Team Leader Delivery Dashboard'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSupervisor
                ? 'Oversee team attendance, leave approvals, project tasks, and sales pipeline'
                : 'Coordinate team tasks, project milestones, client follow-ups, and meetings'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {roleCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 transition-all shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">{card.label}</span>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-emerald-600" />
                  </div>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 mt-2">
                  {card.value}
                </div>
                <div className="text-xs text-emerald-700 mt-1">{card.meta}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Active Team Tasks
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Manage tasks
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.pendingTaskItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">All tasks completed.</p>
              ) : (
                overview.pendingTaskItems.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{task.title}</div>
                      <div className="text-xs text-slate-500">
                        {task.status} · {task.priority} Priority
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-slate-500">
                      {task.dueDate || 'No due date'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Active Pipeline Deals
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Open pipeline
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.recentDeals.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">No active deals.</p>
              ) : (
                overview.recentDeals.map((deal) => (
                  <div key={deal.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{deal.title}</div>
                      <div className="text-xs text-slate-500">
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
      </div>
    );
  }

  // MAIN ADMIN / OWNER / MANAGER / SALES REP EXECUTIVE DASHBOARD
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
      { Metric: 'Total Customers', Value: stats.totalCustomers },
      { Metric: 'Total Leads', Value: stats.totalLeads },
      { Metric: 'Active Deals', Value: stats.activeDeals },
      { Metric: 'Attendance Rate (%)', Value: stats.attendanceRate },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {role === 'owner' || role === 'admin'
                ? 'Company Main Admin Control'
                : 'Workspace Executive Overview'}
            </span>
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
            Company Operations Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time CRM revenue, workforce attendance, credential governance, and project execution
          </p>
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
                    ? 'bg-emerald-600 text-white font-medium'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
            <span>Widgets</span>
          </button>

          <button
            type="button"
            onClick={handleExportDashboard}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {customizeOpen && (
        <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-6 text-xs shadow-xs">
          <span className="font-semibold text-slate-900">Visible Dashboard Sections:</span>
          {(
            [
              { key: 'charts', label: 'Revenue & Pipeline Charts' },
              { key: 'dealsAndLeads', label: 'Recent Leads & Deals' },
              { key: 'tasksAndMeetings', label: 'Tasks & Meetings' },
              { key: 'activity', label: 'Attendance & Audit Feed' },
            ] as const
          ).map((item) => (
            <label key={item.key} className="flex items-center gap-2 text-slate-700 cursor-pointer">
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
              className="group text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 transition-all shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 group-hover:text-slate-800 transition-colors">
                  {card.label}
                </span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-emerald-600" />
                </div>
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 mt-2">
                {card.value}
              </div>
              <div className="text-xs text-emerald-700 mt-1">{card.meta}</div>
            </button>
          );
        })}
      </div>

      {/* Analytics Charts */}
      {visibleWidgets.charts && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Monthly Revenue Performance
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Closed revenue vs. monthly target
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-600">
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
                  <XAxis dataKey="month" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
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

          <div className="lg:col-span-5 p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Pipeline Stage Value
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Deal distribution across Kanban stages
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.stageBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="stage" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} />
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
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">Recent Leads</h3>
              <button
                type="button"
                onClick={() => onNavigate('leads')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                View all
              </button>
            </div>
            {overview.recentLeads.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No leads captured yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.recentLeads.map((lead) => (
                  <div key={lead.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {lead.fullName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {lead.companyName || 'Direct'} · {lead.status} · Score {lead.score}
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-semibold text-slate-800 shrink-0">
                      {formatCurrency(lead.estimatedValue, currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">Active Deals</h3>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Open pipeline
              </button>
            </div>
            {overview.recentDeals.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No deals in pipeline.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.recentDeals.map((deal) => (
                  <div key={deal.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{deal.title}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {deal.companyName || 'Account'} · {deal.stage} · {deal.probability}% prob
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-semibold text-emerald-700 shrink-0">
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
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-sm font-semibold text-slate-900">Pending Tasks</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Manage tasks
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.pendingTaskItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">All tasks completed.</p>
              ) : (
                overview.pendingTaskItems.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-900 font-medium truncate">
                        {task.title}
                      </div>
                      <div className="text-xs text-slate-500">
                        {task.status} · {task.priority} Priority
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-slate-500 shrink-0">
                      {task.dueDate || 'No due date'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Upcoming Meetings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Open calendar
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.upcomingEvents.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">No scheduled meetings.</p>
              ) : (
                overview.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-900 font-medium truncate">{ev.title}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {ev.category} · {ev.location || 'Virtual'}
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-emerald-700 font-medium shrink-0">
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
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Today&apos;s Attendance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                Attendance desk
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.todayAttendance.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">
                  No check-ins recorded today.
                </p>
              ) : (
                overview.todayAttendance.map((att) => (
                  <div key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-700 font-medium">
                      Member #{att.memberId} · {att.location || 'Office'}
                    </div>
                    <div className="font-mono-num text-xs text-slate-600">
                      {new Date(att.checkInAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      ·{' '}
                      <span
                        className={
                          att.status === 'late' ? 'text-amber-600 font-semibold' : 'text-emerald-700 font-semibold'
                        }
                      >
                        {att.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Workspace Audit Activity
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {overview.recentAudits.length === 0 ? (
                <p className="text-xs text-slate-500 py-5 text-center">
                  No audit events logged yet.
                </p>
              ) : (
                overview.recentAudits.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 truncate">
                        {log.details || log.action}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {log.actorEmail || 'System'}
                      </div>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
