import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  CreditCard,
  FileText,
  FolderKanban,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  Target,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  formatRoleLabel,
  type MemberDTO,
  type OrganizationDTO,
  type OrgRole,
  type ProfileDTO,
} from '../../shared/types.ts';

export type NavSectionId =
  | 'dashboard'
  | 'contacts'
  | 'leads'
  | 'pipeline'
  | 'deals'
  | 'companies'
  | 'employees'
  | 'departments'
  | 'attendance'
  | 'leaves'
  | 'tasks'
  | 'projects'
  | 'calendar'
  | 'emails'
  | 'notifications'
  | 'documents'
  | 'reports'
  | 'permissions'
  | 'automations'
  | 'billing'
  | 'settings'
  | 'profile'
  | 'platform_admin';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: OrgRole[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const CRM_ROLES: OrgRole[] = [
  'owner',
  'admin',
  'line_manager',
  'dotted_supervisor',
  'manager',
  'supervisor',
  'team_leader',
  'sales_rep',
];
const ADMIN_ONLY: OrgRole[] = ['owner', 'admin'];
const HR_MANAGE_ROLES: OrgRole[] = ['owner', 'admin', 'hr', 'line_manager', 'dotted_supervisor'];
const WORKFORCE_SELF_ROLES: OrgRole[] = [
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

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace & CRM',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: WORKFORCE_SELF_ROLES },
      { id: 'contacts', label: 'Contacts', icon: Users, roles: CRM_ROLES },
      { id: 'leads', label: 'Leads', icon: Target, roles: CRM_ROLES },
      { id: 'pipeline', label: 'Sales Pipeline', icon: GitBranch, roles: CRM_ROLES },
      { id: 'deals', label: 'Deals', icon: Briefcase, roles: CRM_ROLES },
      { id: 'companies', label: 'Client Companies', icon: Building, roles: CRM_ROLES },
    ],
  },
  {
    label: 'Human Resources',
    items: [
      { id: 'employees', label: 'Employees', icon: UserCheck, roles: HR_MANAGE_ROLES },
      { id: 'departments', label: 'Departments', icon: Layers, roles: HR_MANAGE_ROLES },
      { id: 'attendance', label: 'Attendance', icon: Clock, roles: WORKFORCE_SELF_ROLES },
      { id: 'leaves', label: 'Leave Management', icon: CalendarDays, roles: WORKFORCE_SELF_ROLES },
    ],
  },
  {
    label: 'Productivity',
    items: [
      {
        id: 'tasks',
        label: 'Tasks',
        icon: CheckSquare,
        roles: WORKFORCE_SELF_ROLES,
      },
      {
        id: 'projects',
        label: 'Projects',
        icon: FolderKanban,
        roles: ['owner', 'admin', 'line_manager', 'dotted_supervisor', 'manager', 'supervisor', 'team_leader'],
      },
      { id: 'calendar', label: 'Calendar & Meetings', icon: CalendarDays, roles: WORKFORCE_SELF_ROLES },
    ],
  },
  {
    label: 'Communication',
    items: [
      { id: 'emails', label: 'Emails', icon: Mail, roles: CRM_ROLES },
      { id: 'notifications', label: 'Notifications', icon: Bell, roles: WORKFORCE_SELF_ROLES },
      { id: 'documents', label: 'Documents', icon: FileText, roles: WORKFORCE_SELF_ROLES },
    ],
  },
  {
    label: 'Analytics',
    items: [
      {
        id: 'reports',
        label: 'Reports & Analytics',
        icon: BarChart3,
        roles: ['owner', 'admin', 'hr', 'line_manager', 'dotted_supervisor', 'supervisor', 'manager'],
      },
    ],
  },
  {
    label: 'Company Administration',
    items: [
      { id: 'permissions', label: 'Team & Permissions', icon: Shield, roles: ADMIN_ONLY },
      { id: 'automations', label: 'Automations', icon: Workflow, roles: ADMIN_ONLY },
      { id: 'billing', label: 'Subscription & Billing', icon: CreditCard, roles: ADMIN_ONLY },
      { id: 'settings', label: 'Settings', icon: Settings, roles: ADMIN_ONLY },
    ],
  },
];

