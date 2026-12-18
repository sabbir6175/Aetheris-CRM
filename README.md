<div align="center">
  <img src="public/assets/aistudio/Aetheris_CRM_Gradient_Logo_617844d6.png" alt="Aetheris CRM Logo" width="320" />
  <h1>Aetheris CRM</h1>
  <p><strong>Multi-Tenant SaaS CRM, Sales Pipeline, HR, Attendance, Payroll, and Productivity Platform</strong></p>
  <p>Manage · Grow · Succeed</p>
</div>

---

## Overview

**Aetheris CRM** is a full-stack, multi-tenant SaaS business operating platform built with **React 19, TypeScript, Tailwind CSS v4, Express, Drizzle ORM, PostgreSQL (Cloud SQL), Firebase Authentication, Three.js, and Recharts**.

It combines a public marketing website, secure multi-company workspace onboarding, full CRM/Sales management, HR & calendar-based attendance with late-arrival approvals, internal company notices & policies, salary tracking with privacy controls, productivity tools, and a private **Platform Owner Super Admin Console** (`/super-admin`).

---

## Key Features

### 1. Public Website & Interactive Visual Experience
- **Multi-Page Marketing Architecture**: Clean, separated public pages (Home overview, Features, Solutions, Pricing, Dedicated Login & Sign Up pages) so authentication never clutters the homepage.
- **Scroll-Reactive 3D Backdrop (`ThreeBackdrop.tsx`)**: Smooth Three.js geometric scene that gently shifts across left, center, and right focal zones while scrolling (respecting `prefers-reduced-motion`).
- **Live Pricing Sync**: Public pricing plans are loaded directly from the PostgreSQL `platform_plans` table and update instantly when edited in the Super Admin Console.
- **Responsive Executive Branding**: Enlarged Aetheris CRM brand logo across the navbar, footer, workspace shell, and Super Admin sidebar.

### 2. Authentication, Persistent Sessions & Password Recovery
- **Dual Authentication**:
  - **Google Sign-In** (via Firebase Authentication)
  - **Email & Password** login and registration (backed by server-side `scrypt` password hashing and persistent server session cookies)
- **Reload Persistence**: Authenticated users remain signed in across browser refreshes and tabs.
- **Forgot Password Flow**: Users can request a 6-digit password reset code (`/api/auth/forgot-password`), which is also visible to the Super Admin inside the console to assist users during recovery, and reset their password cleanly (`/api/auth/reset-password`).
- **Self-Service Profile & Photo Editing**: Every user (including employees and Super Admin) can upload and compress a profile image (PNG/JPG/WebP), update their name/phone, toggle 2FA preference, and set or change their password.

### 3. Role Hierarchy & Access Control (RBAC)
Strict hierarchical power ordering enforced across UI and backend middleware:

1. **Main Admin (`owner`)** — Full company control
2. **Company Admin (`admin`)** — Scoped administrative edit/update/delete permissions
3. **HR Manager (`hr`)** — Employees, departments, notices, policies, attendance, leaves, salary visibility
4. **Line Manager (`line_manager`)** — Team oversight & attendance/late request approvals
5. **Dotted Supervisor (`dotted_supervisor`)** — Matrix supervision & late request review
6. **Supervisor (`supervisor`)** — Shift oversight, weekend configuration & approvals
7. **Team Leader (`team_leader`)** — Frontline attendance/late approvals & task delegation
8. **Employee (`employee`)** — Personal self-service dashboard, check-in/out, late requests, leaves, tasks, notices & policies

*(Additional compatibility roles: `manager`, `sales_rep`.)*

Organizations also include a configurable **Role Permissions Matrix** controlling `View`, `Create`, `Edit`, and `Delete` rights per module.

