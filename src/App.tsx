/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ArrowLeft, LogOut, ShieldAlert, X } from 'lucide-react';
import {
  auth,
  authFetch,
  hasActiveServerSession,
  logOut,
  restoreServerSession,
  subscribeServerSession,
  trackPageVisit,
} from './lib/firebase.ts';
import { ThreeBackdrop } from './components/three/ThreeBackdrop.tsx';
import { AuthPortal } from './components/auth/AuthPortal.tsx';
import {
  AppShell,
  canAccessSection,
  type NavSectionId,
} from './components/layout/AppShell.tsx';
import { DashboardView, type OverviewPayload } from './components/modules/DashboardView.tsx';
import { CrmModules } from './components/modules/CrmModules.tsx';
import { HrModules } from './components/modules/HrModules.tsx';
import { ProductivityModules } from './components/modules/ProductivityModules.tsx';
import { AdminAndPlatformModules } from './components/modules/AdminAndPlatformModules.tsx';
import type {
  LateRequestDTO,
  MemberDTO,
  OrganizationDTO,
  OrgRole,
  ProfileDTO,
  RolePermissionDTO,
} from './shared/types.ts';

interface MembershipRecord {
  id: number;
  organizationId: number;
  role: MemberDTO['role'];
  jobTitle: string;
  organization: OrganizationDTO;
}