export function canAccessSection(role: OrgRole, section: NavSectionId): boolean {
  if (section === 'profile' || section === 'dashboard') return true;
  if (section === 'platform_admin') return false;
  for (const group of NAV_GROUPS) {
    const found = group.items.find((i) => i.id === section);
    if (found) {
      return !found.roles || found.roles.includes(role);
    }
  }
  return false;
}

interface AppShellProps {
  profile: ProfileDTO;
  organization: OrganizationDTO;
  currentMember: MemberDTO | null;
  memberships: Array<{ organization: OrganizationDTO; role: string }>;
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onSwitchOrganization: (orgId: number) => void;
  onOpenNewWorkspace: () => void;
  onSignOut: () => void;
  unreadNotifications: number;
  isCheckedIn: boolean;
  onQuickCheckToggle: () => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  organization,
  currentMember,
  memberships,
  activeSection,
  onSelectSection,
  onSwitchOrganization,
  onOpenNewWorkspace,
  onSignOut,
  unreadNotifications,
  isCheckedIn,
  onQuickCheckToggle,
  globalSearch,
  onGlobalSearchChange,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const userRole: OrgRole = currentMember?.role ?? 'employee';
  const roleDisplay = formatRoleLabel(userRole);

  const activeLabel =
    activeSection === 'profile'
      ? 'My Profile & Password'
      : NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeSection)?.label ??
        'Dashboard';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand & Workspace Switcher */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <img
            src="/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png"
            alt="Aetheris CRM"
            className="h-10 w-auto object-contain"
          />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-500 hover:text-slate-900"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Switch workspace"
              value={organization.id}
              onChange={(e) => onSwitchOrganization(Number(e.target.value))}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-900 truncate focus:outline-none focus:border-emerald-500"
            >
              {memberships.map((m) => (
                <option key={m.organization.id} value={m.organization.id}>
                  {m.organization.name}
                </option>
              ))}
            </select>
            {(userRole === 'owner' || userRole === 'admin') && (
              <button
                type="button"
                onClick={onOpenNewWorkspace}
                title="Create new workspace"
                className="p-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 px-0.5">
            <Building2 className="w-3 h-3 text-emerald-600 shrink-0" />
            <span className="capitalize">{organization.planTier} Plan</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize font-medium text-emerald-700">{roleDisplay}</span>
          </div>
        </div>
      </div>

      {/* Scrollable Role-Isolated Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || item.roles.includes(userRole),
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label} className="space-y-1">
              <div className="px-2.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {group.label}
              </div>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'notifications' && unreadNotifications > 0 && (
                      <span className="font-mono-num text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 rounded">
                        {unreadNotifications}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-slate-200 space-y-1">
        <button
          type="button"
          onClick={() => {
            onSelectSection('profile');
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition-colors ${
            activeSection === 'profile'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'hover:bg-slate-50 text-slate-700'
          }`}
        >
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center text-xs font-bold text-emerald-700 shrink-0">
              {profile.fullName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {profile.fullName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {currentMember?.jobTitle || profile.email}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-500 hover:text-red-600 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f8fafc] text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract (No Super Admin exposed inside company shell) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-5 lg:px-8 py-3.5 bg-white/95 border-b border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-100 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 truncate">
                {organization.name}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-display font-bold text-slate-900 truncate">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search records..."
                className="w-56 pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={onQuickCheckToggle}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                isCheckedIn
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{isCheckedIn ? 'Checked In · Check Out' : 'Check In'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('notifications')}
              aria-label="Open notifications"
              className="relative p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-300"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="font-mono-num absolute -top-1.5 -right-1.5 px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[10px] font-bold">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