### 4. Visual Executive & Employee Dashboards
Designed for instant readability and zero clutter:
- **High-Contrast Identity Hero Banner**: Displays employee/user name, employee ID, role label, and work location.
- **Salary Privacy Toggle**: Displays monthly salary with currency formatting and a 1-click Hide/Show privacy mask. *(Backend enforces role-based masking so employees only see their own salary.)*
- **Company Notice Board**: Pinned urgent/important announcements posted by Main Admin, Company Admin, or HR.
- **Company Policies Hub**: Categorized handbook/rules with effective dates and full reader modal.
- **Interactive Data Visualizations (Recharts)**: Monthly attendance donut chart, leave balance progress bars, payroll summary table, pending tasks, and quick actions.

### 5. CRM & Sales Suite
- **Contacts Management**: Full CRUD directory linked to client companies with search & CSV export.
- **Leads Pipeline**: Lead scoring, sources, priorities, follow-up dates, and **1-click Lead-to-Contact/Deal conversion**.
- **Deals & Visual Kanban Pipeline**: Stage progression (`New` → `Contacted` → `Qualified` → `Proposal Sent` → `Negotiation` → `Won` / `Lost`), deal value, win probability, and closing dates.
- **Client Companies (`crm_companies`)**: Account records with industry, contact info, and websites.

### 6. HR, Workforce, Attendance & Payroll
- **Employee Directory**: Employee ID/code, job title, department, reporting manager, joining date, work location, **monthly salary**, and **salary currency**.
- **Departments Management**: Organize teams and assign department managers.
- **Calendar-Based Attendance**:
  - Live **Check In / Check Out** with work duration, break minutes, and overtime calculation.
  - Visual monthly calendar status showing **Present**, **Late**, and **Weekend** days.
  - **Configurable Weekend Days** & shift start/end/grace minutes managed by authorized leadership (Main Admin, HR, Supervisor, Team Leader).
- **Late Arrival Request & Approval Workflow**:
  - Employees who arrive late can submit a late explanation request.
  - Requests route to **Team Leader, Supervisor, Dotted Supervisor, Line Manager, HR, and Admin**.
  - Approving a late request automatically updates that attendance record to **Present**.
- **Leave Management**: Annual, Sick, Casual, Emergency, Unpaid, and Parental leave requests with balance tracking and approval workflow.
- **Company Notices & Policies**: Full CRUD for authorized leadership (`owner`, `admin`, `hr`) and read access for all workspace members.

### 7. Productivity, Comms & Workspace Operations
- **Projects & Tasks**: Track budgets, progress, priorities, due dates, assignees, and project links.
- **Calendar & Meetings**: Schedule internal/client meetings with location, meeting links, and participants.
- **Email Logs**: Log and track outreach communications with template labels.
- **Documents Library**: Store document metadata, categories, file types, and linked entities.
- **Notifications, Automation Rules & Audit Logs**: Real-time unread badges, trigger-action automation rules, and activity logs.
- **Billing, Support Tickets & CSV Export**: Organization invoices, plan info, ticket submission, and reusable CSV export utilities.

### 8. Private Super Admin Platform Owner Console (`/super-admin`)
Strictly restricted to the verified platform owner account and hidden from standard tenant workspaces:
- **Executive Sidebar Layout**: Redesigned deep midnight-slate, emerald, teal, and sky-blue theme with a large, crisp Aetheris CRM brand header, mobile slide-out drawer, live badge counts, and owner avatar card.
- **Owner Identity Hero Banner**: Shows owner photo, full name, email, phone, login method status (`Email & Password Ready` vs `Google Only`), and quick summary metrics (MRR, ARR, Visits, Companies/Users).
- **Owner Profile & Login Password Setup**: Edit avatar photo, name, phone, 2FA flag, and **set or change Email & Password login credentials** right inside the console.
- **Live Website Visitor Analytics**:
  - High-traffic buffered analytics collector (`src/lib/analyticsBuffer.ts`) designed to keep the app responsive under heavy concurrent traffic.
  - Smart **Bar / Area chart switcher** (Total Visits in emerald vs Unique Visitors in sky blue) with automatic single-day bar rendering.
  - Top Visited Pages progress bars and Recent Visits log.
