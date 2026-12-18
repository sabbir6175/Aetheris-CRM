import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  List,
  Lock,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv, formatCurrency } from '../../lib/exportCsv.ts';
import {
  ALL_ASSIGNABLE_ROLES,
  ATTENDANCE_REVIEW_ROLES,
  canManageRole,
  formatRoleLabel,
  LEAVE_TYPES,
  WEEKDAY_NAMES,
  type LateRequestDTO,
  type MemberDTO,
  type OrganizationDTO,
  type OrgRole,
} from '../../shared/types.ts';

interface DepartmentRecord {
  id: number;
  name: string;
  description: string | null;
  managerMemberId: number | null;
}

interface AttendanceRecord {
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
}

interface LeaveRecord {
  id: number;
  memberId: number;
  leaveType: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: string;
  reviewNotes: string | null;
  employeeName: string;
  jobTitle: string;
}

interface CredentialRecord {
  memberId: number;
  fullName: string;
  email: string;
  role: OrgRole;
  jobTitle: string;
  hasPassword: boolean;
  password: string | null;
}

interface HrModulesProps {
  section: 'employees' | 'departments' | 'attendance' | 'leaves';
  organizationId: number;
  organization?: OrganizationDTO | null;
  currentMember: MemberDTO | null;
  globalSearch: string;
  employees: MemberDTO[];
  departments: DepartmentRecord[];
  attendanceRecords: AttendanceRecord[];
  lateRequests: LateRequestDTO[];
  leaveRecords: LeaveRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

function parseWeekendList(raw?: string | null): string[] {
  if (!raw) return ['Sat', 'Sun'];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((d) => (WEEKDAY_NAMES as readonly string[]).includes(d));
}

function formatIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function HrModules({
  section,
  organizationId,
  organization,
  currentMember,
  globalSearch,
  employees,
  departments,
  attendanceRecords,
  lateRequests,
  leaveRecords,
  onRefresh,
  onError,
}: HrModulesProps) {
  const [search, setSearch] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState<MemberDTO | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [lastCreatedToken, setLastCreatedToken] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);

