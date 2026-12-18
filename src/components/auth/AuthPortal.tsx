import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FolderKanban,
  KeyRound,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  confirmPasswordReset,
  logOut,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  trackPageVisit,
} from '../../lib/firebase.ts';
import type { PlatformPlanDTO, ProfileDTO } from '../../shared/types.ts';

interface PendingInviteSummary {
  id: number;
  organizationId: number;
  organizationName: string;
  role: string;
  jobTitle: string;
  token: string;
}

interface AuthPortalProps {
  mode: 'auth' | 'onboarding' | 'super_admin_gate';
  profile: ProfileDTO | null;
  pendingInvites: PendingInviteSummary[];
  onCreateOrganization: (payload: {
    name: string;
    website: string;
    companySize: string;
    industry: string;
    country: string;
    planTier: string;
    billingCycle: string;
    seedDemoData: boolean;
  }) => Promise<void>;
  onAcceptInvite: (token: string) => Promise<void>;
}

type PublicPage =
  | 'home'
  | 'steps'
  | 'roles'
  | 'modules'
  | 'plans'
  | 'login'
  | 'register'
  | 'invite';

function resolvePageFromLocation(): PublicPage {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  if (params.get('invite')) return 'invite';
  switch (raw) {
    case '/steps':
    case '/how-it-works':
      return 'steps';
    case '/roles':
      return 'roles';
    case '/modules':
    case '/features':
      return 'modules';
    case '/plans':
    case '/pricing':
      return 'plans';
    case '/login':
    case '/signin':
      return 'login';
    case '/register':
    case '/signup':
      return 'register';
    case '/invite':
      return 'invite';
    default:
      return 'home';
  }
}

function pageToPath(page: PublicPage): string {
  return page === 'home' ? '/' : `/${page}`;
}

function GoogleMarkIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.21 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.5 0 9 0 11.68s.37 4.18 1.03 5.5l4-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75z"
      />
    </svg>
  );
}

const DEFAULT_PLANS: PlatformPlanDTO[] = [
  {
    id: 1,
    tier: 'free',
    name: 'Starter Free',
    audience: 'For early-stage teams',
    monthlyPriceCents: 0,
    annualPriceCents: 0,
    maxEmployees: 5,
    storageLabel: '25 GB',
    featuresSummary:
      'Up to 5 employees · Core Contacts, Leads & Deals · Basic Attendance · 25 GB storage',
  },
  {
    id: 2,
    tier: 'pro',
    name: 'Growth Pro',
    audience: 'For scaling revenue & HR teams',
    monthlyPriceCents: 9900,
    annualPriceCents: 7900,
    maxEmployees: 50,
    storageLabel: '250 GB',
    featuresSummary:
      'Up to 50 employees · Full Pipeline, HR Directory & Leave Approvals · Reports · 250 GB storage',
  },
  {
    id: 3,
    tier: 'enterprise',
    name: 'Enterprise Suite',
    audience: 'For multi-department organizations',
    monthlyPriceCents: 29900,
    annualPriceCents: 24900,
    maxEmployees: 9999,
    storageLabel: '2 TB',
    featuresSummary:
      'Unlimited employees · Isolated Role Dashboards & Admin Credential Vault · Priority Support · 2 TB storage',
  },
];

const ROLE_PREVIEWS = [
  {
    id: 'owner',
    label: 'Main Admin',
    headline: 'Full Company Command & Encrypted Credential Vault',
    summary:
      'Oversees all company revenue, sales deals, HR rosters, role permissions, billing plans, and is the only person who can view or reset team passwords.',
    highlights: [
      'Full CRM revenue, pipeline, and financial analytics',
      'Exclusive Credential Vault to view or reset user passwords',
      'Controls RBAC permissions, automations, and billing plan',
    ],
    protection: 'Only Main Admin can access Billing, Settings, RBAC, and the Credential Vault.',
  },
  {
    id: 'hr',
    label: 'HR Manager',
    headline: 'Employee Roster, Direct Hiring, Attendance & Leaves',
    summary:
      'Creates new employee accounts directly with full personal/job details, removes departing staff, reviews daily attendance logs, and approves leave requests.',
    highlights: [
      'Add new employees directly with login password & leave balances',
      'Remove employees safely and manage company departments',
      'Approve Annual, Sick, and Casual leave requests',
    ],
    protection: 'HR cannot view company billing, settings, or other users’ private passwords.',
  },
  {
    id: 'supervisor',
    label: 'Supervisor',
    headline: 'Team Execution, Pipeline Oversight & Leave Approvals',
    summary:
      'Monitors active sales pipelines, projects, team tasks, attendance consistency, and approves daily leave requests across assigned teams.',
    highlights: [
      'Manage CRM leads, contacts, client companies, and deals',
      'Oversee projects, task deadlines, and team reports',
      'Track daily check-ins and approve team leave requests',
    ],
    protection: 'Isolated from billing controls, HR termination, and the admin Credential Vault.',
  },
  {
    id: 'team_leader',
    label: 'Team Leader',
    headline: 'Daily Sales Pipeline, Client Follow-Ups & Task Coordination',
    summary:
      'Leads day-to-day deal closing, assigns tasks across the Kanban board, schedules client meetings, and keeps projects on schedule.',
    highlights: [
      'Drag-and-drop deals across 7 pipeline stages',
      'Convert qualified leads into contacts and deals in 1 click',
      'Assign tasks, schedule calendar events, and send emails',
    ],
    protection: 'Cannot alter company permissions, HR rosters, or admin credentials.',
  },
  {
    id: 'employee',
    label: 'Employee',
    headline: 'Clean Personal Self-Service Workspace',
    summary:
      'Focused daily portal with only what an individual employee needs: clock in/out, assigned tasks, leave balance & requests, calendar, documents, and own password.',
    highlights: [
      '1-click daily Check In / Check Out with live shift timer',
      'View assigned tasks and submit Annual/Sick/Casual leave',
      'Update own login password anytime in My Profile',
    ],
    protection: 'Strictly isolated: employees never see company revenue, CRM deals, or staff rosters.',
  },
];

const COMPANY_JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Register & Set Up Your Company',
    who: 'Company Owner / Main Admin',
    summary:
      'Fill out the 2-step form with your name, email, company name, industry, and plan (Free, Pro, or Enterprise).',
    outcome:
      'An isolated workspace is created automatically for your company with zero manual configuration.',
  },
  {
    step: '02',
    title: 'HR Adds Employees & Departments',
    who: 'Main Admin or HR Manager',
    summary:
      'Create departments and add employees directly with full details (job title, code, joining date, starting password, leave balances) or invite links.',
    outcome:
      'Staff can sign in right away using their work email and password without extra setup.',
  },
  {
    step: '03',
    title: 'Everyone Works in Their Own Role Dashboard',
    who: 'Admin · HR · Supervisor · Team Leader · Employee',
    summary:
      'When each user signs in, the platform automatically opens only the dashboard and tools permitted for their exact role.',
    outcome:
      'Complete data separation—no employee can open HR, Supervisor, or Admin controls.',
  },
  {
    step: '04',
    title: 'Manage Sales, Attendance & Passwords',
    who: 'Entire Organization',
    summary:
      'Close leads and deals in the pipeline, record daily attendance, approve leaves, let users change their own passwords, and use the Admin Credential Vault.',
    outcome:
      'One calm Green & White system runs your customer revenue and workforce together.',
  },
];