- **Full Website Database Overview**: Live record totals across 16+ modules (Leads, Contacts, Deals & Pipeline Value, CRM Clients, Projects, Tasks, Attendance Logs, Leave Requests, Monthly Payroll, Departments, Events, Documents, Notices, Policies, Emails, Automations, and Invitations).
- **Workforce Role Distribution & Plan Tier Donut Chart**: Accurate color-matched subscription mix with MRR contribution per tier.
- **Complete Platform CRUD Controls**:
  - **Companies**: Create, full edit (including shift & weekend rules), plan switching, suspend/activate, delete.
  - **Users & Encrypted Password Vault**: Create/edit/delete user accounts, set/reset passwords, reveal/copy vault-encrypted saved credentials, and view/copy active **6-digit password reset codes**.
  - **Plans & Pricing**: Create custom tiers, edit pricing/limits/features (published live to the public site), delete custom tiers.
  - **Purchases Ledger**: Update invoice status (`paid`, `pending`, `refunded`), delete records, export CSV.
  - **Support Queue & Global Audit Logs**: Triage/resolve/delete tickets and manage audit entries.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion |
| **3D & Charts** | Three.js, Recharts, Lucide React |
| **Backend** | Express 4, Node.js (`tsx`) |
| **Database & ORM** | PostgreSQL (Cloud SQL), Drizzle ORM, `pg` |
| **Authentication** | Firebase Auth (Google Sign-In + Admin SDK) & HTTP-only server sessions (`scrypt` + encrypted vault) |
| **Security & Scale** | Per-IP auth rate limiting, tenant isolation middleware, security headers, buffered in-memory visitor analytics flusher |

---

## Project Structure

```text
├── public/assets/aistudio/         # Brand logo and static media assets
├── server.ts                       # Express server entry point (API + Vite dev/prod static host)
├── src/
│   ├── App.tsx                     # Root routing (/ vs /super-admin), session bootstrap & data loader
│   ├── index.css                   # Tailwind CSS v4 setup & design tokens
│   ├── db/
│   │   ├── schema.ts               # Drizzle PostgreSQL schema (25+ relational tables)
│   │   ├── index.ts                # Database connection pool
│   │   ├── seed.ts                 # Default plans, permissions & demo data seeding
│   │   └── drizzle.config.ts       # Drizzle Kit configuration
│   ├── middleware/
│   │   ├── auth.ts                 # Session & Firebase token verification
│   │   └── tenant.ts               # Organization scoping, RBAC & Super Admin guard
│   ├── lib/
│   │   ├── analyticsBuffer.ts      # Buffered visitor analytics & in-memory caching
│   │   ├── firebase.ts             # Client Firebase Auth + authFetch wrapper + visit tracker
│   │   ├── firebase-admin.ts       # Server Firebase Admin SDK initialization
│   │   ├── security.ts             # scrypt hashing, AES-256-GCM vault encryption & sanitizers
│   │   └── exportCsv.ts            # Reusable CSV exporter
│   ├── routes/
│   │   ├── authAndOrgs.ts          # Auth, password reset, profile, org creation & invites
│   │   ├── crmRoutes.ts            # Overview, contacts, companies, leads, deals
│   │   ├── hrRoutes.ts             # Employees, departments, attendance, late requests, leaves
│   │   ├── workspaceRoutes.ts      # Tasks, projects, events, emails, docs, notices, policies, billing
│   │   └── platformRoutes.ts       # Private Super Admin API (/api/platform/*)
│   ├── shared/
│   │   └── types.ts                # Shared DTOs, role hierarchy ranks & constants
│   └── components/
│       ├── auth/AuthPortal.tsx     # Public marketing pages, Login, Sign Up & Super Admin Gate
│       ├── layout/AppShell.tsx     # Workspace sidebar, header, org switcher & check-in toggle
│       ├── three/ThreeBackdrop.tsx # Scroll-linked Three.js 3D background
│       └── modules/
│           ├── DashboardView.tsx         # Visual overview, notices, policies, payroll & charts
│           ├── CrmModules.tsx            # Contacts, Leads, Pipeline, Deals, Companies
│           ├── HrModules.tsx             # Employees, Departments, Attendance Calendar, Leaves
│           ├── ProductivityModules.tsx   # Tasks, Projects, Calendar, Emails, Documents
│           ├── AdminAndPlatformModules.tsx # Reports, Automations, Permissions, Billing, Settings, Profile
│           └── SuperAdminConsole.tsx     # Executive Platform Owner Command Center (/super-admin)
```

