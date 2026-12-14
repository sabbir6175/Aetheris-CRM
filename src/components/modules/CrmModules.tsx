import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Download,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { downloadCsv, formatCurrency } from '../../lib/exportCsv.ts';
import {
  LEAD_SOURCES,
  LEAD_STATUSES,
  PIPELINE_STAGES,
  type PipelineStage,
} from '../../shared/types.ts';

interface ContactRecord {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  companyName: string | null;
  jobTitle: string | null;
  address: string | null;
  status: string;
  tags: string | null;
  notes: string | null;
  createdAt: string;
}

interface LeadRecord {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  companyName: string | null;
  source: string;
  status: string;
  priority: string;
  estimatedValue: number;
  score: number;
  followUpDate: string | null;
  notes: string | null;
}

interface DealRecord {
  id: number;
  title: string;
  contactName: string | null;
  companyName: string | null;
  value: number;
  stage: string;
  probability: number;
  closingDate: string | null;
  status: string;
  notes: string | null;
}

interface CrmCompanyRecord {
  id: number;
  name: string;
  industry: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
}

interface CrmModulesProps {
  section: 'contacts' | 'leads' | 'pipeline' | 'deals' | 'companies';
  organizationId: number;
  currency: string;
  globalSearch: string;
  contacts: ContactRecord[];
  leads: LeadRecord[];
  deals: DealRecord[];
  companies: CrmCompanyRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function CrmModules({
  section,
  organizationId,
  currency,
  globalSearch,
  contacts,
  leads,
  deals,
  companies,
  onRefresh,
  onError,
}: CrmModulesProps) {
  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedContact, setSelectedContact] = useState<ContactRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [dragDealId, setDragDealId] = useState<number | null>(null);

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formExtra1, setFormExtra1] = useState('');
  const [formExtra2, setFormExtra2] = useState('Website');
  const [formValue, setFormValue] = useState('25000');
  const [formStage, setFormStage] = useState<PipelineStage>('New');
  const [formNotes, setFormNotes] = useState('');

  const query = (localSearch || globalSearch).trim().toLowerCase();

  const resetForm = () => {
    setFormName('');
    setFormEmail('');
    setFormPhone('');
    setFormCompany('');
    setFormExtra1('');
    setFormExtra2('Website');
    setFormValue('25000');
    setFormStage('New');
    setFormNotes('');
  };

  const filteredContacts = useMemo(
    () =>
      contacts.filter(
        (c) =>
          (!query ||
            c.fullName.toLowerCase().includes(query) ||
            (c.email ?? '').toLowerCase().includes(query) ||
            (c.companyName ?? '').toLowerCase().includes(query)) &&
          (statusFilter === 'all' || c.status === statusFilter),
      ),
    [contacts, query, statusFilter],
  );

  const filteredLeads = useMemo(
    () =>
      leads.filter(
        (l) =>
          (!query ||
            l.fullName.toLowerCase().includes(query) ||
            (l.companyName ?? '').toLowerCase().includes(query) ||
            (l.email ?? '').toLowerCase().includes(query)) &&
          (statusFilter === 'all' || l.status === statusFilter),
      ),
    [leads, query, statusFilter],
  );

  const filteredDeals = useMemo(
    () =>
      deals.filter(
        (d) =>
          (!query ||
            d.title.toLowerCase().includes(query) ||
            (d.companyName ?? '').toLowerCase().includes(query)) &&
          (statusFilter === 'all' || d.stage === statusFilter),
      ),
    [deals, query, statusFilter],
  );

  const filteredCompanies = useMemo(
    () =>
      companies.filter(
        (c) =>
          !query ||
          c.name.toLowerCase().includes(query) ||
          (c.industry ?? '').toLowerCase().includes(query),
      ),
    [companies, query],
  );

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let url = '';
      let payload: Record<string, unknown> = {};

      if (section === 'contacts') {
        url = '/api/org/contacts';
        payload = {
          fullName: formName,
          email: formEmail,
          phone: formPhone,
          companyName: formCompany,
          jobTitle: formExtra1,
          tags: formExtra2,
          notes: formNotes,
        };
      } else if (section === 'leads') {
        url = '/api/org/leads';
        payload = {
          fullName: formName,
          email: formEmail,
          phone: formPhone,
          companyName: formCompany,
          source: formExtra2,
          priority: formExtra1 || 'High',
          estimatedValue: Number(formValue) || 0,
          notes: formNotes,
        };
      } else if (section === 'deals' || section === 'pipeline') {
        url = '/api/org/deals';
        payload = {
          title: formName,
          contactName: formExtra1,
          companyName: formCompany,
          value: Number(formValue) || 0,
          stage: formStage,
          notes: formNotes,
        };
      } else if (section === 'companies') {
        url = '/api/org/companies';
        payload = {
          name: formName,
          industry: formExtra1 || 'Technology',
          website: formExtra2,
          email: formEmail,
          phone: formPhone,
        };
      }

      const res = await authFetch(
        url,
        { method: 'POST', body: JSON.stringify(payload) },
        organizationId,
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save record.');
      }

      setModalOpen(false);
      resetForm();
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  const handleDelete = async (endpoint: string, id: number) => {
    setBusyId(id);
    try {
      const res = await authFetch(
        `${endpoint}/${id}`,
        { method: 'DELETE' },
        organizationId,
      );
      if (!res.ok) throw new Error('Delete failed.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConvertLead = async (leadId: number) => {
    setBusyId(leadId);
    try {
      const res = await authFetch(
        `/api/org/leads/${leadId}/convert`,
        { method: 'POST' },
        organizationId,
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Lead conversion failed.');
      }
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Lead conversion failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateDealStage = async (dealId: number, stage: PipelineStage) => {
    setBusyId(dealId);
    try {
      const res = await authFetch(
        `/api/org/deals/${dealId}`,
        { method: 'PATCH', body: JSON.stringify({ stage }) },
        organizationId,
      );
      if (!res.ok) throw new Error('Failed to move deal.');
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Stage update failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={`Search ${section}...`}
              className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {section === 'leads' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="all">All Statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {section === 'leads' && (
            <button
              type="button"
              onClick={() => downloadCsv('leads-export.csv', filteredLeads)}
              className="px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 text-xs font-medium text-slate-700 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {section === 'contacts'
                ? 'Add Contact'
                : section === 'leads'
                  ? 'Add Lead'
                  : section === 'companies'
                    ? 'Add Company'
                    : 'Add Deal'}
            </span>
          </button>
        </div>
      </div>

      {/* CONTACTS TABLE */}
      {section === 'contacts' && (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-3 px-4 font-medium">Contact</th>
                  <th className="py-3 px-4 font-medium">Company</th>
                  <th className="py-3 px-4 font-medium">Phone</th>
                  <th className="py-3 px-4 font-medium">Tags</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContacts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No contacts match your search.
                    </td>
                  </tr>
                ) : (
                  filteredContacts.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedContact(c)}
                      className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.fullName}</div>
                        <div className="text-slate-500">{c.email || 'No email'}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div className="font-medium">{c.companyName || 'Independent'}</div>
                        <div className="text-slate-500">{c.jobTitle || 'Contact'}</div>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-600">
                        {c.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{c.tags || 'Customer'}</td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleDelete('/api/org/contacts', c.id)}
                          aria-label="Delete contact"
                          className="p-1.5 rounded text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LEADS TABLE */}
      {section === 'leads' && (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-3 px-4 font-medium">Lead</th>
                  <th className="py-3 px-4 font-medium">Source &amp; Priority</th>
                  <th className="py-3 px-4 font-medium">Score</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Est. Value</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No leads found. Add a lead to begin scoring.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{lead.fullName}</div>
                        <div className="text-slate-500">
                          {lead.companyName || 'Direct'} · {lead.email || 'No email'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {lead.source} · {lead.priority}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-emerald-700 font-semibold">
                        {lead.score}/100
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            lead.status === 'Converted'
                              ? 'text-emerald-700 font-semibold'
                              : lead.status === 'Qualified'
                                ? 'text-teal-700 font-semibold'
                                : 'text-slate-600'
                          }
                        >
                          {lead.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-900 font-semibold">
                        {formatCurrency(lead.estimatedValue, currency)}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {lead.status !== 'Converted' && (
                          <button
                            type="button"
                            disabled={busyId === lead.id}
                            onClick={() => handleConvertLead(lead.id)}
                            className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>Convert</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === lead.id}
                          onClick={() => handleDelete('/api/org/leads', lead.id)}
                          aria-label="Delete lead"
                          className="p-1.5 rounded text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VISUAL KANBAN SALES PIPELINE */}
      {section === 'pipeline' && (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {PIPELINE_STAGES.map((stage) => {
            const stageDeals = filteredDeals.filter((d) => d.stage === stage);
            const stageTotal = stageDeals.reduce((sum, d) => sum + (d.value || 0), 0);

            return (
              <div
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragDealId) {
                    handleUpdateDealStage(dragDealId, stage);
                    setDragDealId(null);
                  }
                }}
                className="w-72 shrink-0 rounded-xl bg-white border border-slate-200 flex flex-col max-h-[72vh] shadow-xs"
              >
                <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 rounded-t-xl">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{stage}</div>
                    <div className="font-mono-num text-[11px] text-slate-500 mt-0.5">
                      {stageDeals.length} deals · {formatCurrency(stageTotal, currency)}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1 bg-slate-50/40">
                  {stageDeals.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-slate-400">
                      Drop deal here
                    </div>
                  ) : (
                    stageDeals.map((deal) => (
                      <div
                        key={deal.id}
                        draggable
                        onDragStart={() => setDragDealId(deal.id)}
                        className="p-3 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 cursor-grab active:cursor-grabbing space-y-2 shadow-2xs"
                      >
                        <div className="text-xs font-semibold text-slate-900 leading-snug">
                          {deal.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {deal.companyName || 'Direct Account'} · {deal.contactName || 'Owner'}
                        </div>
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                          <span className="font-mono-num text-xs font-bold text-emerald-700">
                            {formatCurrency(deal.value, currency)}
                          </span>
                          <select
                            aria-label="Move stage"
                            value={deal.stage}
                            onChange={(e) =>
                              handleUpdateDealStage(
                                deal.id,
                                e.target.value as PipelineStage,
                              )
                            }
                            className="bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-[11px] text-slate-700"
                          >
                            {PIPELINE_STAGES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DEALS TABLE */}
      {section === 'deals' && (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-3 px-4 font-medium">Deal Name</th>
                  <th className="py-3 px-4 font-medium">Account &amp; Contact</th>
                  <th className="py-3 px-4 font-medium">Stage</th>
                  <th className="py-3 px-4 font-medium">Probability</th>
                  <th className="py-3 px-4 font-medium text-right">Value</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDeals.map((deal) => (
                  <tr key={deal.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{deal.title}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {deal.companyName || 'Direct'} · {deal.contactName || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={deal.stage}
                        onChange={(e) =>
                          handleUpdateDealStage(deal.id, e.target.value as PipelineStage)
                        }
                        className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800"
                      >
                        {PIPELINE_STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">
                      {deal.probability}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-semibold">
                      {formatCurrency(deal.value, currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete('/api/org/deals', deal.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        aria-label="Delete deal"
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
      )}

      {/* CRM COMPANIES DIRECTORY */}
      {section === 'companies' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCompanies.map((comp) => (
            <div
              key={comp.id}
              className="p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">{comp.name}</h3>
                  <p className="text-xs text-emerald-700 font-medium mt-0.5">
                    {comp.industry || 'Technology'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete('/api/org/companies', comp.id)}
                  className="text-slate-400 hover:text-red-600"
                  aria-label="Delete company"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>{comp.email || 'No email'}</div>
                <div className="font-mono-num">{comp.phone || 'No phone'}</div>
                <div className="truncate text-slate-500">{comp.website || comp.address || '—'}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CONTACT PROFILE DRAWER */}
      {selectedContact && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-md bg-white border-l border-slate-200 p-6 space-y-5 overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {selectedContact.fullName}
                </h3>
                <p className="text-xs text-emerald-700 font-medium mt-0.5">
                  {selectedContact.jobTitle || 'Contact'} ·{' '}
                  {selectedContact.companyName || 'Account'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-500">Email:</span>{' '}
                <span className="text-slate-800">{selectedContact.email || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500">Phone:</span>{' '}
                <span className="font-mono-num text-slate-800">
                  {selectedContact.phone || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Tags:</span>{' '}
                <span className="text-slate-800">{selectedContact.tags || 'Customer'}</span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <div className="text-slate-500 font-medium mb-1">Notes</div>
                <p className="text-slate-700 leading-relaxed">
                  {selectedContact.notes || 'No interaction notes logged yet.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE RECORD MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {section === 'contacts'
                  ? 'New Contact'
                  : section === 'leads'
                    ? 'New Lead'
                    : section === 'companies'
                      ? 'New Client Company'
                      : 'New Sales Deal'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-700 font-medium mb-1">
                  {section === 'deals' || section === 'pipeline' ? 'Deal Title' : 'Name'}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              {section !== 'deals' && section !== 'pipeline' && (
                <>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Email</label>
                    <input
                      type="email"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">Phone</label>
                    <input
                      type="text"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </>
              )}

              {section !== 'companies' && (
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Company</label>
                  <input
                    type="text"
                    value={formCompany}
                    onChange={(e) => setFormCompany(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-medium mb-1">
                  {section === 'contacts'
                    ? 'Job Title'
                    : section === 'leads'
                      ? 'Priority'
                      : section === 'companies'
                        ? 'Industry'
                        : 'Contact Name'}
                </label>
                <input
                  type="text"
                  value={formExtra1}
                  onChange={(e) => setFormExtra1(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              {section === 'leads' && (
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Lead Source</label>
                  <select
                    value={formExtra2}
                    onChange={(e) => setFormExtra2(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    {LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(section === 'leads' || section === 'deals' || section === 'pipeline') && (
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Estimated Value</label>
                  <input
                    type="number"
                    min={0}
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono-num"
                  />
                </div>
              )}

              {(section === 'deals' || section === 'pipeline') && (
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Pipeline Stage</label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as PipelineStage)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  >
                    {PIPELINE_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {section !== 'companies' && (
                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-medium mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs text-slate-700 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white"
              >
                Save Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
