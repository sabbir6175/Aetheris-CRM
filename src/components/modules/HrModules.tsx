import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv } from '../../lib/exportCsv.ts';
import { LEAVE_TYPES, type MemberDTO, type OrgRole } from '../../shared/types.ts';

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
  currentMember: MemberDTO | null;
  globalSearch: string;
  employees: MemberDTO[];
  departments: DepartmentRecord[];
  attendanceRecords: AttendanceRecord[];
  leaveRecords: LeaveRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function HrModules({
  section,
  organizationId,
  currentMember,
  globalSearch,
  employees,
  departments,
  attendanceRecords,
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

  // Direct Create Employee Form (HR & Main Admin)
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
  const [creatingEmp, setCreatingEmp] = useState(false);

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

  // Attendance form
  const [attLocation, setAttLocation] = useState('Headquarters');
  const [attBreakMin, setAttBreakMin] = useState('30');

  // Leave form
  const [leaveType, setLeaveType] = useState<string>(LEAVE_TYPES[0]);
  const [leaveStart, setLeaveStart] = useState(new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  const query = (search || globalSearch).trim().toLowerCase();
  const isMainAdmin =
    currentMember?.role === 'owner' || currentMember?.role === 'admin';
  const canManagePeople = isMainAdmin || currentMember?.role === 'hr';
  const canReviewLeaves =
    canManagePeople ||
    currentMember?.role === 'supervisor' ||
    currentMember?.role === 'manager';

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
          (e.departmentName ?? '').toLowerCase().includes(query),
      ),
    [employees, query],
  );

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

  const handleUpdateEmployee = async (
    id: number,
    patch: Record<string, unknown>,
  ) => {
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

  const handleReviewLeave = async (
    id: number,
    status: 'approved' | 'rejected',
  ) => {
    try {
      const res = await authFetch(
        `/api/org/leaves/${id}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            reviewNotes:
              status === 'approved' ? 'Approved.' : 'Declined due to capacity.',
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
                placeholder="Search employees..."
                className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {canManagePeople && (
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

          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <tr>
                    <th className="py-3 px-4 font-medium">Employee</th>
                    <th className="py-3 px-4 font-medium">ID</th>
                    <th className="py-3 px-4 font-medium">Department</th>
                    <th className="py-3 px-4 font-medium">Role</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => {
                    const canRemoveThisEmp =
                      canManagePeople &&
                      emp.role !== 'owner' &&
                      emp.id !== currentMember?.id &&
                      !(currentMember?.role === 'hr' && emp.role === 'admin');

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
                          {canManagePeople ? (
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
                        <td className="py-3 px-4 capitalize" onClick={(e) => e.stopPropagation()}>
                          {canManagePeople && emp.role !== 'owner' && !(currentMember?.role === 'hr' && emp.role === 'admin') ? (
                            <select
                              aria-label="Change role"
                              value={emp.role}
                              onChange={(e) =>
                                handleUpdateEmployee(emp.id, { role: e.target.value })
                              }
                              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 capitalize"
                            >
                              {isMainAdmin && <option value="admin">Company Admin</option>}
                              <option value="hr">HR</option>
                              <option value="supervisor">Supervisor</option>
                              <option value="team_leader">Team Leader</option>
                              <option value="manager">Manager</option>
                              <option value="sales_rep">Sales Rep</option>
                              <option value="employee">Employee</option>
                            </select>
                          ) : (
                            <span className="text-slate-800 font-medium">
                              {emp.role === 'owner' ? 'Main Admin' : emp.role.replace('_', ' ')}
                            </span>
                          )}
                        </td>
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
                          {canRemoveThisEmp && (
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

          {/* MAIN ADMIN EXCLUSIVE CREDENTIAL VAULT (STRICTLY OWNER & ADMIN ONLY) */}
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
                      Visible only to Company Main Admin — inspect or reset login passwords for HR, Supervisors, Team Leaders, and Employees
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
                          <td className="py-2.5 px-4 capitalize text-emerald-700 font-medium">
                            {cred.role === 'owner' ? 'Main Admin' : cred.role.replace('_', ' ')}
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
            {canManagePeople && (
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

      {/* ATTENDANCE SYSTEM */}
      {section === 'attendance' && (
        <div className="space-y-5">
          <div className="p-5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Server-Timestamped Time Clock
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {myActiveSession
                  ? `Active shift started at ${new Date(
                      myActiveSession.checkInAt,
                    ).toLocaleTimeString()} · ${myActiveSession.location}`
                  : 'One active attendance session permitted per employee.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!myActiveSession ? (
                <>
                  <input
                    type="text"
                    value={attLocation}
                    onChange={(e) => setAttLocation(e.target.value)}
                    placeholder="Work location"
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

          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <tr>
                    <th className="py-3 px-4 font-medium">Employee</th>
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium">Check In</th>
                    <th className="py-3 px-4 font-medium">Check Out</th>
                    <th className="py-3 px-4 font-medium">Work Hours</th>
                    <th className="py-3 px-4 font-medium">Overtime</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendanceRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{rec.employeeName}</div>
                        <div className="text-slate-500">{rec.location || 'Office'}</div>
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
                      <td className="py-3 px-4">
                        <span
                          className={
                            rec.status === 'late'
                              ? 'text-amber-600 font-semibold'
                              : 'text-emerald-700 font-semibold'
                          }
                        >
                          {rec.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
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
                              ? 'text-emerald-700 font-semibold'
                              : lr.status === 'rejected'
                                ? 'text-red-600 font-semibold'
                                : 'text-amber-600 font-semibold'
                          }
                        >
                          {lr.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {canReviewLeaves && lr.status === 'pending' ? (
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

      {/* CREATE EMPLOYEE DIRECTLY MODAL (HR & MAIN ADMIN) */}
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
                  Provision complete profile, role assignment, and initial sign-in password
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
                  {isMainAdmin && <option value="admin">Company Admin</option>}
                  <option value="hr">HR Manager</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="team_leader">Team Leader</option>
                  <option value="manager">Operations Manager</option>
                  <option value="sales_rep">Sales Representative</option>
                  <option value="employee">Employee</option>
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
                  placeholder="HR Executive"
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
                  <p className="text-xs text-emerald-700 font-medium capitalize">
                    {selectedEmployee.jobTitle} · {selectedEmployee.role.replace('_', ' ')}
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
                  {isMainAdmin && <option value="admin">Company Admin</option>}
                  <option value="hr">HR Manager</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="team_leader">Team Leader</option>
                  <option value="manager">Manager</option>
                  <option value="sales_rep">Sales Representative</option>
                  <option value="employee">Employee</option>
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