---

## Database Schema Summary

Defined in `src/db/schema.ts` (PostgreSQL via Drizzle ORM):
- **Identity & Access**: `profiles`, `organizations`, `organization_members`, `invitations`, `role_permissions`, `password_reset_tokens`
- **Billing & Platform**: `platform_plans`, `subscriptions`, `payments`, `support_tickets`, `audit_logs`
- **CRM & Sales**: `crm_companies`, `contacts`, `leads`, `deals`
- **HR & Internal Comms**: `departments`, `attendance`, `late_requests`, `leave_requests`, `company_notices`, `company_policies`
- **Productivity & Automation**: `projects`, `tasks`, `events`, `email_logs`, `documents`, `notifications`, `automation_rules`
- **Analytics**: `site_visit_stats`, `site_visits`

---

## API Routes Overview

| Group | Base Path | Key Endpoints |
| :--- | :--- | :--- |
| **Health** | `/api/health` | `GET /` |
| **Auth & Account** | `/api` | `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /me`, `PATCH /me/profile`, `POST /me/change-password`, `POST /organizations`, `GET /invitations/lookup/:token`, `POST /invitations/accept` |
| **CRM** | `/api/org` | `GET /overview`, CRUD `/contacts`, `/companies`, `/leads`, `POST /leads/:id/convert`, CRUD `/deals` |
| **HR & Attendance** | `/api/org` | `GET /employees`, `GET /invitations`, `GET /departments`, `GET /attendance`, `POST /attendance/check-in`, `POST /attendance/check-out`, `GET/POST /attendance/late-requests`, `GET/POST /leaves` |
| **Workspace** | `/api/org` | CRUD `/tasks`, `/projects`, `/events`, `/emails`, `/documents`, `/notifications`, `/automations`, `/permissions`, `/audit-logs`, `/billing`, `/support-tickets`, `/notices`, `/policies` |
| **Super Admin** | `/api/platform` | `GET /overview`, CRUD `/organizations`, `PATCH /organizations/:id/status`, `PATCH /organizations/:id/plan`, CRUD `/plans`, CRUD `/users`, `PATCH/DELETE /purchases/:id`, `PATCH/DELETE /support-tickets/:id`, `DELETE /audit-logs/:id` |

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your values (never commit `.env` or private secrets to GitHub):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
CREDENTIAL_VAULT_KEY="YOUR_STRONG_RANDOM_SECRET"
DATABASE_URL="postgresql://user:password@host:5432/dbname"
```

---

## Local Development & Scripts

```bash
# 1. Install dependencies
npm install

# 2. Push database schema (if using Drizzle Kit locally)
npx drizzle-kit push --config src/db/drizzle.config.ts

# 3. Start full-stack dev server (Express + Vite middleware on port 3000)
npm run dev

# 4. Type-check
npm run lint

# 5. Build production frontend bundle
npm run build

# 6. Run production server
npm start
```

---

## Super Admin Email & Password Setup Note

If the Platform Owner account is first created via **Google Sign-In**, it will initially have no password hash in the database. To enable Email & Password login on `/super-admin`:

1. Visit `/super-admin` and sign in once with your authorized **Google** account.
2. Click **Set Login Password** in the top banner (or open **Owner Profile** in the sidebar).
3. Save your chosen password — afterward, you can sign in anytime using either **Email & Password** or **Google Sign-In**.

---

## Before Pushing to GitHub

- Ensure `.env` and any private keys or service-account credentials are listed in `.gitignore`.
- Review `firebase-applet-config.json` and database connection settings if your repository is public.
- Run `npm run lint && npm run build` to verify everything compiles cleanly before pushing.