  // Direct Create Employee Form
  const [empFullName, setEmpFullName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empRole, setEmpRole] = useState<OrgRole>('employee');
  const [empDeptId, setEmpDeptId] = useState('');
  const [empJobTitle, setEmpJobTitle] = useState('Team Member');
  const [empCode, setEmpCode] = useState('');
  const [empJoiningDate, setEmpJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [empAnnualLeave, setEmpAnnualLeave] = useState('18');
  const [empSickLeave, setEmpSickLeave] = useState('10');
  const [empCasualLeave, setEmpCasualLeave] = useState('7');
  const [empSalary, setEmpSalary] = useState('0');
  const [empSalaryCurrency, setEmpSalaryCurrency] = useState(organization?.currency || 'USD');
  const [empWorkLocation, setEmpWorkLocation] = useState('Headquarters');
  const [creatingEmp, setCreatingEmp] = useState(false);

  // Full Edit Employee Modal
  const [editingEmp, setEditingEmp] = useState<MemberDTO | null>(null);
  const [edFullName, setEdFullName] = useState('');
  const [edEmail, setEdEmail] = useState('');
  const [edPhone, setEdPhone] = useState('');
  const [edCode, setEdCode] = useState('');
  const [edJobTitle, setEdJobTitle] = useState('');
  const [edDeptId, setEdDeptId] = useState('');
  const [edRole, setEdRole] = useState<OrgRole>('employee');
  const [edJoiningDate, setEdJoiningDate] = useState('');
  const [edStatus, setEdStatus] = useState<'active' | 'inactive'>('active');
  const [edAnnual, setEdAnnual] = useState('18');
  const [edSick, setEdSick] = useState('10');
  const [edCasual, setEdCasual] = useState('7');
  const [edSalary, setEdSalary] = useState('0');
  const [edSalaryCurrency, setEdSalaryCurrency] = useState(organization?.currency || 'USD');
  const [edWorkLocation, setEdWorkLocation] = useState('Headquarters');
  const [savingEmpEdit, setSavingEmpEdit] = useState(false);

  // Main Admin Exclusive Credential Vault
  const [credentials, setCredentials] = useState<CredentialRecord[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [resetTarget, setResetTarget] = useState<CredentialRecord | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [copiedCredId, setCopiedCredId] = useState<number | null>(null);

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<OrgRole>('employee');
  const [invDeptId, setInvDeptId] = useState<string>('');
  const [invJobTitle, setInvJobTitle] = useState('Team Member');

  // Dept form
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  // Attendance Calendar, Location, Late Requests & Weekends
  const [attLocation, setAttLocation] = useState('Headquarters');
  const [attBreakMin, setAttBreakMin] = useState('30');
  const [attViewMode, setAttViewMode] = useState<'calendar' | 'table'>('calendar');
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [calMemberId, setCalMemberId] = useState<number | null>(null);

  const [weekendDays, setWeekendDays] = useState<string[]>(() =>
    parseWeekendList(organization?.weekendDays),
  );
  const [savingWeekends, setSavingWeekends] = useState(false);
  const [weekendsSavedMsg, setWeekendsSavedMsg] = useState(false);

  useEffect(() => {
    setWeekendDays(parseWeekendList(organization?.weekendDays));
  }, [organization?.weekendDays]);

  useEffect(() => {
    if (calMemberId === null && currentMember?.id) {
      setCalMemberId(currentMember.id);
    }
  }, [currentMember?.id, calMemberId]);

  // Late Request modal
  const [lateTarget, setLateTarget] = useState<AttendanceRecord | null>(null);
  const [lateReason, setLateReason] = useState('');
  const [submittingLate, setSubmittingLate] = useState(false);

  // Leave form
  const [leaveType, setLeaveType] = useState<string>(LEAVE_TYPES[0]);
  const [leaveStart, setLeaveStart] = useState(new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  const callerRole: OrgRole = currentMember?.role ?? 'employee';
  const query = (search || globalSearch).trim().toLowerCase();
  const isMainAdmin = callerRole === 'owner' || callerRole === 'admin';
  const canManagePeople =
    isMainAdmin ||
    callerRole === 'hr' ||
    callerRole === 'line_manager' ||
    callerRole === 'dotted_supervisor';
  const canCreatePeople = isMainAdmin || callerRole === 'hr';
  const canReviewAttendance = (ATTENDANCE_REVIEW_ROLES as readonly string[]).includes(callerRole);

  const assignableRolesForCaller = useMemo(
    () => ALL_ASSIGNABLE_ROLES.filter((r) => canManageRole(callerRole, r)),
    [callerRole],
  );

  const loadCredentials = async () => {
    if (!isMainAdmin) return;
    try {
      const res = await authFetch('/api/org/employees/credentials', {}, organizationId);
      if (!res.ok) return;
      const data = await res.json();
      setCredentials(data.credentials ?? []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (section === 'employees' && isMainAdmin) {
      loadCredentials();
    }
  }, [section, isMainAdmin, organizationId, employees.length]);

  const myActiveSession = useMemo(
    () =>
      attendanceRecords.find(
        (r) => r.memberId === currentMember?.id && !r.checkOutAt,
      ) ?? null,
    [attendanceRecords, currentMember?.id],
  );

  const filteredEmployees = useMemo(
    () =>
      employees.filter(
        (e) =>
          !query ||
          e.fullName.toLowerCase().includes(query) ||
          e.email.toLowerCase().includes(query) ||
          (e.employeeCode ?? '').toLowerCase().includes(query) ||
          (e.departmentName ?? '').toLowerCase().includes(query),
      ),
    [employees, query],
  );

  const activeCalendarMember = useMemo(() => {
    if (!canReviewAttendance) return currentMember;
    return employees.find((e) => e.id === calMemberId) ?? currentMember ?? employees[0] ?? null;
  }, [canReviewAttendance, employees, calMemberId, currentMember]);

  const latestAttendanceForCalMember = useMemo(() => {
    if (!activeCalendarMember) return null;
    return attendanceRecords.find((r) => r.memberId === activeCalendarMember.id) ?? null;
  }, [attendanceRecords, activeCalendarMember]);

  const pendingLateByAttId = useMemo(() => {
    const map = new Map<number, LateRequestDTO>();
    lateRequests.forEach((lr) => {
      if (lr.status === 'pending') {
        map.set(lr.attendanceId, lr);
      }
    });
    return map;
  }, [lateRequests]);

  const openEditModal = (emp: MemberDTO) => {
    setEditingEmp(emp);
    setEdFullName(emp.fullName);
    setEdEmail(emp.email);
    setEdPhone(emp.phone ?? '');
    setEdCode(emp.employeeCode ?? `EMP-${100 + emp.id}`);
    setEdJobTitle(emp.jobTitle);
    setEdDeptId(emp.departmentId ? String(emp.departmentId) : '');
    setEdRole(emp.role);
    setEdJoiningDate(emp.joiningDate ?? '');
    setEdStatus(emp.employmentStatus === 'inactive' ? 'inactive' : 'active');
    setEdAnnual(String(emp.annualLeaveBalance));
    setEdSick(String(emp.sickLeaveBalance));
    setEdCasual(String(emp.casualLeaveBalance));
    setEdSalary(String(emp.monthlySalary ?? 0));
    setEdSalaryCurrency(emp.salaryCurrency || organization?.currency || 'USD');
    setEdWorkLocation(emp.workLocation || 'Headquarters');
  };

  const handleSaveEmployeeEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setSavingEmpEdit(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: edFullName,
        phone: edPhone,
        email: edEmail,
        employeeCode: edCode,
        jobTitle: edJobTitle,
        departmentId: edDeptId ? Number(edDeptId) : null,
        joiningDate: edJoiningDate || undefined,
        employmentStatus: edStatus,
        annualLeaveBalance: Number(edAnnual) || 0,
        sickLeaveBalance: Number(edSick) || 0,
        casualLeaveBalance: Number(edCasual) || 0,
        workLocation: edWorkLocation.trim() || 'Headquarters',
      };
      if (canCreatePeople) {
        payload.monthlySalary = Math.max(0, Number(edSalary) || 0);
        payload.salaryCurrency = edSalaryCurrency || organization?.currency || 'USD';
      }
      if (edRole !== editingEmp.role && canManageRole(callerRole, edRole)) {
        payload.role = edRole;
      }
      const res = await authFetch(
        `/api/org/employees/${editingEmp.id}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update employee details.');
      setEditingEmp(null);
      await onRefresh();
      await loadCredentials();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingEmpEdit(false);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingEmp(true);
    try {
      const res = await authFetch(
        '/api/org/employees',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: empFullName,
            email: empEmail,
            phone: empPhone,
            password: empPassword,
            role: empRole,
            departmentId: empDeptId ? Number(empDeptId) : null,
            jobTitle: empJobTitle,
            employeeCode: empCode,
            joiningDate: empJoiningDate,
            annualLeaveBalance: Number(empAnnualLeave) || 18,
            sickLeaveBalance: Number(empSickLeave) || 10,
            casualLeaveBalance: Number(empCasualLeave) || 7,
            monthlySalary: Math.max(0, Number(empSalary) || 0),
            salaryCurrency: empSalaryCurrency || organization?.currency || 'USD',
            workLocation: empWorkLocation.trim() || 'Headquarters',
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create employee.');
      setEmpFullName('');
      setEmpEmail('');
      setEmpPhone('');
      setEmpPassword('');
      setEmpCode('');
      setEmpSalary('0');
      setEmpWorkLocation('Headquarters');
      setCreateOpen(false);
      await onRefresh();
      await loadCredentials();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Employee creation failed.');
    } finally {
      setCreatingEmp(false);
    }
  };

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      const res = await authFetch(
        `/api/org/employees/${resetTarget.memberId}/password`,
        {
          method: 'PATCH',
          body: JSON.stringify({ newPassword: resetPasswordVal }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update employee password.');
      setResetTarget(null);
      setResetPasswordVal('');
      await loadCredentials();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Password update failed.');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(
        '/api/org/invitations',
        {
          method: 'POST',
          body: JSON.stringify({
            email: invEmail,
            fullName: invName,
            role: invRole,
            departmentId: invDeptId ? Number(invDeptId) : null,
            jobTitle: invJobTitle,
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to invite employee.');
      setLastCreatedToken(data.invitation?.token ?? null);
      setInvEmail('');
      setInvName('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Invitation failed.');
    }
  };

  const handleUpdateEmployee = async (id: number, patch: Record<string, unknown>) => {
    try {
      const res = await authFetch(
        `/api/org/employees/${id}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update employee.');
      await onRefresh();
      await loadCredentials();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleRemoveEmployee = async (id: number) => {
    try {
      const res = await authFetch(
        `/api/org/employees/${id}`,
        { method: 'DELETE' },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cannot remove employee.');
      setConfirmRemoveId(null);
      await onRefresh();
      await loadCredentials();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(
        '/api/org/departments',
        {
          method: 'POST',
          body: JSON.stringify({ name: deptName, description: deptDesc }),
        },
        organizationId,
      );
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to create department.');
      }
      setDeptName('');
      setDeptDesc('');
      setDeptOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Create failed.');
    }
  };

  const handleCheckIn = async () => {
    try {
      const res = await authFetch(
        '/api/org/attendance/check-in',
        {
          method: 'POST',
          body: JSON.stringify({ location: attLocation }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check-in failed.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Check-in failed.');
    }
  };

  const handleCheckOut = async () => {
    try {
      const res = await authFetch(
        '/api/org/attendance/check-out',
        {
          method: 'POST',
          body: JSON.stringify({ breakMinutes: Number(attBreakMin) || 0 }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check-out failed.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Check-out failed.');
    }
  };

  const handleSaveWeekends = async () => {
    setSavingWeekends(true);
    try {
      const res = await authFetch(
        '/api/org/attendance/weekends',
        {
          method: 'PATCH',
          body: JSON.stringify({ weekendDays }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save weekend days.');
      setWeekendsSavedMsg(true);
      setTimeout(() => setWeekendsSavedMsg(false), 2500);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Weekend save failed.');
    } finally {
      setSavingWeekends(false);
    }
  };

  const handleSubmitLateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lateTarget) return;
    setSubmittingLate(true);
    try {
      const res = await authFetch(
        '/api/org/attendance/late-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            attendanceId: lateTarget.id,
            reason: lateReason,
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit late request.');
      setLateTarget(null);
      setLateReason('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Late request failed.');
    } finally {
      setSubmittingLate(false);
    }
  };

  const handleReviewLateRequest = async (
    id: number,
    status: 'approved' | 'rejected',
  ) => {
    try {
      const res = await authFetch(
        `/api/org/attendance/late-requests/${id}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            reviewNotes:
              status === 'approved'
                ? 'Approved and converted to Present.'
                : 'Declined after review.',
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Late request review failed.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Review failed.');
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(
        '/api/org/leaves',
        {
          method: 'POST',
          body: JSON.stringify({
            leaveType,
            startDate: leaveStart,
            endDate: leaveEnd,
            reason: leaveReason,
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Leave application failed.');
      setLeaveReason('');
      setLeaveOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Leave application failed.');
    }
  };

  const handleReviewLeave = async (id: number, status: 'approved' | 'rejected') => {
    try {
      const res = await authFetch(
        `/api/org/leaves/${id}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            reviewNotes: status === 'approved' ? 'Approved.' : 'Declined due to capacity.',
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Review failed.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Review failed.');
    }
  };

  // Calendar calculation helpers
  const firstDayOfMonth = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const todayIso = new Date().toISOString().slice(0, 10);

  const memberAttendanceByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!activeCalendarMember) return map;
    attendanceRecords.forEach((r) => {
      if (r.memberId === activeCalendarMember.id) {
        map.set(r.date, r);
      }
    });
    return map;
  }, [attendanceRecords, activeCalendarMember]);

  const approvedLeaveDates = useMemo(() => {
    const set = new Set<string>();
    if (!activeCalendarMember) return set;
    leaveRecords.forEach((lr) => {
      if (lr.memberId !== activeCalendarMember.id || lr.status !== 'approved') return;
      const cur = new Date(lr.startDate);
      const end = new Date(lr.endDate);
      let guard = 0;
      while (cur <= end && guard < 90) {
        set.add(cur.toISOString().slice(0, 10));
        cur.setDate(cur.getDate() + 1);
        guard++;
      }
    });
    return set;
  }, [leaveRecords, activeCalendarMember]);

  const pendingLateRequestsList = lateRequests.filter((lr) => lr.status === 'pending');

  return (
    <div className="space-y-6">
      {/* EMPLOYEES DIRECTORY */}
      {section === 'employees' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employees or ID..."
                className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {canCreatePeople && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setLastCreatedToken(null);
                    setInviteOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Invite Token</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5 shadow-xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Employee</span>
                </button>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900">
            <strong>Role Hierarchy:</strong> Main Admin → Company Admin → HR Manager → Line Manager → Dotted Supervisor → Supervisor → Team Leader → Employee. Each role can edit or manage only subordinate accounts below their authority level.
          </div>

          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <tr>
                    <th className="py-3 px-4 font-medium">Employee</th>
                    <th className="py-3 px-4 font-medium">ID</th>
                    <th className="py-3 px-4 font-medium">Department</th>
                    <th className="py-3 px-4 font-medium">Role</th>
                    {canCreatePeople && <th className="py-3 px-4 font-medium">Salary / mo</th>}
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => {
                    const canManageThisEmp =
                      canManageRole(callerRole, emp.role) && emp.id !== currentMember?.id;

                    return (
                      <tr
                        key={emp.id}
                        onClick={() => setSelectedEmployee(emp)}
                        className="hover:bg-emerald-50/40 cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {emp.avatarUrl ? (
                              <img
                                src={emp.avatarUrl}
                                alt={emp.fullName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center text-[11px] font-bold text-emerald-700 shrink-0">
                                {emp.fullName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-semibold text-slate-900">{emp.fullName}</div>
                              <div className="text-slate-500">
                                {emp.jobTitle} · {emp.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-slate-600">
                          {emp.employeeCode || `EMP-${100 + emp.id}`}
                        </td>
                        <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                          {canManagePeople && canManageThisEmp ? (
                            <select
                              aria-label="Assign department"
                              value={emp.departmentId ?? ''}
                              onChange={(e) =>
                                handleUpdateEmployee(emp.id, {
                                  departmentId: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800"
                            >
                              <option value="">Unassigned</option>
                              {departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-700">
                              {emp.departmentName || 'Unassigned'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                          {canManagePeople && canManageThisEmp ? (
                            <select
                              aria-label="Change role"
                              value={emp.role}
                              onChange={(e) =>
                                handleUpdateEmployee(emp.id, { role: e.target.value })
                              }
                              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800"
                            >
                              {assignableRolesForCaller.map((r) => (
                                <option key={r} value={r}>
                                  {formatRoleLabel(r)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-800 font-medium">
                              {formatRoleLabel(emp.role)}
                            </span>
                          )}
                        </td>
                        {canCreatePeople && (
                          <td className="py-3 px-4 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                            {formatCurrency(emp.monthlySalary ?? 0, emp.salaryCurrency || organization?.currency || 'USD')}
                          </td>
                        )}
                        <td className="py-3 px-4">
                          <span
                            className={`font-medium capitalize ${
                              emp.employmentStatus === 'active'
                                ? 'text-emerald-700'
                                : 'text-amber-600'
                            }`}
                          >
                            {emp.employmentStatus}
                          </span>
                        </td>
                        <td
                          className="py-3 px-4 text-right space-x-2 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(isMainAdmin || canManageThisEmp) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                          )}
                          {canManagePeople && canManageThisEmp && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateEmployee(emp.id, {
                                    employmentStatus:
                                      emp.employmentStatus === 'active' ? 'inactive' : 'active',
                                  })
                                }
                                className="text-[11px] font-medium text-emerald-700 hover:underline"
                              >
                                {emp.employmentStatus === 'active' ? 'Deactivate' : 'Activate'}
                              </button>
                              {confirmRemoveId === emp.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveEmployee(emp.id)}
                                    className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold"
                                  >
                                    Remove
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveId(null)}
                                    className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[11px]"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveId(emp.id)}
                                  className="p-1 text-slate-400 hover:text-red-600"
                                  aria-label="Remove employee"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* MAIN ADMIN EXCLUSIVE CREDENTIAL VAULT */}
          {isMainAdmin && (
            <div className="rounded-xl bg-white border border-emerald-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-emerald-100 bg-emerald-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Main Admin Exclusive Credential Vault
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Visible only to Company Main Admin — inspect or reset login passwords for HR, Line Managers, Dotted Supervisors, Supervisors, Team Leaders, and Employees
                    </p>
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Staff Member</th>
                      <th className="py-2.5 px-4 font-medium">Role</th>
                      <th className="py-2.5 px-4 font-medium">Work Email</th>
                      <th className="py-2.5 px-4 font-medium">Current Password</th>
                      <th className="py-2.5 px-4 font-medium text-right">Reset Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {credentials.map((cred) => {
                      const revealed = Boolean(revealedIds[cred.memberId]);
                      return (
                        <tr key={cred.memberId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">
                            {cred.fullName}
                          </td>
                          <td className="py-2.5 px-4 text-emerald-700 font-medium">
                            {formatRoleLabel(cred.role)}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{cred.email}</td>
                          <td className="py-2.5 px-4">
                            {cred.password ? (
                              <div className="inline-flex items-center gap-2 font-mono-num">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-900 border border-slate-200">
                                  {revealed ? cred.password : '••••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedIds((prev) => ({
                                      ...prev,
                                      [cred.memberId]: !prev[cred.memberId],
                                    }))
                                  }
                                  className="text-slate-500 hover:text-emerald-700"
                                  aria-label={revealed ? 'Hide password' : 'Show password'}
                                >
                                  {revealed ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(cred.password || '');
                                    setCopiedCredId(cred.memberId);
                                    setTimeout(() => setCopiedCredId(null), 2000);
                                  }}
                                  className="text-slate-500 hover:text-emerald-700"
                                  aria-label="Copy password"
                                >
                                  {copiedCredId === cred.memberId ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-400">Google Sign-In (No password)</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(cred);
                                setResetPasswordVal('');
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-medium text-[11px]"
                            >
                              Set / Reset
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* DEPARTMENTS */}
      {section === 'departments' && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Organizational units, team assignments, and department managers
            </p>
            {canCreatePeople && (
              <button
                type="button"
                onClick={() => setDeptOpen(true)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Department</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((dept) => {
              const count = employees.filter((e) => e.departmentId === dept.id).length;
              return (
                <div
                  key={dept.id}
                  className="p-5 rounded-xl bg-white border border-slate-200 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {dept.name}
                    </h3>
                    <span className="font-mono-num text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                      {count} members
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {dept.description || 'Core organizational department.'}
                  </p>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ATTENDANCE SYSTEM (CALENDAR + LATE REQUESTS + WEEKENDS + ID & HQ) */}
      {section === 'attendance' && (
        <div className="space-y-5">
          {/* Time Clock & Identity Header */}
          <div className="p-5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {currentMember?.fullName ?? 'Employee'}
              </h2>
              <p className="text-xs font-medium text-emerald-700 font-mono-num mt-0.5">
                ID: {currentMember?.employeeCode || (currentMember ? `EMP-${100 + currentMember.id}` : '—')} ·{' '}
                {myActiveSession?.location || attLocation || 'Headquarters'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {myActiveSession
                  ? `Active shift started at ${new Date(myActiveSession.checkInAt).toLocaleTimeString()} · ${myActiveSession.location}`
                  : `Office start: ${organization?.attendanceStartTime || '09:00'} (+${organization?.graceMinutes ?? 15}m grace)`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!myActiveSession ? (
                <>
                  <input
                    type="text"
                    value={attLocation}
                    onChange={(e) => setAttLocation(e.target.value)}
                    placeholder="Headquarters / Location"
                    className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleCheckIn}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Check In Now</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span>Break (min):</span>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={attBreakMin}
                      onChange={(e) => setAttBreakMin(e.target.value)}
                      className="w-20 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCheckOut}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Check Out</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => downloadCsv('attendance-report.csv', attendanceRecords)}
                className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Weekend Maintenance Bar (Team Leader, Supervisor, Dotted Supervisor, Line Manager, HR, Main Admin) */}
          {canReviewAttendance && (
            <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-xs text-xs">
              <div>
                <div className="font-semibold text-slate-900">Weekend Days Maintenance</div>
                <p className="text-[11px] text-slate-500">
                  Maintained by Team Leader, Supervisor, Dotted Supervisor, Line Manager, HR &amp; Main Admin — reflected directly on everyone&apos;s calendar
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {WEEKDAY_NAMES.map((day) => {
                  const selected = weekendDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setWeekendDays((prev) =>
                          prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-400'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={savingWeekends}
                  onClick={handleSaveWeekends}
                  className="ml-2 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50"
                >
                  {savingWeekends ? 'Saving...' : weekendsSavedMsg ? 'Saved!' : 'Save Weekends'}
                </button>
              </div>
            </div>
          )}

          {/* Pending Late Requests Queue (Reviewers see all; Employees see their own) */}
          {(canReviewAttendance ? pendingLateRequestsList.length > 0 : lateRequests.length > 0) && (
            <div className="rounded-xl bg-white border border-amber-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-amber-100 bg-amber-50/70 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    {canReviewAttendance
                      ? `Pending Late Attendance Requests (${pendingLateRequestsList.length})`
                      : 'My Late Attendance Requests'}
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    When approved by Team Leader, Supervisor, Dotted Supervisor, Line Manager, HR, or Main Admin, status automatically changes from <strong>Late</strong> to <strong>Present</strong>.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Employee</th>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Reason</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(canReviewAttendance ? pendingLateRequestsList : lateRequests).map((lr) => (
                      <tr key={lr.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900">{lr.employeeName}</div>
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            {lr.employeeCode || `EMP-${100 + lr.memberId}`} · {lr.location || 'Headquarters'}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono-num text-slate-700">{lr.date}</td>
                        <td className="py-2.5 px-4 text-slate-700 max-w-xs">{lr.reason}</td>
                        <td className="py-2.5 px-4 capitalize font-semibold">
                          <span
                            className={
                              lr.status === 'approved'
                                ? 'text-emerald-700'
                                : lr.status === 'rejected'
                                  ? 'text-red-600'
                                  : 'text-amber-600'
                            }
                          >
                            {lr.status === 'approved' ? 'Approved (Present)' : lr.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                          {canReviewAttendance && lr.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleReviewLateRequest(lr.id, 'approved')}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                              >
                                Approve (Mark Present)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewLateRequest(lr.id, 'rejected')}
                                className="px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">{lr.reviewNotes || '—'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* View Mode Toggle & Calendar Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex p-1 rounded-lg bg-white border border-slate-200 text-xs shadow-xs">
              <button
                type="button"
                onClick={() => setAttViewMode('calendar')}
                className={`px-3 py-1.5 rounded font-semibold flex items-center gap-1.5 ${
                  attViewMode === 'calendar' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Calendar View</span>
              </button>
              <button
                type="button"
                onClick={() => setAttViewMode('table')}
                className={`px-3 py-1.5 rounded font-semibold flex items-center gap-1.5 ${
                  attViewMode === 'table' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Attendance Logs</span>
              </button>
            </div>

            {attViewMode === 'calendar' && (
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                {canReviewAttendance && (
                  <select
                    aria-label="Select employee calendar"
                    value={activeCalendarMember?.id ?? ''}
                    onChange={(e) => setCalMemberId(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-900 font-medium"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.employeeCode || `EMP-${100 + e.id}`})
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (calMonth === 0) {
                        setCalMonth(11);
                        setCalYear((y) => y - 1);
                      } else {
                        setCalMonth((m) => m - 1);
                      }
                    }}
                    aria-label="Previous month"
                    className="p-1 text-slate-600 hover:text-emerald-700"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-semibold text-slate-900 min-w-[120px] text-center">
                    {monthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (calMonth === 11) {
                        setCalMonth(0);
                        setCalYear((y) => y + 1);
                      } else {
                        setCalMonth((m) => m + 1);
                      }
                    }}
                    aria-label="Next month"
                    className="p-1 text-slate-600 hover:text-emerald-700"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* MONTHLY ATTENDANCE CALENDAR VIEW */}
          {attViewMode === 'calendar' && activeCalendarMember && (
            <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="font-display text-sm font-bold text-slate-900">
                    {activeCalendarMember.fullName}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-500">
                    {activeCalendarMember.employeeCode || `EMP-${100 + activeCalendarMember.id}`} ·{' '}
                    {latestAttendanceForCalMember?.location || 'Headquarters'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Present
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Late
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> Weekend
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sky-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Leave
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-red-600">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-400" /> Absent
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-slate-500">
                {WEEKDAY_NAMES.map((day) => (
                  <div
                    key={day}
                    className={`py-1.5 rounded ${
                      weekendDays.includes(day) ? 'bg-slate-100 text-slate-700' : ''
                    }`}
                  >
                    {day}
                    {weekendDays.includes(day) ? ' (Off)' : ''}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="min-h-[82px] rounded-lg bg-slate-50/40" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const iso = formatIsoDate(calYear, calMonth, dayNum);
                  const weekdayName = WEEKDAY_NAMES[new Date(calYear, calMonth, dayNum).getDay()];
                  const isWeekend = weekendDays.includes(weekdayName);
                  const rec = memberAttendanceByDate.get(iso);
                  const isLeave = approvedLeaveDates.has(iso);
                  const isFuture = iso > todayIso;
                  const pendingReq = rec ? pendingLateByAttId.get(rec.id) : undefined;
                  const canRequestLateHere =
                    rec &&
                    rec.status === 'late' &&
                    rec.memberId === currentMember?.id &&
                    !pendingReq;

                  let cellClass = 'bg-slate-50 border-slate-200 text-slate-600';
                  let label = isFuture ? '' : 'Absent';
                  if (rec) {
                    if (rec.status === 'late') {
                      cellClass = 'bg-amber-50 border-amber-300 text-amber-900';
                      label = pendingReq ? 'Late (Req Pending)' : 'Late';
                    } else {
                      cellClass = 'bg-emerald-50 border-emerald-300 text-emerald-900';
                      label = 'Present';
                    }
                  } else if (isLeave) {
                    cellClass = 'bg-sky-50 border-sky-300 text-sky-900';
                    label = 'Leave';
                  } else if (isWeekend) {
                    cellClass = 'bg-slate-100 border-slate-200 text-slate-600';
                    label = 'Weekend';
                  } else if (!isFuture) {
                    cellClass = 'bg-red-50/70 border-red-200 text-red-700';
                  }

                  return (
                    <div
                      key={iso}
                      className={`min-h-[82px] rounded-lg border p-2 flex flex-col justify-between text-left transition-colors ${cellClass} ${
                        iso === todayIso ? 'ring-2 ring-emerald-500 ring-offset-1' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-bold">{dayNum}</span>
                        {iso === todayIso && (
                          <span className="text-[9px] font-bold uppercase text-emerald-700">
                            Today
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {label && <div className="text-[11px] font-semibold leading-tight">{label}</div>}
                        {rec && (
                          <div className="font-mono-num text-[10px] opacity-80">
                            {new Date(rec.checkInAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        )}
                        {canRequestLateHere && (
                          <button
                            type="button"
                            onClick={() => {
                              setLateTarget(rec);
                              setLateReason('');
                            }}
                            className="w-full mt-1 py-0.5 px-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[9px] font-semibold"
                          >
                            Request Present
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ATTENDANCE TABLE LOG VIEW */}
          {attViewMode === 'table' && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <tr>
                      <th className="py-3 px-4 font-medium">Employee / ID &amp; HQ</th>
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-4 font-medium">Check In</th>
                      <th className="py-3 px-4 font-medium">Check Out</th>
                      <th className="py-3 px-4 font-medium">Work Hours</th>
                      <th className="py-3 px-4 font-medium">Overtime</th>
                      <th className="py-3 px-4 font-medium text-right">Status &amp; Request</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendanceRecords.map((rec) => {
                      const pendingReq = pendingLateByAttId.get(rec.id);
                      const canRequestLate =
                        rec.status === 'late' &&
                        rec.memberId === currentMember?.id &&
                        !pendingReq;

                      return (
                        <tr key={rec.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{rec.employeeName}</div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              {rec.employeeCode || `EMP-${100 + rec.memberId}`} ·{' '}
                              {rec.location || 'Headquarters'}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-600">{rec.date}</td>
                          <td className="py-3 px-4 font-mono-num text-slate-800">
                            {new Date(rec.checkInAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-600">
                            {rec.checkOutAt
                              ? new Date(rec.checkOutAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Active'}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-800">
                            {rec.workMinutes > 0
                              ? `${Math.floor(rec.workMinutes / 60)}h ${rec.workMinutes % 60}m`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-emerald-700">
                            {rec.overtimeMinutes > 0 ? `${rec.overtimeMinutes}m` : '0m'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                            <span
                              className={
                                rec.status === 'late'
                                  ? 'text-amber-600 font-semibold capitalize'
                                  : 'text-emerald-700 font-semibold capitalize'
                              }
                            >
                              {pendingReq ? 'Late (Pending)' : rec.status.replace('_', ' ')}
                            </span>
                            {canRequestLate && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLateTarget(rec);
                                  setLateReason('');
                                }}
                                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Send className="w-3 h-3" /> Request Present
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* LEAVE MANAGEMENT */}
      {section === 'leaves' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                <div className="text-[11px] text-slate-500">Annual Balance</div>
                <div className="font-mono-num text-lg font-bold text-slate-900 mt-0.5">
                  {currentMember?.annualLeaveBalance ?? 18} days
                </div>
              </div>
              <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                <div className="text-[11px] text-slate-500">Sick Balance</div>
                <div className="font-mono-num text-lg font-bold text-emerald-700 mt-0.5">
                  {currentMember?.sickLeaveBalance ?? 10} days
                </div>
              </div>
              <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 shadow-xs">
                <div className="text-[11px] text-slate-500">Casual Balance</div>
                <div className="font-mono-num text-lg font-bold text-teal-700 mt-0.5">
                  {currentMember?.casualLeaveBalance ?? 7} days
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLeaveOpen(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Apply for Leave</span>
            </button>
          </div>

          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <tr>
                    <th className="py-3 px-4 font-medium">Employee</th>
                    <th className="py-3 px-4 font-medium">Leave Type</th>
                    <th className="py-3 px-4 font-medium">Dates</th>
                    <th className="py-3 px-4 font-medium">Reason</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaveRecords.map((lr) => (
                    <tr key={lr.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">{lr.employeeName}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {lr.leaveType} · <span className="font-mono-num">{lr.daysCount}d</span>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-600">
                        {lr.startDate} to {lr.endDate}
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{lr.reason}</td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            lr.status === 'approved'
                              ? 'text-emerald-700 font-semibold capitalize'
                              : lr.status === 'rejected'
                                ? 'text-red-600 font-semibold capitalize'
                                : 'text-amber-600 font-semibold capitalize'
                          }
                        >
                          {lr.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {canReviewAttendance && lr.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReviewLeave(lr.id, 'approved')}
                              className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium text-[11px]"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewLeave(lr.id, 'rejected')}
                              className="px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-700 font-medium text-[11px]"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-slate-400">{lr.reviewNotes || '—'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LATE REQUEST MODAL */}
      {lateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleSubmitLateRequest}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Submit Late Attendance Request
                </h3>
                <p className="text-[11px] text-slate-500">
                  Sent to your Team Leader, Supervisor, Dotted Supervisor, Line Manager, and HR for approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLateTarget(null)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-mono-num">
              Date: <strong>{lateTarget.date}</strong> · Check-in:{' '}
              {new Date(lateTarget.checkInAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">
                Reason for Late Check-In *
              </label>
              <textarea
                rows={3}
                required
                value={lateReason}
                onChange={(e) => setLateReason(e.target.value)}
                placeholder="Explain why you arrived late (e.g., traffic delay, medical appointment)..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLateTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingLate}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
              >
                {submittingLate ? 'Submitting...' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT EMPLOYEE FULL DETAILS MODAL */}
      {editingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleSaveEmployeeEdit}
            className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Edit Employee Details
                </h3>
                <p className="text-[11px] text-slate-500">
                  Update profile, hierarchy role, ID code, department, and leave balances
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmp(null)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={edFullName}
                  onChange={(e) => setEdFullName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={edEmail}
                  onChange={(e) => setEdEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Phone</label>
                <input
                  type="text"
                  value={edPhone}
                  onChange={(e) => setEdPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Employee ID Code</label>
                <input
                  type="text"
                  value={edCode}
                  onChange={(e) => setEdCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Job Title</label>
                <input
                  type="text"
                  value={edJobTitle}
                  onChange={(e) => setEdJobTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Department</label>
                <select
                  value={edDeptId}
                  onChange={(e) => setEdDeptId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="">Unassigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              {editingEmp.role !== 'owner' && canManageRole(callerRole, editingEmp.role) && (
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Role</label>
                  <select
                    value={edRole}
                    onChange={(e) => setEdRole(e.target.value as OrgRole)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    {assignableRolesForCaller.map((r) => (
                      <option key={r} value={r}>
                        {formatRoleLabel(r)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-slate-700 font-medium mb-1">Employment Status</label>
                <select
                  value={edStatus}
                  onChange={(e) => setEdStatus(e.target.value as 'active' | 'inactive')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Joining Date</label>
                <input
                  type="date"
                  value={edJoiningDate}
                  onChange={(e) => setEdJoiningDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Work Location / HQ</label>
                <input
                  type="text"
                  value={edWorkLocation}
                  onChange={(e) => setEdWorkLocation(e.target.value)}
                  placeholder="Headquarters"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              {canCreatePeople && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-slate-700 font-medium mb-1">Monthly Salary</label>
                    <input
                      type="number"
                      min={0}
                      value={edSalary}
                      onChange={(e) => setEdSalary(e.target.value)}
                      placeholder="3500"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Currency</label>
                    <select
                      value={edSalaryCurrency}
                      onChange={(e) => setEdSalaryCurrency(e.target.value)}
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    >
                      <option value="USD">USD</option>
                      <option value="BDT">BDT</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="INR">INR</option>
                    </select>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Annual</label>
                  <input
                    type="number"
                    min={0}
                    value={edAnnual}
                    onChange={(e) => setEdAnnual(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Sick</label>
                  <input
                    type="number"
                    min={0}
                    value={edSick}
                    onChange={(e) => setEdSick(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Casual</label>
                  <input
                    type="number"
                    min={0}
                    value={edCasual}
                    onChange={(e) => setEdCasual(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingEmp(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEmpEdit}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
              >
                {savingEmpEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE EMPLOYEE DIRECTLY MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreateEmployee}
            className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Create Employee Account
                </h3>
                <p className="text-[11px] text-slate-500">
                  Provision complete profile, hierarchy role, and initial sign-in password
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={empFullName}
                  onChange={(e) => setEmpFullName(e.target.value)}
                  placeholder="Nadia Rahman"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Work Email *</label>
                <input
                  type="email"
                  required
                  value={empEmail}
                  onChange={(e) => setEmpEmail(e.target.value)}
                  placeholder="nadia@company.com"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Phone Number</label>
                <input
                  type="text"
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  placeholder="+880 1700-000000"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Initial Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={empPassword}
                  onChange={(e) => setEmpPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Dashboard Role</label>
                <select
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value as OrgRole)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  {assignableRolesForCaller.map((r) => (
                    <option key={r} value={r}>
                      {formatRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Department</label>
                <select
                  value={empDeptId}
                  onChange={(e) => setEmpDeptId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="">Unassigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Job Title</label>
                <input
                  type="text"
                  value={empJobTitle}
                  onChange={(e) => setEmpJobTitle(e.target.value)}
                  placeholder="Line Manager"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Employee ID Code</label>
                <input
                  type="text"
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  placeholder="EMP-204"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Joining Date</label>
                <input
                  type="date"
                  value={empJoiningDate}
                  onChange={(e) => setEmpJoiningDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Work Location / HQ</label>
                <input
                  type="text"
                  value={empWorkLocation}
                  onChange={(e) => setEmpWorkLocation(e.target.value)}
                  placeholder="Headquarters"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-slate-700 font-medium mb-1">Monthly Salary</label>
                  <input
                    type="number"
                    min={0}
                    value={empSalary}
                    onChange={(e) => setEmpSalary(e.target.value)}
                    placeholder="3500"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Currency</label>
                  <select
                    value={empSalaryCurrency}
                    onChange={(e) => setEmpSalaryCurrency(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    <option value="USD">USD</option>
                    <option value="BDT">BDT</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="INR">INR</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Annual</label>
                  <input
                    type="number"
                    min={0}
                    value={empAnnualLeave}
                    onChange={(e) => setEmpAnnualLeave(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Sick</label>
                  <input
                    type="number"
                    min={0}
                    value={empSickLeave}
                    onChange={(e) => setEmpSickLeave(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Casual</label>
                  <input
                    type="number"
                    min={0}
                    value={empCasualLeave}
                    onChange={(e) => setEmpCasualLeave(e.target.value)}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingEmp}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
              >
                {creatingEmp ? 'Creating...' : 'Create Employee'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MAIN ADMIN RESET EMPLOYEE PASSWORD MODAL */}
      {resetTarget && isMainAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleAdminResetPassword}
            className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Set Password for {resetTarget.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-500">
              Account: <span className="font-medium text-slate-800">{resetTarget.email}</span>
            </p>
            <div>
              <label className="block text-slate-700 font-medium mb-1">New Password</label>
              <input
                type="text"
                required
                minLength={6}
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                placeholder="Enter at least 6 characters"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Save Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EMPLOYEE PROFILE DRAWER */}
      {selectedEmployee && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-md bg-white border-l border-slate-200 p-6 space-y-5 overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                {selectedEmployee.avatarUrl && (
                  <img
                    src={selectedEmployee.avatarUrl}
                    alt={selectedEmployee.fullName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-slate-200"
                  />
                )}
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {selectedEmployee.fullName}
                  </h3>
                  <p className="text-xs text-emerald-700 font-medium">
                    {selectedEmployee.jobTitle} · {formatRoleLabel(selectedEmployee.role)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmployee(null)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-500">Employee ID:</span>{' '}
                <span className="font-mono-num text-slate-900 font-medium">
                  {selectedEmployee.employeeCode || `EMP-${100 + selectedEmployee.id}`}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Email:</span>{' '}
                <span className="text-slate-800">{selectedEmployee.email}</span>
              </div>
              <div>
                <span className="text-slate-500">Phone:</span>{' '}
                <span className="text-slate-800">{selectedEmployee.phone || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500">Department:</span>{' '}
                <span className="text-slate-800">
                  {selectedEmployee.departmentName || 'Unassigned'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Location / HQ:</span>{' '}
                <span className="text-slate-800">{selectedEmployee.workLocation || 'Headquarters'}</span>
              </div>
              {(canCreatePeople || selectedEmployee.id === currentMember?.id) &&
                typeof selectedEmployee.monthlySalary === 'number' && (
                  <div>
                    <span className="text-slate-500">Monthly Salary:</span>{' '}
                    <span className="font-mono-num font-bold text-emerald-700">
                      {formatCurrency(
                        selectedEmployee.monthlySalary,
                        selectedEmployee.salaryCurrency || organization?.currency || 'USD',
                      )}
                    </span>
                  </div>
                )}
              <div>
                <span className="text-slate-500">Joining Date:</span>{' '}
                <span className="font-mono-num text-slate-800">
                  {selectedEmployee.joiningDate || '—'}
                </span>
              </div>
              <div className="pt-3 border-t border-slate-200">
                <div className="text-slate-500 mb-2 font-medium">Leave Balances</div>
                <div className="grid grid-cols-3 gap-2 font-mono-num">
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-900">
                    Annual: {selectedEmployee.annualLeaveBalance}d
                  </div>
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-900">
                    Sick: {selectedEmployee.sickLeaveBalance}d
                  </div>
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-900">
                    Casual: {selectedEmployee.casualLeaveBalance}d
                  </div>
                </div>
              </div>
              {(isMainAdmin || canManageRole(callerRole, selectedEmployee.role)) && (
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedEmployee;
                      setSelectedEmployee(null);
                      openEditModal(target);
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    Edit Employee Details
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* INVITE EMPLOYEE TOKEN MODAL */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleSendInvite}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Generate Team Invite Token
              </h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {lastCreatedToken && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1.5">
                <div className="font-semibold text-emerald-800">
                  Invitation Token Generated (7-day expiry)
                </div>
                <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-emerald-200 font-mono-num text-[11px] text-slate-900">
                  <span className="truncate">{lastCreatedToken}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastCreatedToken);
                      setCopiedToken(lastCreatedToken);
                    }}
                    className="text-emerald-700 shrink-0"
                  >
                    {copiedToken === lastCreatedToken ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-medium mb-1">Work Email</label>
              <input
                type="email"
                required
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Job Title</label>
                <input
                  type="text"
                  value={invJobTitle}
                  onChange={(e) => setInvJobTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Role</label>
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as OrgRole)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  {assignableRolesForCaller.map((r) => (
                    <option key={r} value={r}>
                      {formatRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Department</label>
                <select
                  value={invDeptId}
                  onChange={(e) => setInvDeptId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="">None</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Send Invitation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE DEPARTMENT MODAL */}
      {deptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreateDept}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                New Department
              </h3>
              <button
                type="button"
                onClick={() => setDeptOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Department Name</label>
              <input
                type="text"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={deptDesc}
                onChange={(e) => setDeptDesc(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeptOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* APPLY LEAVE MODAL */}
      {leaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleApplyLeave}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Apply for Leave
              </h3>
              <button
                type="button"
                onClick={() => setLeaveOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Leave Type</label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">End Date</label>
                <input
                  type="date"
                  required
                  value={leaveEnd}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Reason</label>
              <textarea
                rows={3}
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLeaveOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
