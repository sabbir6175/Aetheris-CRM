import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  FileText,
  Mail,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatCurrency } from '../../lib/exportCsv.ts';
import { TASK_STATUSES, type MemberDTO } from '../../shared/types.ts';

interface TaskRecord {
  id: number;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  assigneeMemberId: number | null;
}

interface ProjectRecord {
  id: number;
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  deadline: string | null;
  budget: number;
  progress: number;
}

interface EventRecord {
  id: number;
  title: string;
  category: string;
  startTime: string;
  endTime: string | null;
  location: string | null;
  meetingLink: string | null;
  participants: string | null;
  description: string | null;
}

interface EmailRecord {
  id: number;
  recipientEmail: string;
  recipientName: string | null;
  subject: string;
  body: string;
  templateName: string | null;
  status: string;
  createdAt: string;
}

interface DocumentRecord {
  id: number;
  title: string;
  category: string;
  fileType: string;
  fileSizeKb: number;
  relatedEntity: string | null;
  notes: string | null;
  createdAt: string;
}

interface ProductivityModulesProps {
  section: 'tasks' | 'projects' | 'calendar' | 'emails' | 'documents';
  organizationId: number;
  currency: string;
  currentMember: MemberDTO | null;
  employees: MemberDTO[];
  tasks: TaskRecord[];
  projects: ProjectRecord[];
  events: EventRecord[];
  emails: EmailRecord[];
  documents: DocumentRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

const EMAIL_TEMPLATES: Record<string, { subject: string; body: string }> = {
  'Enterprise Proposal Follow-Up': {
    subject: 'Next steps on your Aetheris CRM deployment',
    body: 'Hi there,\n\nFollowing up on our technical walkthrough. Attached is our deployment timeline and commercial pricing schedule.\n\nBest regards,',
  },
  'Customer Welcome': {
    subject: 'Welcome aboard — Your workspace is live',
    body: 'Hello,\n\nYour team workspace is active and ready. Let us know when you would like to schedule your onboarding session.\n\nWarm regards,',
  },
  'Meeting Recap': {
    subject: 'Summary & action items from today’s sync',
    body: 'Hi team,\n\nThanks for joining today. Here are our agreed milestones and upcoming target dates.\n\nBest,',
  },
};

export function ProductivityModules({
  section,
  organizationId,
  currency,
  currentMember,
  employees,
  tasks,
  projects,
  events,
  emails,
  documents,
  onRefresh,
  onError,
}: ProductivityModulesProps) {
  const [taskView, setTaskView] = useState<'list' | 'kanban'>('list');
  const [taskScope, setTaskScope] = useState<'all' | 'mine'>(
    currentMember?.role === 'employee' ? 'mine' : 'all',
  );
  const [docCategory, setDocCategory] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [budget, setBudget] = useState('25000');
  const [eventTime, setEventTime] = useState(
    `${new Date().toISOString().slice(0, 10)}T14:00`,
  );
  const [location, setLocation] = useState('Virtual Room');
  const [meetingLink, setMeetingLink] = useState('https://meet.example/sync');
  const [participants, setParticipants] = useState('');
  const [category, setCategory] = useState('Deal Contracts');
  const [fileType, setFileType] = useState('PDF');

  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [templateName, setTemplateName] = useState('Custom');

  const employeeNameMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e.fullName])),
    [employees],
  );

  const visibleTasks = useMemo(
    () =>
      tasks.filter((t) =>
        taskScope === 'mine' || currentMember?.role === 'employee'
          ? t.assigneeMemberId === currentMember?.id
          : true,
      ),
    [tasks, taskScope, currentMember?.id, currentMember?.role],
  );

  const handleCreateModal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let url = '';
      let payload: Record<string, unknown> = {};

      if (section === 'tasks') {
        url = '/api/org/tasks';
        payload = {
          title,
          description: desc,
          priority,
          dueDate,
          assigneeMemberId: assigneeId ? Number(assigneeId) : currentMember?.id,
        };
      } else if (section === 'projects') {
        url = '/api/org/projects';
        payload = {
          name: title,
          description: desc,
          deadline: dueDate,
          budget: Number(budget) || 0,
        };
      } else if (section === 'calendar') {
        url = '/api/org/events';
        payload = {
          title,
          category: priority || 'Meeting',
          startTime: eventTime,
          location,
          meetingLink,
          participants,
          description: desc,
        };
      } else if (section === 'documents') {
        url = '/api/org/documents';
        payload = {
          title,
          category,
          fileType,
          fileSizeKb: 420,
          relatedEntity: participants || 'Workspace',
          notes: desc,
        };
      }

      const res = await authFetch(
        url,
        { method: 'POST', body: JSON.stringify(payload) },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save item.');
      setTitle('');
      setDesc('');
      setModalOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleTaskStatus = async (id: number, status: string) => {
    try {
      await authFetch(
        `/api/org/tasks/${id}`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
        organizationId,
      );
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleProjectProgress = async (id: number, progress: number) => {
    try {
      await authFetch(
        `/api/org/projects/${id}`,
        { method: 'PATCH', body: JSON.stringify({ progress }) },
        organizationId,
      );
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Progress update failed.');
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(
        '/api/org/emails',
        {
          method: 'POST',
          body: JSON.stringify({
            recipientEmail,
            recipientName,
            subject: emailSubject,
            body: emailBody,
            templateName,
          }),
        },
        organizationId,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Email send failed.');
      setRecipientEmail('');
      setRecipientName('');
      setEmailSubject('');
      setEmailBody('');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Send failed.');
    }
  };

  const handleDelete = async (endpoint: string, id: number) => {
    try {
      await authFetch(`${endpoint}/${id}`, { method: 'DELETE' }, organizationId);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* TASKS */}
      {section === 'tasks' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {currentMember?.role !== 'employee' && (
                <div className="flex p-1 rounded-lg bg-white border border-slate-200 text-xs">
                  <button
                    type="button"
                    onClick={() => setTaskScope('all')}
                    className={`px-3 py-1 rounded ${
                      taskScope === 'all' ? 'bg-emerald-600 text-white font-medium' : 'text-slate-600'
                    }`}
                  >
                    Team Tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskScope('mine')}
                    className={`px-3 py-1 rounded ${
                      taskScope === 'mine' ? 'bg-emerald-600 text-white font-medium' : 'text-slate-600'
                    }`}
                  >
                    My Tasks
                  </button>
                </div>
              )}
              <div className="flex p-1 rounded-lg bg-white border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setTaskView('list')}
                  className={`px-3 py-1 rounded ${
                    taskView === 'list' ? 'bg-emerald-50 text-emerald-700 font-semibold' : 'text-slate-600'
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setTaskView('kanban')}
                  className={`px-3 py-1 rounded ${
                    taskView === 'kanban' ? 'bg-emerald-50 text-emerald-700 font-semibold' : 'text-slate-600'
                  }`}
                >
                  Kanban
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Task</span>
            </button>
          </div>

          {taskView === 'list' ? (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <tr>
                    <th className="py-3 px-4 font-medium">Task</th>
                    <th className="py-3 px-4 font-medium">Assignee</th>
                    <th className="py-3 px-4 font-medium">Priority</th>
                    <th className="py-3 px-4 font-medium">Due Date</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleTasks.map((task) => (
                    <tr key={task.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{task.title}</div>
                        <div className="text-slate-500 truncate max-w-md">
                          {task.description || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {task.assigneeMemberId
                          ? employeeNameMap.get(task.assigneeMemberId) ?? 'Assigned'
                          : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            task.priority === 'High'
                              ? 'text-amber-600 font-semibold'
                              : 'text-slate-600'
                          }
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-600">
                        {task.dueDate || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={task.status}
                          onChange={(e) => handleTaskStatus(task.id, e.target.value)}
                          className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800"
                        >
                          {TASK_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete('/api/org/tasks', task.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          aria-label="Delete task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-4">
              {TASK_STATUSES.map((st) => {
                const colTasks = visibleTasks.filter((t) => t.status === st);
                return (
                  <div
                    key={st}
                    className="w-64 shrink-0 rounded-xl bg-white border border-slate-200 p-3 space-y-2.5 shadow-xs"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 pb-2 border-b border-slate-200">
                      <span>{st}</span>
                      <span className="font-mono-num text-slate-500">{colTasks.length}</span>
                    </div>
                    {colTasks.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs"
                      >
                        <div className="font-medium text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {t.priority} · {t.dueDate || 'No date'}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* PROJECTS */}
      {section === 'projects' && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Track project budgets, milestones, deadlines, and completion progress
            </p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((proj) => (
              <div
                key={proj.id}
                className="p-5 rounded-xl bg-white border border-slate-200 space-y-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {proj.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {proj.description || 'Active workspace initiative'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete('/api/org/projects', proj.id)}
                    className="text-slate-400 hover:text-red-600"
                    aria-label="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Status: <strong className="text-emerald-700">{proj.status}</strong>
                  </span>
                  <span className="font-mono-num">
                    Budget {formatCurrency(proj.budget, currency)} · Due {proj.deadline || 'TBD'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Completion</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {proj.progress}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={proj.progress}
                    onChange={(e) => handleProjectProgress(proj.id, Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* CALENDAR & MEETINGS */}
      {section === 'calendar' && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Scheduled meetings, customer demos, and internal team syncs
            </p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Schedule Meeting</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="p-5 rounded-xl bg-white border border-slate-200 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>{ev.category}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete('/api/org/events', ev.id)}
                    className="text-slate-400 hover:text-red-600"
                    aria-label="Delete event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h3 className="font-display text-sm font-semibold text-slate-900">{ev.title}</h3>
                <div className="font-mono-num text-xs text-emerald-700 font-medium">
                  {ev.startTime.replace('T', ' · ')}
                </div>
                <div className="text-xs text-slate-500">
                  {ev.location || 'Virtual'} · {ev.participants || 'Team'}
                </div>
                {ev.description && (
                  <p className="text-xs text-slate-600 pt-1">{ev.description}</p>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* EMAILS & COMMUNICATIONS */}
      {section === 'emails' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSendEmail}
            className="lg:col-span-5 p-5 rounded-xl bg-white border border-slate-200 space-y-3.5 text-xs shadow-xs"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Mail className="w-4 h-4 text-emerald-600" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Compose Customer Communication
              </h3>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">Load Template</label>
              <select
                value={templateName}
                onChange={(e) => {
                  const tplName = e.target.value;
                  setTemplateName(tplName);
                  const tpl = EMAIL_TEMPLATES[tplName];
                  if (tpl) {
                    setEmailSubject(tpl.subject);
                    setEmailBody(tpl.body);
                  }
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="Custom">Blank Message</option>
                {Object.keys(EMAIL_TEMPLATES).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Recipient Name</label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">Recipient Email</label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">Subject</label>
              <input
                type="text"
                required
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">Message</label>
              <textarea
                rows={5}
                required
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Log &amp; Send Email</span>
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Communication Timeline
            </h3>
            <div className="divide-y divide-slate-100">
              {emails.map((em) => (
                <div key={em.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{em.subject}</span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      {new Date(em.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-emerald-700 font-medium">
                    To: {em.recipientName ? `${em.recipientName} <${em.recipientEmail}>` : em.recipientEmail}
                  </div>
                  <p className="text-slate-600 leading-relaxed">{em.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DOCUMENTS VAULT */}
      {section === 'documents' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200 text-xs">
              {['All', 'Deal Contracts', 'HR Policies', 'Sales Reports', 'General'].map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDocCategory(cat)}
                    className={`px-3 py-1 rounded transition-colors ${
                      docCategory === cat
                        ? 'bg-emerald-600 text-white font-medium'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Document</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {documents
              .filter((d) => docCategory === 'All' || d.category === docCategory)
              .map((doc) => (
                <div
                  key={doc.id}
                  className="p-5 rounded-xl bg-white border border-slate-200 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-700 text-xs font-medium">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>{doc.fileType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{doc.fileSizeKb} KB</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete('/api/org/documents', doc.id)}
                      className="text-slate-400 hover:text-red-600"
                      aria-label="Delete document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                    {doc.title}
                  </h3>
                  <div className="text-xs text-slate-500">
                    {doc.category} · {doc.relatedEntity || 'Workspace'}
                  </div>
                  {doc.notes && <p className="text-xs text-slate-600">{doc.notes}</p>}
                </div>
              ))}
          </div>
        </>
      )}

      {/* CREATE MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreateModal}
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {section === 'tasks'
                  ? 'New Task'
                  : section === 'projects'
                    ? 'New Project'
                    : section === 'calendar'
                      ? 'Schedule Meeting'
                      : 'Register Document'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            {section === 'tasks' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-700 font-medium mb-1">Assignee</label>
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    <option value="">Assign to me</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {section === 'projects' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Budget</label>
                  <input
                    type="number"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Deadline</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>
            )}

            {section === 'calendar' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-700 font-medium mb-1">Meeting Link</label>
                  <input
                    type="text"
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-700 font-medium mb-1">Participants</label>
                  <input
                    type="text"
                    value={participants}
                    onChange={(e) => setParticipants(e.target.value)}
                    placeholder="Clara Sterling, Elena Vance"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>
            )}

            {section === 'documents' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    <option>Deal Contracts</option>
                    <option>HR Policies</option>
                    <option>Sales Reports</option>
                    <option>General</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">File Format</label>
                  <select
                    value={fileType}
                    onChange={(e) => setFileType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    <option>PDF</option>
                    <option>XLSX</option>
                    <option>DOCX</option>
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-medium mb-1">Description / Notes</label>
              <textarea
                rows={2}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