function checkIsSuperAdminPath(): boolean {
  return (
    window.location.pathname === '/super-admin' ||
    window.location.pathname.startsWith('/super-admin/') ||
    window.location.hash === '#/super-admin'
  );
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [hasServerSession, setHasServerSession] = useState<boolean>(() =>
    hasActiveServerSession(),
  );
  const [authReady, setAuthReady] = useState(false);
  const [isSuperAdminRoute, setIsSuperAdminRoute] = useState<boolean>(() =>
    checkIsSuperAdminPath(),
  );

  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [pendingInvites, setPendingInvites] = useState<
    Array<{
      id: number;
      organizationId: number;
      organizationName: string;
      role: string;
      jobTitle: string;
      token: string;
    }>
  >([]);
  const [activeOrgId, setActiveOrgId] = useState<number | null>(null);
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  // Active Organization Datasets
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [contacts, setContacts] = useState([]);
  const [leads, setLeads] = useState([]);
  const [deals, setDeals] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [employees, setEmployees] = useState<MemberDTO[]>([]);
  const [departments, setDepartments] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState<
    Array<{
      id: number;
      memberId: number;
      date: string;
      checkInAt: string;
      checkOutAt: string | null;
      status: string;
      location: string | null;
      breakMinutes: number;
      workMinutes: number;
      overtimeMinutes: number;
      notes: string | null;
      employeeName: string;
      employeeCode?: string | null;
      employeeAvatar: string | null;
      jobTitle: string;
    }>
  >([]);
  const [lateRequests, setLateRequests] = useState<LateRequestDTO[]>([]);
  const [leaveRecords, setLeaveRecords] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [events, setEvents] = useState([]);
  const [emails, setEmails] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [notifications, setNotifications] = useState<
    Array<{
      id: number;
      type: string;
      title: string;
      message: string;
      isRead: boolean;
      createdAt: string;
    }>
  >([]);
  const [automations, setAutomations] = useState([]);
  const [permissions, setPermissions] = useState<RolePermissionDTO[]>([]);
  const [invitations, setInvitations] = useState([]);
  const [payments, setPayments] = useState([]);
  const [tickets, setTickets] = useState([]);

  const hasSession = Boolean(firebaseUser || hasServerSession);

  const showError = useCallback((msg: string) => {
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(null), 5000);
  }, []);

  useEffect(() => {
    const syncRoute = () => setIsSuperAdminRoute(checkIsSuperAdminPath());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const loadSessionContext = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to load account context.');
      }
      const data = await res.json();
      setProfile(data.profile);
      setMemberships(data.memberships ?? []);
      setPendingInvites(data.pendingInvites ?? []);

      if (data.memberships?.length > 0) {
        setActiveOrgId((prev) => {
          const exists = data.memberships.some(
            (m: MembershipRecord) => m.organization.id === prev,
          );
          return exists ? prev : data.memberships[0].organization.id;
        });
      } else {
        setActiveOrgId(null);
      }
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Session error.');
    }
  }, [showError]);

  const loadWorkspaceData = useCallback(
    async (orgId: number) => {
      setWorkspaceLoading(true);
      try {
        const endpoints = [
          '/api/org/overview',
          '/api/org/contacts',
          '/api/org/leads',
          '/api/org/deals',
          '/api/org/companies',
          '/api/org/employees',
          '/api/org/departments',
          '/api/org/attendance',
          '/api/org/attendance/late-requests',
          '/api/org/leaves',
          '/api/org/tasks',
          '/api/org/projects',
          '/api/org/events',
          '/api/org/emails',
          '/api/org/documents',
          '/api/org/notifications',
          '/api/org/automations',
          '/api/org/permissions',
          '/api/org/invitations',
          '/api/org/billing',
          '/api/org/support-tickets',
        ];

        const responses = await Promise.all(
          endpoints.map((ep) => authFetch(ep, {}, orgId)),
        );
        const payloads = await Promise.all(responses.map((r) => r.json()));

        setOverview(payloads[0]);
        setContacts(payloads[1].contacts ?? []);
        setLeads(payloads[2].leads ?? []);
        setDeals(payloads[3].deals ?? []);
        setCompanies(payloads[4].companies ?? []);
        setEmployees(payloads[5].employees ?? []);
        setDepartments(payloads[6].departments ?? []);
        setAttendanceRecords(payloads[7].records ?? []);
        setLateRequests(payloads[8].lateRequests ?? []);
        setLeaveRecords(payloads[9].leaves ?? []);
        setTasks(payloads[10].tasks ?? []);
        setProjects(payloads[11].projects ?? []);
        setEvents(payloads[12].events ?? []);
        setEmails(payloads[13].emails ?? []);
        setDocuments(payloads[14].documents ?? []);
        setNotifications(payloads[15].notifications ?? []);
        setAutomations(payloads[16].rules ?? []);
        setPermissions(payloads[17].permissions ?? []);
        setInvitations(payloads[18].invitations ?? []);
        setPayments(payloads[19].payments ?? []);
        setTickets(payloads[20].tickets ?? []);
      } catch (err: unknown) {
        showError(err instanceof Error ? err.message : 'Failed to sync workspace data.');
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [showError],
  );

  useEffect(() => {
    let firebaseChecked = false;
    let cookieChecked = false;
    let cancelled = false;

    const finishIfReady = () => {
      if (!cancelled && firebaseChecked && cookieChecked) {
        setAuthReady(true);
      }
    };

    const unsubFirebase = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      firebaseChecked = true;
      finishIfReady();
    });

    const unsubServer = subscribeServerSession(() => {
      setHasServerSession(hasActiveServerSession());
    });

    void restoreServerSession().then((restored) => {
      if (cancelled) return;
      if (restored) {
        setHasServerSession(true);
      }
      cookieChecked = true;
      finishIfReady();
    });

    return () => {
      cancelled = true;
      unsubFirebase();
      unsubServer();
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (firebaseUser || hasServerSession) {
      loadSessionContext();
    } else {
      setProfile(null);
      setMemberships([]);
      setPendingInvites([]);
      setActiveOrgId(null);
      setCreatingWorkspace(false);
    }
  }, [authReady, firebaseUser, hasServerSession, loadSessionContext]);

  useEffect(() => {
    if (hasSession && activeOrgId && !creatingWorkspace && !isSuperAdminRoute) {
      loadWorkspaceData(activeOrgId);
    }
  }, [hasSession, activeOrgId, creatingWorkspace, isSuperAdminRoute, loadWorkspaceData]);

  const activeMembership =
    memberships.find((m) => m.organization.id === activeOrgId) ?? null;
  const activeOrganization = activeMembership?.organization ?? null;
  const currentMember =
    employees.find((e) => e.profileId === profile?.id) ?? null;
  const effectiveRole: OrgRole =
    currentMember?.role ?? activeMembership?.role ?? 'employee';

  useEffect(() => {
    if (!authReady) return;
    if (isSuperAdminRoute) {
      trackPageVisit('/super-admin', profile?.email ?? null);
    } else if (hasSession && activeOrganization) {
      trackPageVisit(`/app/${activeSection}`, profile?.email ?? null);
    }
  }, [authReady, isSuperAdminRoute, hasSession, activeOrganization, activeSection, profile?.email]);

  useEffect(() => {
    if (!canAccessSection(effectiveRole, activeSection)) {
      setActiveSection('dashboard');
    }
  }, [effectiveRole, activeSection]);

  const isCheckedIn = Boolean(
    attendanceRecords.find(
      (r) => r.memberId === currentMember?.id && !r.checkOutAt,
    ),
  );

  const handleQuickCheckToggle = async () => {
    if (!activeOrganization) return;
    try {
      const endpoint = isCheckedIn
        ? '/api/org/attendance/check-out'
        : '/api/org/attendance/check-in';
      const res = await authFetch(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify(
            isCheckedIn ? { breakMinutes: 30 } : { location: 'Workspace' },
          ),
        },
        activeOrganization.id,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Attendance action failed.');
      await loadWorkspaceData(activeOrganization.id);
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Attendance error.');
    }
  };

  const handleCreateOrganization = async (payload: {
    name: string;
    website: string;
    companySize: string;
    industry: string;
    country: string;
    planTier: string;
    billingCycle: string;
    seedDemoData: boolean;
  }) => {
    const res = await authFetch('/api/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to create organization.');
    }
    setCreatingWorkspace(false);
    await loadSessionContext();
    if (data.organization?.id) {
      setActiveOrgId(data.organization.id);
      setActiveSection('dashboard');
    }
  };

  const handleAcceptInvite = async (token: string) => {
    const res = await authFetch('/api/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to accept invitation.');
    }
    setCreatingWorkspace(false);
    await loadSessionContext();
    if (data.organizationId) {
      setActiveOrgId(data.organizationId);
      setActiveSection('dashboard');
    }
  };

  const handleRefreshAll = async () => {
    await loadSessionContext();
    if (activeOrganization && !isSuperAdminRoute) {
      await loadWorkspaceData(activeOrganization.id);
    }
  };

  const handleReturnToWebsite = () => {
    window.history.pushState({}, '', '/');
    setIsSuperAdminRoute(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center text-xs font-medium text-slate-500">
        Initializing workspace session...
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#f8fafc] text-slate-900 relative">
        <ThreeBackdrop
          variant={
            !hasSession ||
            (!isSuperAdminRoute && (!activeOrganization || creatingWorkspace))
              ? 'hero'
              : 'ambient'
          }
        />
      {/* Global Error Toast */}
      <AnimatePresence>
        {errorBanner && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-4 right-4 z-[60] max-w-sm px-4 py-3 rounded-xl bg-white border border-red-200 text-xs font-medium text-red-700 flex items-center justify-between gap-3 shadow-lg"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-red-400 hover:text-red-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PRIVATE STANDALONE SUPER ADMIN PORTAL (/super-admin) */}
      {isSuperAdminRoute ? (
        !hasSession ? (
          <AuthPortal
            mode="super_admin_gate"
            profile={null}
            pendingInvites={[]}
            onCreateOrganization={handleCreateOrganization}
            onAcceptInvite={handleAcceptInvite}
          />
        ) : !profile ? (
          <div className="relative z-10 min-h-screen bg-[#f8fafc] flex items-center justify-center text-xs font-medium text-slate-500">
            Verifying owner permissions...
          </div>
        ) : !profile.isSuperAdmin ? (
          <div className="relative z-10 min-h-screen bg-[#f8fafc] flex items-center justify-center px-4">
            <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h1 className="font-display text-lg font-bold text-slate-900">
                Restricted Platform Console
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Signed in as <span className="font-semibold">{profile.email}</span>. This private
                control center is restricted exclusively to the platform owner.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleReturnToWebsite}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Go to Website</span>
                </button>
                <button
                  type="button"
                  onClick={() => logOut()}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative z-10 min-h-screen flex flex-col bg-[#f8fafc]">
            <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-5 lg:px-8 py-3.5 bg-white border-b border-slate-200">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png"
                  alt="Aetheris CRM"
                  className="h-8 w-auto object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h1 className="font-display text-sm font-bold text-slate-900 truncate">
                    Private Platform Owner Console
                  </h1>
                  <p className="text-[11px] text-slate-500 truncate">{profile.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleReturnToWebsite}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Public App</span>
                </button>
                <button
                  type="button"
                  onClick={() => logOut()}
                  className="px-3.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </header>

            <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
              <AdminAndPlatformModules
                section="platform_admin"
                profile={profile}
                organization={activeOrganization}
                currentMember={currentMember}
                overview={overview}
                notifications={notifications}
                automations={automations}
                permissions={permissions}
                invitations={invitations}
                payments={payments}
                tickets={tickets}
                leads={leads}
                deals={deals}
                onSignOut={() => logOut()}
                onRefresh={handleRefreshAll}
                onError={showError}
              />
            </main>
          </div>
        )
      ) : !hasSession ? (
        <AuthPortal
          mode="auth"
          profile={null}
          pendingInvites={[]}
          onCreateOrganization={handleCreateOrganization}
          onAcceptInvite={handleAcceptInvite}
        />
      ) : !activeOrganization || creatingWorkspace ? (
        <div className="relative z-10">
          {creatingWorkspace && activeOrganization && (
            <div className="px-6 pt-4 flex justify-end bg-transparent">
              <button
                type="button"
                onClick={() => setCreatingWorkspace(false)}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-emerald-500 text-xs font-semibold text-slate-700"
              >
                Return to {activeOrganization.name}
              </button>
            </div>
          )}
          <AuthPortal
            mode="onboarding"
            profile={profile}
            pendingInvites={pendingInvites}
            onCreateOrganization={handleCreateOrganization}
            onAcceptInvite={handleAcceptInvite}
          />
        </div>
      ) : profile ? (
        <div className="relative z-10">
        <AppShell
          profile={profile}
          organization={activeOrganization}
          currentMember={currentMember}
          memberships={memberships}
          activeSection={activeSection}
          onSelectSection={(sec) => {
            if (canAccessSection(effectiveRole, sec)) {
              setActiveSection(sec);
            }
          }}
          onSwitchOrganization={(id) => {
            setActiveOrgId(id);
            setActiveSection('dashboard');
          }}
          onOpenNewWorkspace={() => setCreatingWorkspace(true)}
          onSignOut={() => {
            window.history.replaceState({}, '', '/');
            void logOut();
          }}
          unreadNotifications={notifications.filter((n) => !n.isRead).length}
          isCheckedIn={isCheckedIn}
          onQuickCheckToggle={handleQuickCheckToggle}
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeSection === 'dashboard' && (
                <DashboardView
                  overview={overview}
                  currency={activeOrganization.currency}
                  role={effectiveRole}
                  currentMember={currentMember}
                  loading={workspaceLoading}
                  onNavigate={(sec) => {
                    if (canAccessSection(effectiveRole, sec)) {
                      setActiveSection(sec);
                    }
                  }}
                />
              )}

              {(activeSection === 'contacts' ||
                activeSection === 'leads' ||
                activeSection === 'pipeline' ||
                activeSection === 'deals' ||
                activeSection === 'companies') && (
                <CrmModules
                  section={activeSection}
                  organizationId={activeOrganization.id}
                  currency={activeOrganization.currency}
                  globalSearch={globalSearch}
                  contacts={contacts}
                  leads={leads}
                  deals={deals}
                  companies={companies}
                  onRefresh={handleRefreshAll}
                  onError={showError}
                />
              )}

              {(activeSection === 'employees' ||
                activeSection === 'departments' ||
                activeSection === 'attendance' ||
                activeSection === 'leaves') && (
                <HrModules
                  section={activeSection}
                  organizationId={activeOrganization.id}
                  organization={activeOrganization}
                  currentMember={currentMember}
                  globalSearch={globalSearch}
                  employees={employees}
                  departments={departments}
                  attendanceRecords={attendanceRecords}
                  lateRequests={lateRequests}
                  leaveRecords={leaveRecords}
                  onRefresh={handleRefreshAll}
                  onError={showError}
                />
              )}

              {(activeSection === 'tasks' ||
                activeSection === 'projects' ||
                activeSection === 'calendar' ||
                activeSection === 'emails' ||
                activeSection === 'documents') && (
                <ProductivityModules
                  section={activeSection}
                  organizationId={activeOrganization.id}
                  currency={activeOrganization.currency}
                  currentMember={currentMember}
                  employees={employees}
                  tasks={tasks}
                  projects={projects}
                  events={events}
                  emails={emails}
                  documents={documents}
                  onRefresh={handleRefreshAll}
                  onError={showError}
                />
              )}

              {(activeSection === 'reports' ||
                activeSection === 'notifications' ||
                activeSection === 'automations' ||
                activeSection === 'permissions' ||
                activeSection === 'billing' ||
                activeSection === 'settings' ||
                activeSection === 'profile') && (
                <AdminAndPlatformModules
                  section={activeSection}
                  profile={profile}
                  organization={activeOrganization}
                  currentMember={currentMember}
                  overview={overview}
                  notifications={notifications}
                  automations={automations}
                  permissions={permissions}
                  invitations={invitations}
                  payments={payments}
                  tickets={tickets}
                  leads={leads}
                  deals={deals}
                  onSignOut={() => logOut()}
                  onRefresh={handleRefreshAll}
                  onError={showError}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </AppShell>
        </div>
      ) : (
        <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center text-xs font-medium text-slate-500">
          Loading workspace profile...
        </div>
      )}
      </div>
    </MotionConfig>
  );
}