const MODULE_CATEGORIES = [
  {
    id: 'crm',
    label: 'CRM & Sales',
    icon: Briefcase,
    items: [
      {
        name: 'Contacts & Client Companies',
        detail:
          'Organize every customer contact, interaction note, company profile, and linked deal history in one searchable directory.',
      },
      {
        name: 'Lead Scoring & 1-Click Conversion',
        detail:
          'Track lead sources, follow-up dates, and estimated deal values, then convert qualified leads straight into customer deals.',
      },
      {
        name: '7-Stage Sales Pipeline',
        detail:
          'Move deals visually from New and Qualified through Proposal Sent, Negotiation, Won, and Lost with probability forecasting.',
      },
    ],
  },
  {
    id: 'hr',
    label: 'HR & Attendance',
    icon: Clock,
    items: [
      {
        name: 'Direct Employee Creation & Removal',
        detail:
          'HR and Main Admin can add new employees directly with full job details, leave balances, and login credentials, or remove staff safely.',
      },
      {
        name: 'Daily Time Clock & Overtime',
        detail:
          'Employees clock in and out once per day with server timestamps, automatic late detection, break logs, and overtime summaries.',
      },
      {
        name: 'Leave Requests & Balances',
        detail:
          'Submit Annual, Sick, or Casual leave requests with supervisor or HR approvals that update employee leave balances automatically.',
      },
    ],
  },
  {
    id: 'productivity',
    label: 'Tasks & Comms',
    icon: Layers,
    items: [
      {
        name: 'Tasks & Project Tracking',
        detail:
          'Assign tasks in list or board views, monitor project budgets and deadlines, and keep teams focused on priority deliverables.',
      },
      {
        name: 'Calendar, Emails & Documents',
        detail:
          'Schedule team or client meetings, send templated outreach emails, and store contracts or HR documents in shared folders.',
      },
      {
        name: 'Workflow Automations',
        detail:
          'Run automatic notifications when new leads arrive, deals convert, or attendance records need manager attention.',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Roles & Security',
    icon: ShieldCheck,
    items: [
      {
        name: 'Protected Role Dashboards',
        detail:
          'Main Admin, HR, Supervisor, Team Leader, and Employee roles each see a tailored, isolated workspace they cannot cross outside.',
      },
      {
        name: 'Self-Service & Admin Vault',
        detail:
          'Every employee can update their own password anytime, while only the company Main Admin can view or reset team credentials.',
      },
      {
        name: 'Subscription & Invoice History',
        detail:
          'Switch seamlessly between Free, Pro, and Enterprise tiers on monthly or annual billing with downloadable invoice records.',
      },
    ],
  },
];

const HERO_SCENES = [
  {
    id: 'workspace' as const,
    label: 'Live Workspace',
    src: '/src/assets/images/hero_green_office_1797250121976.jpg',
    alt: 'Bright modern emerald and white executive conference workspace',
    caption: 'Unified Sales Pipeline & Team Operations',
    statLabel: '7-Stage Deal Flow',
    statValue: 'Contacts · Leads · Revenue',
  },
  {
    id: 'roles' as const,
    label: 'Role Architecture',
    src: '/src/assets/images/role_command_visual_1797254024564.jpg',
    alt: 'Isometric emerald and white glass workflow layers representing role isolation',
    caption: 'Isolated Dashboards Per Role',
    statLabel: '5 Protected Tiers',
    statValue: 'Admin · HR · Supervisor · Leader · Staff',
  },
  {
    id: 'hr' as const,
    label: 'HR & Attendance',
    src: '/src/assets/images/hr_attendance_visual_1797254026190.jpg',
    alt: 'HR specialists reviewing employee onboarding profiles on a tablet',
    caption: 'Direct Staff Hiring & Daily Attendance',
    statLabel: '1-Click Workforce Setup',
    statValue: 'Onboarding · Time Clock · Leave Approvals',
  },
];

const SMOOTH_EASE = [0.16, 1, 0.3, 1] as const;

export function AuthPortal({
  mode,
  profile,
  pendingInvites,
  onCreateOrganization,
  onAcceptInvite,
}: AuthPortalProps) {
  const [activePage, setActivePage] = useState<PublicPage>(() => resolvePageFromLocation());
  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const [inviteToken, setInviteToken] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('invite') ?? '';
    }
    return '';
  });
  const [inviteAuthMode, setInviteAuthMode] = useState<'new' | 'existing'>('new');

  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [plans, setPlans] = useState<PlatformPlanDTO[]>(DEFAULT_PLANS);
  const [activeHeroScene, setActiveHeroScene] = useState<'workspace' | 'roles' | 'hr'>('workspace');
  const [activeRolePreview, setActiveRolePreview] = useState('owner');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activeModuleTab, setActiveModuleTab] = useState('crm');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [collabImgFailed, setCollabImgFailed] = useState(false);
  const [hrImgFailed, setHrImgFailed] = useState(false);

  // Workspace / Plan fields
  const [companyName, setCompanyName] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [companySize, setCompanySize] = useState('11-50');
  const [industry, setIndustry] = useState('Software & Technology');
  const [country, setCountry] = useState('United States');
  const [planTier, setPlanTier] = useState<'free' | 'pro' | 'enterprise'>('pro');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [seedDemoData, setSeedDemoData] = useState(true);

  useEffect(() => {
    const syncFromBrowser = () => setActivePage(resolvePageFromLocation());
    window.addEventListener('popstate', syncFromBrowser);
    return () => window.removeEventListener('popstate', syncFromBrowser);
  }, []);

  useEffect(() => {
    fetch('/api/plans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.plans?.length) {
          setPlans(data.plans);
        }
      })
      .catch(() => {
        // Fallback plans
      });
  }, []);

  useEffect(() => {
    if (mode !== 'auth') return;
    trackPageVisit(pageToPath(activePage));
  }, [mode, activePage]);

  const navigateTo = (
    page: PublicPage,
    chosenPlan?: 'free' | 'pro' | 'enterprise',
  ) => {
    if (chosenPlan) {
      setPlanTier(chosenPlan);
    }
    setAuthError(null);
    setShowForgotNote(false);
    setForgotStep('request');
    setForgotMessage(null);
    setForgotError(null);
    if (page === 'register') {
      setRegisterStep(1);
    }
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const targetPath = pageToPath(page);
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleRequestResetCode = async () => {
    setForgotError(null);
    setForgotMessage(null);
    const target = (forgotEmail || email).trim();
    if (!target || !target.includes('@')) {
      setForgotError('Enter your registered work email address.');
      return;
    }
    setForgotBusy(true);
    try {
      const res = await requestPasswordReset(target);
      setForgotEmail(target);
      setForgotMessage(res.message);
      setForgotStep('verify');
    } catch (err: unknown) {
      setForgotError(err instanceof Error ? err.message : 'Could not request reset code.');
    } finally {
      setForgotBusy(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    setForgotError(null);
    setForgotMessage(null);
    const target = (forgotEmail || email).trim();
    if (!target || !target.includes('@')) {
      setForgotError('Work email address is required.');
      return;
    }
    if (!/^\d{6}$/.test(resetCode.trim())) {
      setForgotError('Enter the 6-digit verification code from your administrator.');
      return;
    }
    if (resetNewPassword.length < 6) {
      setForgotError('New password must be at least 6 characters.');
      return;
    }
    setForgotBusy(true);
    try {
      await confirmPasswordReset(target, resetCode.trim(), resetNewPassword);
      setForgotMessage('Password updated. Signing you in...');
    } catch (err: unknown) {
      setForgotError(err instanceof Error ? err.message : 'Reset verification failed.');
    } finally {
      setForgotBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Google authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceRegisterStep = () => {
    setAuthError(null);
    if (!fullName.trim()) {
      setAuthError('Please enter your full name first.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setAuthError('Please enter a valid work email address.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setRegisterStep(2);
  };

  const handleCreateAccountOnly = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      await signUpWithEmail(email.trim(), password, fullName.trim());
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (mode === 'super_admin_gate') {
      setSubmitting(true);
      try {
        await signInWithEmail(email.trim(), password);
      } catch (err: unknown) {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (activePage === 'invite') {
      if (!inviteToken.trim()) {
        setAuthError('Please enter your invitation code.');
        return;
      }
      if (inviteAuthMode === 'new') {
        if (!fullName.trim()) {
          setAuthError('Please enter your full name.');
          return;
        }
        if (password.length < 6) {
          setAuthError('Password must be at least 6 characters.');
          return;
        }
      }
      setSubmitting(true);
      try {
        if (inviteAuthMode === 'new') {
          await signUpWithEmail(email.trim(), password, fullName.trim());
        } else {
          await signInWithEmail(email.trim(), password);
        }
        await onAcceptInvite(inviteToken.trim());
      } catch (err: unknown) {
        setAuthError(err instanceof Error ? err.message : 'Could not join workspace.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (activePage === 'register') {
      if (registerStep === 1) {
        handleAdvanceRegisterStep();
        return;
      }
      if (!companyName.trim()) {
        setAuthError('Please enter your company name.');
        return;
      }
      setSubmitting(true);
      try {
        await signUpWithEmail(email.trim(), password, fullName.trim());
        await onCreateOrganization({
          name: companyName.trim(),
          website: companyWebsite.trim(),
          companySize,
          industry,
          country,
          planTier,
          billingCycle,
          seedDemoData,
        });
      } catch (err: unknown) {
        setAuthError(err instanceof Error ? err.message : 'Account setup failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Dedicated Sign In Page
    setSubmitting(true);
    try {
      await signInWithEmail(email.trim(), password);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!companyName.trim()) {
      setAuthError('Please enter your company name.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateOrganization({
        name: companyName.trim(),
        website: companyWebsite.trim(),
        companySize,
        industry,
        country,
        planTier,
        billingCycle,
        seedDemoData,
      });
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Workspace creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInviteSubmit = async (tokenValue: string) => {
    setAuthError(null);
    setSubmitting(true);
    try {
      await onAcceptInvite(tokenValue.trim());
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Could not accept invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // 1. PRIVATE STANDALONE SUPER ADMIN LOGIN GATE (relative z-10 above canvas!)
  // =========================================================================
  if (mode === 'super_admin_gate') {
    return (
      <div className="relative z-10 min-h-screen bg-transparent flex flex-col justify-center items-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: SMOOTH_EASE }}
          className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-8 space-y-6"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <img
              src="/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png"
              alt="Aetheris CRM"
              className="h-11 w-auto object-contain shrink-0"
            />
            <div className="text-right">
              <h1 className="font-display text-sm font-bold text-slate-900">
                Super Admin Login
              </h1>
              <p className="text-[11px] text-emerald-700 font-medium">
                Private Owner Access
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Platform Owner Console
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sign in with your authorized owner Google account or owner email &amp; password.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <GoogleMarkIcon />
            <span>{submitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or sign in with email &amp; password</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Owner Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sabbirhasannahid6175@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <span>{submitting ? 'Verifying...' : 'Sign In to Super Admin'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[11px] text-slate-500 text-center leading-relaxed">
              First time using email &amp; password? Sign in with Google once, then click{' '}
              <span className="font-semibold text-emerald-700">Set Login Password</span> inside
              your Super Admin dashboard.
            </p>
          </form>

          <div className="pt-3 border-t border-slate-200 flex justify-center">
            <a
              href="/"
              className="text-xs font-medium text-slate-500 hover:text-emerald-700 flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Website Home</span>
            </a>
          </div>
        </motion.div>
      </div>
    );
  }

  const activeRoleObj =
    ROLE_PREVIEWS.find((r) => r.id === activeRolePreview) ?? ROLE_PREVIEWS[0];
  const activeModuleGroup =
    MODULE_CATEGORIES.find((m) => m.id === activeModuleTab) ?? MODULE_CATEGORIES[0];
  const activeHeroObj = HERO_SCENES.find((s) => s.id === activeHeroScene) ?? HERO_SCENES[0];
  const formatPlanPrice = (cents: number) =>
    cents === 0 ? '$0' : `$${Math.round(cents / 100)}`;
  const passwordsMatch =
    confirmPassword.length > 0 && password.length >= 6 && password === confirmPassword;

  // =========================================================================
  // 2. SHARED NAVBAR (3-Zone Contract: Enlarged Logo · Dedicated Pages · CTA)
  // =========================================================================
  const renderNavbar = () => (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-8 px-6 lg:px-12 py-2 border-b border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => navigateTo('home')}
        className="shrink-0 flex items-center py-0.5 text-left"
      >
        <img
          src="/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png"
          alt="Aetheris CRM"
          className="h-16 sm:h-[72px] w-auto object-contain"
        />
      </button>

      <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
        {(
          [
            { id: 'steps', label: 'Step-by-Step' },
            { id: 'roles', label: 'Role Dashboards' },
            { id: 'modules', label: 'Modules' },
            { id: 'plans', label: 'Plans' },
            ...(!profile ? [{ id: 'login' as const, label: 'Sign In' }] : []),
          ] as const
        ).map((link) => {
          const active = activePage === link.id;
          return (
            <button
              key={link.id}
              type="button"
              onClick={() => navigateTo(link.id)}
              className={`transition-colors whitespace-nowrap shrink-0 underline-offset-4 ${
                active
                  ? 'text-emerald-700 font-semibold underline'
                  : 'hover:text-emerald-700 hover:underline'
              }`}
            >
              {link.label}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0">
        {profile ? (
          <button
            type="button"
            onClick={() => logOut()}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigateTo('register')}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Start Company
          </button>
        )}
      </div>
    </header>
  );

  // =========================================================================
  // 3. SHARED FOOTER
  // =========================================================================
  const renderFooter = () => (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-12 space-y-10">
        <div className="p-6 sm:p-8 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Ready to organize your sales pipeline and company workforce?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Launch an isolated workspace starting free with 25 GB storage, direct HR staff
              onboarding, and protected role dashboards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('register')}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>Create Company Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('plans')}
              className="px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:border-emerald-600 text-slate-700 hover:text-emerald-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              Compare Plans
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pt-2">
          <div className="lg:col-span-4 space-y-3">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="inline-block text-left"
            >
              <img
                src="/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png"
                alt="Aetheris CRM"
                className="h-16 sm:h-[72px] w-auto object-contain"
              />
            </button>
            <p className="text-xs text-slate-600 leading-relaxed max-w-xs">
              Unified multi-tenant SaaS CRM, 7-stage sales pipeline, HR employee management,
              daily attendance clock, and role-isolated company operations.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-emerald-700 pt-1">
              <span>Company-Isolated Data</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>Encrypted Vault</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>Up to 2 TB Storage</span>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold text-slate-900">Platform Pages</h3>
            <ul className="space-y-2 text-xs text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('steps')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  Step-by-Step Guide
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('roles')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  Role Dashboards
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('modules')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  CRM &amp; HR Modules
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold text-slate-900">Plans &amp; Storage</h3>
            <ul className="space-y-2 text-xs text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('plans')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  Starter Free (25 GB)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('plans')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  Growth Pro (250 GB)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('plans')}
                  className="hover:text-emerald-700 transition-colors"
                >
                  Enterprise Suite (2 TB)
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold text-slate-900">Account Pages</h3>
            <ul className="space-y-2 text-xs text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('register')}
                  className="hover:text-emerald-700 transition-colors text-left font-semibold text-emerald-700"
                >
                  Create New Company
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('login')}
                  className="hover:text-emerald-700 transition-colors text-left"
                >
                  Sign In to Workspace
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigateTo('invite')}
                  className="hover:text-emerald-700 transition-colors text-left"
                >
                  Join Team with Invite
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} Aetheris CRM. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <span>Role-Based Access Protection</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Back to Top
            </button>
          </div>
        </div>
      </div>
    </footer>
  );

  // =========================================================================
  // 4. DEDICATED SIGNED-IN ONBOARDING PAGE
  // =========================================================================
  if (mode === 'onboarding') {
    return (
      <div className="relative z-10 min-h-screen flex flex-col bg-transparent text-slate-900">
        {renderNavbar()}

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 lg:px-12 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold text-emerald-700">Signed In · {profile?.email}</p>
              <h1 className="font-display text-3xl font-bold text-slate-900 [text-wrap:balance]">
                Complete your company setup or join your team.
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your personal account is ready. Name your organization below and pick a plan to open
                your company workspace immediately.
              </p>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Company Workspace Setup
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">Signed in as {profile?.email}</p>
                </div>
                <Building2 className="w-5 h-5 text-emerald-600 shrink-0" />
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {authError}
                </div>
              )}

              {pendingInvites.length > 0 && (
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <UserPlus className="w-4 h-4" />
                    <span>Pending Team Invitation Found</span>
                  </div>
                  {pendingInvites.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-3 pt-1">
                      <div className="text-xs text-slate-700">
                        <span className="font-semibold">{inv.organizationName}</span> · Role:{' '}
                        <span className="capitalize">{inv.role.replace('_', ' ')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAcceptInviteSubmit(inv.token)}
                        disabled={submitting}
                        className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs whitespace-nowrap"
                      >
                        Accept Invite
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleWorkspaceSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Company Name
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Acme Global Technologies"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Website (Optional)
                    </label>
                    <input
                      type="text"
                      value={companyWebsite}
                      onChange={(e) => setCompanyWebsite(e.target.value)}
                      placeholder="https://company.com"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Company Size
                    </label>
                    <select
                      value={companySize}
                      onChange={(e) => setCompanySize(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                    >
                      <option value="1-10">1–10 employees</option>
                      <option value="11-50">11–50 employees</option>
                      <option value="51-200">51–200 employees</option>
                      <option value="200+">200+ employees</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Industry
                    </label>
                    <select
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                    >
                      <option>Software &amp; Technology</option>
                      <option>Financial Services</option>
                      <option>E-Commerce &amp; Retail</option>
                      <option>Healthcare &amp; Biotech</option>
                      <option>Consulting &amp; Agency</option>
                      <option>Logistics &amp; Manufacturing</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Country
                    </label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Subscription Plan</span>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded-md text-xs">
                      <button
                        type="button"
                        onClick={() => setBillingCycle('monthly')}
                        className={`px-2.5 py-1 rounded font-medium ${
                          billingCycle === 'monthly'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('annual')}
                        className={`px-2.5 py-1 rounded font-medium ${
                          billingCycle === 'annual'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600'
                        }`}
                      >
                        Annual
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {plans.map((plan) => {
                      const tierKey = plan.tier as 'free' | 'pro' | 'enterprise';
                      const priceCents =
                        billingCycle === 'annual'
                          ? plan.annualPriceCents
                          : plan.monthlyPriceCents;
                      return (
                        <button
                          key={plan.tier}
                          type="button"
                          onClick={() => setPlanTier(tierKey)}
                          className={`p-3 rounded-lg border text-left transition-colors ${
                            planTier === tierKey
                              ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold">
                              {plan.name.replace(' Plan', '')}
                            </span>
                            {planTier === tierKey && (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </div>
                          <div className="font-mono-num text-base font-bold mt-1 text-slate-900">
                            {formatPlanPrice(priceCents)}
                            <span className="text-[11px] font-normal text-slate-500">/mo</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={seedDemoData}
                    onChange={(e) => setSeedDemoData(e.target.checked)}
                    className="rounded border-slate-300 accent-emerald-600"
                  />
                  <span>
                    Populate realistic starter CRM contacts, deals, departments &amp; attendance
                    logs
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <span>
                    {submitting ? 'Provisioning Workspace...' : 'Create & Open Workspace'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Have an employee invite token? Paste here"
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  disabled={!inviteToken.trim() || submitting}
                  onClick={() => handleAcceptInviteSubmit(inviteToken)}
                  className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Join Team
                </button>
              </div>
            </div>
          </div>
        </main>

        {renderFooter()}
      </div>
    );
  }

  // =========================================================================
  // 5. DEDICATED PUBLIC PAGES RENDERER
  // =========================================================================
  const isAuthPage =
    activePage === 'login' || activePage === 'register' || activePage === 'invite';

  return (
    <div id="top" className="relative z-10 min-h-screen flex flex-col bg-transparent text-slate-900">
      {renderNavbar()}

      <main className="flex-1">
        <AnimatePresence mode="wait">
          {/* ---------------------------------------------------------------
              PAGE: HOME (Pure Visual Showcase — NO Login System on Home)
          ---------------------------------------------------------------- */}
          {activePage === 'home' && (
            <motion.div
              key="page-home"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            >
              {/* HERO SECTION */}
              <section className="max-w-7xl w-full mx-auto px-6 lg:px-12 pt-10 pb-14 lg:pt-14 lg:pb-16 space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                  <div className="lg:col-span-5 space-y-6">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700">
                      <span>Multi-Tenant Company CRM</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>Workforce HR</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>Role Isolation</span>
                    </div>

                    <h1 className="font-display text-4xl sm:text-5xl xl:text-[52px] font-bold text-slate-900 leading-[1.06] [text-wrap:balance]">
                      One calm workspace for your sales pipeline and entire team.
                    </h1>

                    <p className="text-base text-slate-600 leading-relaxed max-w-lg">
                      Set up your company in two clear steps, let HR onboard staff directly, and
                      keep Admin, HR, Supervisors, Team Leaders, and Employees in clean, protected
                      dashboards.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigateTo('register')}
                        className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Start Your Company</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTo('steps')}
                        className="px-5 py-3 rounded-lg bg-white border border-slate-300 hover:border-emerald-600 hover:text-emerald-700 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        See How It Works
                      </button>
                    </div>
                  </div>

                  {/* Interactive Visual Showcase */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeHeroObj.id}
                          initial={{ opacity: 0.45, scale: 1.01 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0.45 }}
                          transition={{ duration: 0.24, ease: SMOOTH_EASE }}
                          className="relative"
                        >
                          {!heroImgFailed ? (
                            <img
                              src={activeHeroObj.src}
                              alt={activeHeroObj.alt}
                              referrerPolicy="no-referrer"
                              onError={() => setHeroImgFailed(true)}
                              className="w-full h-[300px] sm:h-[380px] object-cover"
                            />
                          ) : (
                            <div className="w-full h-[300px] sm:h-[380px] bg-emerald-50 flex flex-col items-center justify-center p-8 text-center space-y-2">
                              <Building2 className="w-10 h-10 text-emerald-700" />
                              <p className="text-base font-semibold text-slate-900">
                                {activeHeroObj.caption}
                              </p>
                            </div>
                          )}

                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6 flex flex-wrap items-end justify-between gap-4">
                            <div>
                              <p className="text-xs font-semibold text-emerald-300">
                                {activeHeroObj.statLabel}
                              </p>
                              <p className="font-display text-lg sm:text-xl font-bold text-white">
                                {activeHeroObj.caption}
                              </p>
                            </div>
                            <span className="text-xs font-medium text-slate-200">
                              {activeHeroObj.statValue}
                            </span>
                          </div>
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-white border border-slate-200">
                      {HERO_SCENES.map((scene) => {
                        const active = activeHeroScene === scene.id;
                        return (
                          <button
                            key={scene.id}
                            type="button"
                            onClick={() => {
                              setHeroImgFailed(false);
                              setActiveHeroScene(scene.id);
                            }}
                            className={`relative py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                              active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="heroSceneTab"
                                transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                                className="absolute inset-0 rounded-lg bg-emerald-600"
                              />
                            )}
                            <span className="relative z-10">{scene.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 4-Column Proof Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-200">
                  <div className="p-4 rounded-xl bg-white border border-slate-200">
                    <div className="font-mono-num text-xl font-bold text-slate-900">2 Steps</div>
                    <div className="text-xs text-slate-600 mt-1">Guided company setup</div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-slate-200">
                    <div className="font-mono-num text-xl font-bold text-emerald-700">5 Roles</div>
                    <div className="text-xs text-slate-600 mt-1">Isolated role dashboards</div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-slate-200">
                    <div className="font-mono-num text-xl font-bold text-slate-900">7 Stages</div>
                    <div className="text-xs text-slate-600 mt-1">Visual deal pipeline</div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-slate-200">
                    <div className="font-mono-num text-xl font-bold text-emerald-700">Up to 2 TB</div>
                    <div className="text-xs text-slate-600 mt-1">Company cloud storage</div>
                  </div>
                </div>
              </section>

              {/* OVERVIEW 1: 4-STEP LAUNCH PATH */}
              <section className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-14 border-t border-slate-200 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="max-w-2xl space-y-2">
                    <p className="text-xs font-semibold text-emerald-700">01. How It Works</p>
                    <h2 className="font-display text-3xl font-bold text-slate-900 [text-wrap:balance]">
                      Launch your entire company workflow in four straightforward steps.
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('steps')}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Open Interactive Walkthrough</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {COMPANY_JOURNEY_STEPS.map((item) => (
                    <div
                      key={item.step}
                      className="p-5 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <span className="font-mono-num text-xs font-bold text-emerald-700">
                          Step {item.step}
                        </span>
                        <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
                      </div>
                      <div className="pt-3 border-t border-slate-100 text-[11px] font-medium text-emerald-700">
                        {item.who}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* OVERVIEW 2: 5 PROTECTED ROLE DASHBOARDS */}
              <section className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-14 border-t border-slate-200 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="max-w-2xl space-y-2">
                    <p className="text-xs font-semibold text-emerald-700">
                      02. Role-Based Access Control
                    </p>
                    <h2 className="font-display text-3xl font-bold text-slate-900 [text-wrap:balance]">
                      Five isolated dashboards so every team member sees only their work.
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('roles')}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Preview Live Role Consoles</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {ROLE_PREVIEWS.map((role) => (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => {
                        setActiveRolePreview(role.id);
                        navigateTo('roles');
                      }}
                      className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-500 transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                          {role.id === 'owner' && <ShieldCheck className="w-4 h-4" />}
                          {role.id === 'hr' && <Users className="w-4 h-4" />}
                          {role.id === 'supervisor' && <BarChart3 className="w-4 h-4" />}
                          {role.id === 'team_leader' && <FolderKanban className="w-4 h-4" />}
                          {role.id === 'employee' && <Clock className="w-4 h-4" />}
                        </div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          {role.label}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                          {role.summary}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                        <span>Inspect Role</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* OVERVIEW 3: VISUAL PLATFORM MODULES BENTO */}
              <section className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-14 border-t border-slate-200 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="max-w-2xl space-y-2">
                    <p className="text-xs font-semibold text-emerald-700">03. Connected Suite</p>
                    <h2 className="font-display text-3xl font-bold text-slate-900 [text-wrap:balance]">
                      CRM sales pipeline, HR attendance, tasks, and Admin Credential Vault.
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('modules')}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Explore All Modules</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-slate-200 bg-white">
                    <img
                      src="/src/assets/images/team_collaboration_bright_1797250121207.jpg"
                      alt="Team leaders collaborating on CRM pipeline and operations"
                      referrerPolicy="no-referrer"
                      className="w-full h-60 sm:h-64 object-cover"
                    />
                    <div className="p-5 flex items-center justify-between gap-4 border-t border-slate-100">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          7-Stage Sales Pipeline &amp; Client Directory
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Capture leads, convert in one click, and close deals visually across
                          stages.
                        </p>
                      </div>
                      <Briefcase className="w-5 h-5 text-emerald-600 shrink-0" />
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white">
                    <img
                      src="/src/assets/images/hr_attendance_visual_1797254026190.jpg"
                      alt="HR specialists onboarding employees and reviewing attendance"
                      referrerPolicy="no-referrer"
                      className="w-full h-60 sm:h-64 object-cover"
                    />
                    <div className="p-5 flex items-center justify-between gap-4 border-t border-slate-100">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          Direct HR Hiring &amp; Time Clock
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Create or remove staff directly, approve leaves, and log daily shifts.
                        </p>
                      </div>
                      <Calendar className="w-5 h-5 text-emerald-600 shrink-0" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {MODULE_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveModuleTab(cat.id);
                          navigateTo('modules');
                        }}
                        className="text-left p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-500 transition-colors space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <Icon className="w-4 h-4 text-emerald-600" />
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {cat.label}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {cat.items.map((item) => item.name).join(' · ')}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* OVERVIEW 4: STORAGE & PLANS SNAPSHOT */}
              <section className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-14 border-t border-slate-200 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="max-w-2xl space-y-2">
                    <p className="text-xs font-semibold text-emerald-700">04. Storage &amp; Plans</p>
                    <h2 className="font-display text-3xl font-bold text-slate-900">
                      Generous cloud storage built into every tier.
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('plans')}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Compare Monthly &amp; Annual Billing</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {plans.map((tier) => {
                    const tierKey = tier.tier as 'free' | 'pro' | 'enterprise';
                    return (
                      <div
                        key={tier.tier}
                        className="p-6 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-5"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h3 className="font-display text-base font-bold text-slate-900">
                              {tier.name}
                            </h3>
                            <span className="font-mono-num text-sm font-bold text-emerald-700">
                              {formatPlanPrice(tier.monthlyPriceCents)}/mo
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                            <span>
                              {tier.maxEmployees < 0 || tier.maxEmployees >= 9999
                                ? 'Unlimited Seats'
                                : `Up to ${tier.maxEmployees} Seats`}
                            </span>
                            <span className="font-mono-num">{tier.storageLabel} Storage</span>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {tier.featuresSummary}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => navigateTo('register', tierKey)}
                          className="w-full py-2 px-4 rounded-lg bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          Start with {tier.name}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </motion.div>
          )}

          {/* ---------------------------------------------------------------
              PAGE: STEP-BY-STEP GUIDE (/steps)
          ---------------------------------------------------------------- */}
          {activePage === 'steps' && (
            <motion.section
              key="page-steps"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-12 lg:py-16 space-y-10"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-semibold text-emerald-700">Step-by-Step Guide</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 [text-wrap:balance]">
                    How any company launches and runs on Aetheris CRM.
                  </h1>
                  <p className="text-sm text-slate-600">
                    Click any step on the left to inspect the workflow and preview on the right.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('register')}
                  className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Start Step 01</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 space-y-3 flex flex-col justify-between">
                  {COMPANY_JOURNEY_STEPS.map((item, idx) => {
                    const active = activeStepIdx === idx;
                    return (
                      <motion.button
                        key={item.step}
                        type="button"
                        onClick={() => setActiveStepIdx(idx)}
                        whileHover={{ x: 2 }}
                        className={`w-full text-left p-5 rounded-2xl border transition-colors space-y-2 ${
                          active
                            ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`font-mono-num text-xs font-bold px-2.5 py-1 rounded-md ${
                                active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              Step {item.step}
                            </span>
                            <h2 className="font-display text-base font-bold text-slate-900">
                              {item.title}
                            </h2>
                          </div>
                          <ArrowRight
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
                        <div className="text-[11px] font-medium text-emerald-700">{item.who}</div>
                      </motion.button>
                    );
                  })}
                </div>

                <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={COMPANY_JOURNEY_STEPS[activeStepIdx].step}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                      className="flex-1 flex flex-col justify-between"
                    >
                      <div className="relative h-60 sm:h-68 bg-emerald-50 overflow-hidden">
                        <img
                          src={
                            activeStepIdx === 0
                              ? '/src/assets/images/hero_green_office_1797250121976.jpg'
                              : activeStepIdx === 1
                                ? '/src/assets/images/hr_attendance_visual_1797254026190.jpg'
                                : activeStepIdx === 2
                                  ? '/src/assets/images/role_command_visual_1797254024564.jpg'
                                  : '/src/assets/images/team_collaboration_bright_1797250121207.jpg'
                          }
                          alt={COMPANY_JOURNEY_STEPS[activeStepIdx].title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent p-5 flex items-end">
                          <div>
                            <span className="text-xs font-semibold text-emerald-300">
                              Step {COMPANY_JOURNEY_STEPS[activeStepIdx].step} Preview
                            </span>
                            <h3 className="font-display text-xl font-bold text-white">
                              {COMPANY_JOURNEY_STEPS[activeStepIdx].title}
                            </h3>
                          </div>
                        </div>
                      </div>

                      <div className="p-6 space-y-5 flex-1 flex flex-col justify-between">
                        {activeStepIdx === 0 && (
                          <div className="grid grid-cols-3 gap-3">
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                              <div className="text-[11px] text-slate-500">Account</div>
                              <div className="text-xs font-bold text-slate-900 mt-1">Main Admin</div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                              <div className="text-[11px] text-emerald-700">Selected Tier</div>
                              <div className="text-xs font-bold text-emerald-900 mt-1">
                                25 GB – 2 TB
                              </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                              <div className="text-[11px] text-slate-500">Provisioning</div>
                              <div className="text-xs font-bold text-slate-900 mt-1">
                                Instant Tenant
                              </div>
                            </div>
                          </div>
                        )}

                        {activeStepIdx === 1 && (
                          <div className="space-y-2.5">
                            {[
                              { role: 'Sales Executive', dept: 'Revenue', status: 'Password & Leave Ready' },
                              { role: 'Team Leader', dept: 'Operations', status: 'Dashboard Assigned' },
                            ].map((row) => (
                              <div
                                key={row.role}
                                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                              >
                                <div>
                                  <span className="font-bold text-slate-900">{row.role}</span>
                                  <span className="text-slate-400 mx-2">·</span>
                                  <span className="text-slate-600">{row.dept}</span>
                                </div>
                                <span className="font-semibold text-emerald-700">{row.status}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {activeStepIdx === 2 && (
                          <div className="grid grid-cols-5 gap-2 text-center">
                            {['Admin', 'HR', 'Supervisor', 'Leader', 'Staff'].map((tier, tIdx) => (
                              <div
                                key={tier}
                                className={`p-2.5 rounded-xl border text-[11px] font-semibold ${
                                  tIdx === 0
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-800'
                                }`}
                              >
                                {tier}
                              </div>
                            ))}
                          </div>
                        )}

                        {activeStepIdx === 3 && (
                          <div className="grid grid-cols-3 gap-3">
                            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                              <div className="text-[11px] text-emerald-700">Pipeline</div>
                              <div className="font-mono-num text-sm font-bold text-slate-900 mt-1">
                                7 Deal Stages
                              </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                              <div className="text-[11px] text-slate-500">Attendance</div>
                              <div className="font-mono-num text-sm font-bold text-slate-900 mt-1">
                                Daily Clock
                              </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                              <div className="text-[11px] text-slate-500">Security</div>
                              <div className="font-mono-num text-sm font-bold text-slate-900 mt-1">
                                Admin Vault
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-4">
                          <p className="text-xs text-slate-700 leading-relaxed max-w-sm">
                            {COMPANY_JOURNEY_STEPS[activeStepIdx].outcome}
                          </p>
                          <button
                            type="button"
                            onClick={() => navigateTo('register')}
                            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                          >
                            Create Company
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </motion.section>
          )}

          {/* ---------------------------------------------------------------
              PAGE: ROLE DASHBOARDS (/roles)
          ---------------------------------------------------------------- */}
          {activePage === 'roles' && (
            <motion.section
              key="page-roles"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-12 lg:py-16 space-y-8"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-semibold text-emerald-700">Protected Role Workspaces</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 [text-wrap:balance]">
                    Every role signs in to a dedicated, isolated dashboard.
                  </h1>
                </div>

                <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-white border border-slate-200">
                  {ROLE_PREVIEWS.map((role) => {
                    const active = activeRolePreview === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => setActiveRolePreview(role.id)}
                        className={`relative px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="showcaseRoleTab"
                            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                            className="absolute inset-0 rounded-lg bg-emerald-600"
                          />
                        )}
                        <span className="relative z-10">{role.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeRoleObj.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
                >
                  <div className="lg:col-span-5 p-7 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-6">
                    <div className="space-y-4">
                      <div className="text-xs font-semibold text-emerald-700">
                        {activeRoleObj.label} View
                      </div>
                      <h2 className="font-display text-2xl font-bold text-slate-900">
                        {activeRoleObj.headline}
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {activeRoleObj.summary}
                      </p>
                      <div className="space-y-2.5 pt-2">
                        {activeRoleObj.highlights.map((item) => (
                          <div key={item} className="flex items-start gap-2.5 text-xs text-slate-700">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                      Access Boundary: {activeRoleObj.protection}
                    </div>
                  </div>

                  <div className="lg:col-span-7 p-6 sm:p-7 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                          {activeRoleObj.id === 'owner' && <ShieldCheck className="w-4 h-4" />}
                          {activeRoleObj.id === 'hr' && <Users className="w-4 h-4" />}
                          {activeRoleObj.id === 'supervisor' && <BarChart3 className="w-4 h-4" />}
                          {activeRoleObj.id === 'team_leader' && <FolderKanban className="w-4 h-4" />}
                          {activeRoleObj.id === 'employee' && <Clock className="w-4 h-4" />}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {activeRoleObj.label} Console Preview
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Live isolated workspace layout
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700">
                        Protected Session
                      </span>
                    </div>

                    {activeRoleObj.id === 'owner' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-3">
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                            <div className="text-[11px] text-emerald-700">Company Revenue</div>
                            <div className="font-mono-num text-lg font-bold text-slate-900 mt-1">
                              Full Pipeline
                            </div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[11px] text-slate-500">Credential Vault</div>
                            <div className="font-mono-num text-lg font-bold text-emerald-700 mt-1">
                              Admin Only
                            </div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[11px] text-slate-500">Billing &amp; Plan</div>
                            <div className="font-mono-num text-lg font-bold text-slate-900 mt-1">
                              250 GB Pro
                            </div>
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="text-xs font-bold text-slate-800">
                            Admin Credential Vault Access
                          </div>
                          {[
                            { user: 'HR Lead', role: 'HR Manager', state: 'Password Visible to Admin' },
                            { user: 'Sales Lead', role: 'Team Leader', state: 'Password Reset Ready' },
                          ].map((row) => (
                            <div
                              key={row.user}
                              className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200 text-xs"
                            >
                              <span className="font-semibold text-slate-900">
                                {row.user} · {row.role}
                              </span>
                              <span className="text-emerald-700 font-medium">{row.state}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeRoleObj.id === 'hr' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                            <div className="text-[11px] text-emerald-700">Direct Employee Hiring</div>
                            <div className="text-sm font-bold text-slate-900 mt-1">
                              Create &amp; Remove Staff Directly
                            </div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[11px] text-slate-500">Leave Queue</div>
                            <div className="text-sm font-bold text-slate-900 mt-1">
                              Annual · Sick · Casual
                            </div>
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <div className="text-xs font-bold text-slate-800">
                            Employee Onboarding Card
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                              Name &amp; Job Title
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                              Role &amp; Department
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                              Initial Password
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeRoleObj.id === 'supervisor' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-3">
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                            <div className="text-[11px] text-emerald-700">Team Attendance</div>
                            <div className="font-mono-num text-lg font-bold text-slate-900 mt-1">
                              Daily Check-Ins
                            </div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[11px] text-slate-500">Leave Approvals</div>
                            <div className="font-mono-num text-lg font-bold text-emerald-700 mt-1">
                              1-Click Review
                            </div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[11px] text-slate-500">Projects</div>
                            <div className="font-mono-num text-lg font-bold text-slate-900 mt-1">
                              Live Progress
                            </div>
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="text-xs font-bold text-slate-800">
                            Department Completion
                          </div>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                                <span>Sales Pipeline Target</span>
                                <span className="font-mono-num font-semibold text-emerald-700">
                                  84%
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                <div className="h-full w-[84%] rounded-full bg-emerald-600" />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                                <span>On-Time Attendance</span>
                                <span className="font-mono-num font-semibold text-emerald-700">
                                  96%
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                <div className="h-full w-[96%] rounded-full bg-emerald-500" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeRoleObj.id === 'team_leader' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-4 gap-2.5">
                          {['New Leads', 'Qualified', 'Proposal', 'Won'].map((stage, i) => (
                            <div
                              key={stage}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                            >
                              <div className="text-[11px] font-bold text-slate-800">{stage}</div>
                              <div
                                className={`p-2 rounded-lg text-[10px] font-medium ${
                                  i === 3
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white border border-slate-200 text-slate-700'
                                }`}
                              >
                                Client Deal #{i + 1}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                          Convert leads to deals, assign tasks, and coordinate daily client
                          follow-ups.
                        </div>
                      </div>
                    )}

                    {activeRoleObj.id === 'employee' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                            <div className="text-[11px] text-emerald-700">Daily Time Clock</div>
                            <div className="font-mono-num text-lg font-bold text-slate-900">
                              Check In / Out
                            </div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                            <div className="text-[11px] text-slate-500">My Profile Security</div>
                            <div className="text-sm font-bold text-slate-900">
                              Change Own Password Anytime
                            </div>
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">
                            Leave Balances · Tasks · Calendar · Documents
                          </span>
                          <span className="text-emerald-700 font-semibold">
                            Strictly Private View
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        Every member automatically opens their role view on sign-in.
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateTo('register')}
                        className="font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>Start Company</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </motion.section>
          )}

          {/* ---------------------------------------------------------------
              PAGE: MODULES (/modules)
          ---------------------------------------------------------------- */}
          {activePage === 'modules' && (
            <motion.section
              key="page-modules"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-12 lg:py-16 space-y-10"
            >
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-semibold text-emerald-700">Connected Modules</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 [text-wrap:balance]">
                    Customer sales, employee HR, and daily workflows in one visual suite.
                  </h1>
                </div>

                <div className="flex flex-wrap p-1 rounded-xl bg-white border border-slate-200 gap-1">
                  {MODULE_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const active = activeModuleTab === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveModuleTab(cat.id)}
                        className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                          active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="moduleCatTab"
                            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                            className="absolute inset-0 rounded-lg bg-emerald-600"
                          />
                        )}
                        <Icon className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-slate-200 bg-white">
                  {!collabImgFailed ? (
                    <img
                      src="/src/assets/images/team_collaboration_bright_1797250121207.jpg"
                      alt="Team leaders reviewing sales pipeline and HR operations together"
                      referrerPolicy="no-referrer"
                      onError={() => setCollabImgFailed(true)}
                      className="w-full h-64 sm:h-72 object-cover"
                    />
                  ) : (
                    <div className="w-full h-64 sm:h-72 bg-emerald-50 flex flex-col items-center justify-center p-6 text-center space-y-2">
                      <Users className="w-8 h-8 text-emerald-700" />
                      <p className="text-sm font-semibold text-slate-900">
                        Built for Every Department
                      </p>
                    </div>
                  )}
                  <div className="p-5 flex items-center justify-between gap-4 border-t border-slate-100">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Sales &amp; Team Collaboration
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Contacts, leads, deals, and project milestones synced across departments.
                      </p>
                    </div>
                    <Briefcase className="w-5 h-5 text-emerald-600 shrink-0" />
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white">
                  {!hrImgFailed ? (
                    <img
                      src="/src/assets/images/hr_attendance_visual_1797254026190.jpg"
                      alt="HR specialists checking employee attendance and onboarding profiles"
                      referrerPolicy="no-referrer"
                      onError={() => setHrImgFailed(true)}
                      className="w-full h-64 sm:h-72 object-cover"
                    />
                  ) : (
                    <div className="w-full h-64 sm:h-72 bg-emerald-50 flex flex-col items-center justify-center p-6 text-center space-y-2">
                      <Clock className="w-8 h-8 text-emerald-700" />
                      <p className="text-sm font-semibold text-slate-900">HR &amp; Daily Attendance</p>
                    </div>
                  )}
                  <div className="p-5 flex items-center justify-between gap-4 border-t border-slate-100">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Direct HR Onboarding &amp; Clock
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Instant employee accounts, leave approvals, and daily attendance logs.
                      </p>
                    </div>
                    <Calendar className="w-5 h-5 text-emerald-600 shrink-0" />
                  </div>
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeModuleGroup.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                  className="grid grid-cols-1 md:grid-cols-3 gap-5"
                >
                  {activeModuleGroup.items.map((mod, idx) => (
                    <div
                      key={mod.name}
                      className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-bold text-emerald-700">
                          0{idx + 1}
                        </span>
                        <activeModuleGroup.icon className="w-4 h-4 text-emerald-600" />
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {mod.name}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{mod.detail}</p>
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            </motion.section>
          )}

          {/* ---------------------------------------------------------------
              PAGE: PLANS & STORAGE (/plans)
          ---------------------------------------------------------------- */}
          {activePage === 'plans' && (
            <motion.section
              key="page-plans"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="max-w-7xl w-full mx-auto px-6 lg:px-12 py-12 lg:py-16 space-y-10"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-semibold text-emerald-700">Storage &amp; Plans</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
                    Start free with 25 GB, scale up to 2 TB as you grow.
                  </h1>
                </div>

                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      billingCycle === 'monthly'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Monthly Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      billingCycle === 'annual'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Annual Billing
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {plans.map((tier) => {
                  const tierKey = tier.tier as 'free' | 'pro' | 'enterprise';
                  const priceCents =
                    billingCycle === 'annual' ? tier.annualPriceCents : tier.monthlyPriceCents;
                  const isSelected = planTier === tierKey;
                  return (
                    <motion.div
                      key={tier.tier}
                      whileHover={{ y: -3 }}
                      className={`p-7 rounded-2xl bg-white border flex flex-col justify-between gap-6 transition-colors ${
                        isSelected ? 'border-emerald-600 shadow-sm' : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-lg font-bold text-slate-900">
                            {tier.name}
                          </h2>
                          <span className="font-mono-num text-base font-bold text-emerald-700">
                            {formatPlanPrice(priceCents)}/mo
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{tier.audience}</p>
                        <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                          <span>
                            {tier.maxEmployees < 0 || tier.maxEmployees >= 9999
                              ? 'Unlimited Seats'
                              : `Up to ${tier.maxEmployees} Seats`}
                          </span>
                          <span className="font-mono-num">{tier.storageLabel} Storage</span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                          {tier.featuresSummary}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigateTo('register', tierKey)}
                        className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-800'
                        }`}
                      >
                        Choose {tier.name} &amp; Register
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </motion.section>
          )}

          {/* ---------------------------------------------------------------
              DEDICATED AUTH PAGES (/login, /register, /invite)
          ---------------------------------------------------------------- */}
          {isAuthPage && (
            <motion.section
              key={`page-auth-${activePage}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="max-w-6xl w-full mx-auto px-6 lg:px-12 py-12 lg:py-16"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                {/* Left Context / Checklist */}
                <div className="lg:col-span-5 space-y-6">
                  <button
                    type="button"
                    onClick={() => navigateTo('home')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Home Page</span>
                  </button>

                  <div className="space-y-2">
                    <h1 className="font-display text-3xl font-bold text-slate-900 [text-wrap:balance]">
                      {activePage === 'login'
                        ? 'Sign in to your company workspace.'
                        : activePage === 'invite'
                          ? 'Join your company team with an invite code.'
                          : 'Create your company workspace in 2 easy steps.'}
                    </h1>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {activePage === 'login'
                        ? 'Use your Google account or work email and password to open your role-protected dashboard.'
                        : activePage === 'invite'
                          ? 'Enter the invitation token from your HR Manager or Admin and sign in with Google or email.'
                          : 'Start with your personal admin account or Google, then name your company and pick your storage tier.'}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {[
                      {
                        num: '1',
                        title: 'Account Sign-In or Registration',
                        desc: 'Continue instantly with Google or your work email and password.',
                        done: activePage === 'register' && registerStep === 2,
                        active: activePage === 'login' || activePage === 'invite' || (activePage === 'register' && registerStep === 1),
                      },
                      {
                        num: '2',
                        title: 'Company & Storage Tier',
                        desc: 'Choose Starter Free (25 GB), Growth Pro (250 GB), or Enterprise (2 TB).',
                        done: false,
                        active: activePage === 'register' && registerStep === 2,
                      },
                      {
                        num: '3',
                        title: 'Protected Role Dashboard',
                        desc: 'Admin, HR, Supervisor, Team Leader, or Employee views open automatically.',
                        done: false,
                        active: false,
                      },
                    ].map((step) => (
                      <div
                        key={step.num}
                        className={`p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                          step.active
                            ? 'bg-emerald-50 border-emerald-500'
                            : step.done
                              ? 'bg-white border-emerald-200'
                              : 'bg-white border-slate-200'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            step.done || step.active
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {step.done ? <Check className="w-3.5 h-3.5" /> : step.num}
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{step.title}</div>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            {step.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right Focused Auth Card */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5">
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
                    {(
                      [
                        { id: 'login', label: 'Sign In' },
                        { id: 'register', label: 'Create Company' },
                        { id: 'invite', label: 'Join with Invite' },
                      ] as const
                    ).map((tab) => {
                      const active = activePage === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => navigateTo(tab.id)}
                          className={`relative py-2 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                            active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="dedicatedAuthTab"
                              transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                              className="absolute inset-0 rounded-lg bg-emerald-600"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {authError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      {authError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <GoogleMarkIcon />
                    <span>{submitting ? 'Connecting...' : 'Continue with Google'}</span>
                  </button>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>or continue with work email</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <form onSubmit={handleEmailSubmit}>
                    <AnimatePresence mode="wait">
                      {activePage === 'register' && registerStep === 1 && (
                        <motion.div
                          key="reg-step-1"
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          transition={{ duration: 0.18, ease: SMOOTH_EASE }}
                          className="space-y-4"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
                            <span>Step 1 of 2 · Your Admin Account</span>
                            <span className="text-slate-400 font-normal">Next: Company info</span>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Your Full Name
                            </label>
                            <div className="relative">
                              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                              <input
                                type="text"
                                required
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="e.g. Rahim Uddin"
                                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Work Email Address
                            </label>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="name@company.com"
                                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-medium text-slate-700">
                                  Password
                                </label>
                                {password.length > 0 && (
                                  <span
                                    className={`text-[11px] font-medium ${
                                      password.length >= 6 ? 'text-emerald-700' : 'text-amber-600'
                                    }`}
                                  >
                                    {password.length >= 6 ? 'Good' : 'Min 6 chars'}
                                  </span>
                                )}
                              </div>
                              <div className="relative">
                                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                                <input
                                  type={showPassword ? 'text' : 'password'}
                                  required
                                  minLength={6}
                                  value={password}
                                  onChange={(e) => setPassword(e.target.value)}
                                  placeholder="Minimum 6 characters"
                                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword((v) => !v)}
                                  aria-label="Toggle password visibility"
                                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                                >
                                  {showPassword ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-medium text-slate-700">
                                  Confirm Password
                                </label>
                                {confirmPassword.length > 0 && (
                                  <span
                                    className={`text-[11px] font-medium ${
                                      passwordsMatch ? 'text-emerald-700' : 'text-red-600'
                                    }`}
                                  >
                                    {passwordsMatch ? 'Matched' : 'No match'}
                                  </span>
                                )}
                              </div>
                              <input
                                type={showPassword ? 'text' : 'password'}
                                required
                                minLength={6}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Repeat password"
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handleAdvanceRegisterStep}
                            className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                          >
                            <span>Next: Company Details</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </motion.div>
                      )}

                      {activePage === 'register' && registerStep === 2 && (
                        <motion.div
                          key="reg-step-2"
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 12 }}
                          transition={{ duration: 0.18, ease: SMOOTH_EASE }}
                          className="space-y-4"
                        >
                          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                            <div className="text-slate-800 truncate">
                              <span className="font-semibold">Step 2 of 2 · </span>
                              <span>
                                {fullName} ({email})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setRegisterStep(1)}
                              className="text-emerald-700 font-semibold hover:underline shrink-0"
                            >
                              Edit Account
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Company Name
                              </label>
                              <input
                                type="text"
                                required
                                value={companyName}
                                onChange={(e) => setCompanyName(e.target.value)}
                                placeholder="e.g. GreenLeaf Technologies Ltd."
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Industry
                              </label>
                              <select
                                value={industry}
                                onChange={(e) => setIndustry(e.target.value)}
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                              >
                                <option>Software &amp; Technology</option>
                                <option>Financial Services</option>
                                <option>E-Commerce &amp; Retail</option>
                                <option>Healthcare &amp; Biotech</option>
                                <option>Consulting &amp; Agency</option>
                                <option>Logistics &amp; Manufacturing</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Team Size
                              </label>
                              <select
                                value={companySize}
                                onChange={(e) => setCompanySize(e.target.value)}
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                              >
                                <option value="1-10">1–10 employees</option>
                                <option value="11-50">11–50 employees</option>
                                <option value="51-200">51–200 employees</option>
                                <option value="200+">200+ employees</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Country
                              </label>
                              <input
                                type="text"
                                value={country}
                                onChange={(e) => setCountry(e.target.value)}
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Website (Optional)
                              </label>
                              <input
                                type="text"
                                value={companyWebsite}
                                onChange={(e) => setCompanyWebsite(e.target.value)}
                                placeholder="https://company.com"
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-slate-700">
                                Subscription Plan
                              </span>
                              <div className="flex items-center gap-1 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setBillingCycle('monthly')}
                                  className={`px-2 py-0.5 rounded font-medium ${
                                    billingCycle === 'monthly'
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  Monthly
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBillingCycle('annual')}
                                  className={`px-2 py-0.5 rounded font-medium ${
                                    billingCycle === 'annual'
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  Annual
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2.5">
                              {plans.map((plan) => {
                                const tierKey = plan.tier as 'free' | 'pro' | 'enterprise';
                                const priceCents =
                                  billingCycle === 'annual'
                                    ? plan.annualPriceCents
                                    : plan.monthlyPriceCents;
                                return (
                                  <button
                                    key={plan.tier}
                                    type="button"
                                    onClick={() => setPlanTier(tierKey)}
                                    className={`p-3 rounded-lg border text-left transition-colors ${
                                      planTier === tierKey
                                        ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                                        : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-semibold">
                                        {plan.name.replace(' Plan', '')}
                                      </span>
                                      {planTier === tierKey && (
                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      )}
                                    </div>
                                    <div className="font-mono-num text-base font-bold text-slate-900 mt-1">
                                      {formatPlanPrice(priceCents)}
                                      <span className="text-[11px] font-normal text-slate-500">
                                        /mo
                                      </span>
                                    </div>
                                    <div className="text-[10px] font-medium text-emerald-700 mt-0.5">
                                      {plan.storageLabel}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={seedDemoData}
                              onChange={(e) => setSeedDemoData(e.target.checked)}
                              className="rounded border-slate-300 accent-emerald-600"
                            />
                            <span>
                              Include starter sample contacts, deals, departments &amp; attendance
                            </span>
                          </label>

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => setRegisterStep(1)}
                              className="px-4 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap"
                            >
                              Back
                            </button>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
                            >
                              <span>
                                {submitting
                                  ? 'Launching Workspace...'
                                  : 'Create Account & Launch Workspace'}
                              </span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="text-center">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={handleCreateAccountOnly}
                              className="text-xs text-slate-500 hover:text-emerald-700 underline underline-offset-4"
                            >
                              Just create my personal account without a company for now
                            </button>
                          </div>
                        </motion.div>
                      )}

                      {activePage === 'login' && (
                        <motion.div
                          key="signin-tab"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18, ease: SMOOTH_EASE }}
                          className="space-y-4"
                        >
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Work Email Address
                            </label>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="name@company.com"
                                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Password
                            </label>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                              <input
                                type={showPassword ? 'text' : 'password'}
                                required
                                minLength={6}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter your password"
                                className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label="Toggle password visibility"
                                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-end text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setShowForgotNote((v) => !v);
                                if (!forgotEmail && email) setForgotEmail(email);
                                setForgotError(null);
                                setForgotMessage(null);
                              }}
                              className="text-emerald-700 hover:text-emerald-800 font-medium"
                            >
                              {showForgotNote ? 'Hide password reset' : 'Forgot password?'}
                            </button>
                          </div>

                          {showForgotNote && (
                            <div className="p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-200 space-y-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-emerald-900">
                                  Reset Your Password
                                </span>
                                <div className="flex items-center gap-2 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setForgotStep('request');
                                      setForgotError(null);
                                    }}
                                    className={
                                      forgotStep === 'request'
                                        ? 'font-bold text-emerald-800 underline'
                                        : 'text-emerald-700 hover:underline'
                                    }
                                  >
                                    1. Request Code
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setForgotStep('verify');
                                      setForgotError(null);
                                    }}
                                    className={
                                      forgotStep === 'verify'
                                        ? 'font-bold text-emerald-800 underline'
                                        : 'text-emerald-700 hover:underline'
                                    }
                                  >
                                    2. Enter Code
                                  </button>
                                </div>
                              </div>

                              {forgotError && (
                                <div className="px-2.5 py-1.5 rounded bg-red-50 border border-red-200 text-red-700 text-[11px]">
                                  {forgotError}
                                </div>
                              )}
                              {forgotMessage && (
                                <div className="px-2.5 py-1.5 rounded bg-white border border-emerald-200 text-emerald-800 text-[11px]">
                                  {forgotMessage}
                                </div>
                              )}

                              <input
                                type="email"
                                value={forgotEmail}
                                onChange={(e) => setForgotEmail(e.target.value)}
                                placeholder="Account email address"
                                className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                              />

                              {forgotStep === 'request' ? (
                                <button
                                  type="button"
                                  disabled={forgotBusy}
                                  onClick={handleRequestResetCode}
                                  className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-60"
                                >
                                  {forgotBusy ? 'Generating Code...' : 'Generate 6-Digit Reset Code'}
                                </button>
                              ) : (
                                <div className="space-y-2">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      maxLength={6}
                                      value={resetCode}
                                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                                      placeholder="6-digit code"
                                      className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg text-slate-900 font-mono-num tracking-widest focus:outline-none focus:border-emerald-600"
                                    />
                                    <input
                                      type="password"
                                      minLength={6}
                                      value={resetNewPassword}
                                      onChange={(e) => setResetNewPassword(e.target.value)}
                                      placeholder="New password (6+ chars)"
                                      className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                                    />
                                  </div>
                                  <p className="text-[11px] text-emerald-800/80">
                                    Ask your Platform Owner / Admin for your active 6-digit reset code.
                                  </p>
                                  <button
                                    type="button"
                                    disabled={forgotBusy}
                                    onClick={handleConfirmResetPassword}
                                    className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-60"
                                  >
                                    {forgotBusy ? 'Verifying...' : 'Verify Code & Reset Password'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <span>{submitting ? 'Signing In...' : 'Sign In to Workspace'}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </motion.div>
                      )}

                      {activePage === 'invite' && (
                        <motion.div
                          key="invite-tab"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18, ease: SMOOTH_EASE }}
                          className="space-y-4"
                        >
                          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Invitation Code
                              </label>
                              <div className="relative">
                                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                                <input
                                  type="text"
                                  required
                                  value={inviteToken}
                                  onChange={(e) => setInviteToken(e.target.value)}
                                  placeholder="Paste invite token from HR or Admin"
                                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setInviteAuthMode('new')}
                                className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                                  inviteAuthMode === 'new'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                New User
                              </button>
                              <button
                                type="button"
                                onClick={() => setInviteAuthMode('existing')}
                                className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                                  inviteAuthMode === 'existing'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Existing Account
                              </button>
                            </div>
                          </div>

                          {inviteAuthMode === 'new' && (
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                                Your Full Name
                              </label>
                              <input
                                type="text"
                                required
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="Full Name"
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          )}

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Invited Work Email
                            </label>
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="name@company.com"
                              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Password
                            </label>
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Minimum 6 characters"
                              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <span>
                              {submitting ? 'Joining Team...' : 'Accept Invite & Join Workspace'}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </form>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {renderFooter()}
    </div>
  );
}
