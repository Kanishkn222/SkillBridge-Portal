import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  LayoutDashboard,
  ListChecks,
  PlusCircle,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PortalLayout, type NavItem } from './PortalLayout';
import { SkillPicker } from './SkillPicker';
import {
  formatCompensationINR,
  formatStipendDisplay,
  parseINRAmount,
} from '../utils/currency';
import { filterApplicants } from '../utils/skillMatching';
import type {
  ApplicationStatus,
  JobStatus,
  RecruiterDashboardPayload,
  RecruiterPosting,
  SkillProficiency,
  WorkMode,
} from '../types';

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'manage-jobs', label: 'Manage Postings', icon: <ListChecks className="w-4 h-4" /> },
  { id: 'post-job', label: 'Post Opportunity', icon: <PlusCircle className="w-4 h-4" /> },
  { id: 'applicants', label: 'Applicants', icon: <Users className="w-4 h-4" /> },
  { id: 'company', label: 'Company Profile', icon: <Building2 className="w-4 h-4" /> },
];

function renderCandidateStatus(status: ApplicationStatus) {
  switch (status) {
    case 'Selected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Selected
        </span>
      );
    case 'Shortlisted':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md whitespace-nowrap">
          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
          Shortlisted
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-md whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          Rejected
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md whitespace-nowrap">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          Applied
        </span>
      );
  }
}

function renderJobStatusBadge(status: JobStatus) {
  switch (status) {
    case 'Open':
      return (
        <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 whitespace-nowrap">
          Open
        </span>
      );
    case 'Draft':
      return (
        <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 whitespace-nowrap">
          Draft
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 whitespace-nowrap">
          Closed
        </span>
      );
  }
}

export const RecruiterDashboard: React.FC = () => {
  const { apiFetch, catalog } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<RecruiterDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedPostingId, setSelectedPostingId] = useState<number | null>(null);

  // Company form
  const [compName, setCompName] = useState('');
  const [compIndustry, setCompIndustry] = useState('');
  const [compLocation, setCompLocation] = useState('');
  const [compWebsite, setCompWebsite] = useState('');
  const [compSize, setCompSize] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [savingCompany, setSavingCompany] = useState(false);

  // Post / Edit Opportunity form
  const [editingJobId, setEditingJobId] = useState<number | null>(null);
  const [jobTitle, setJobTitle] = useState('');
  const [jobType, setJobType] = useState<'Internship' | 'Full-Time'>('Internship');
  const [jobRoleId, setJobRoleId] = useState<string>('');
  const [jobDesc, setJobDesc] = useState('');
  const [jobStipendAmount, setJobStipendAmount] = useState('25000');
  const [jobDuration, setJobDuration] = useState('6 Months');
  const [jobLocation, setJobLocation] = useState('Bengaluru');
  const [jobWorkMode, setJobWorkMode] = useState<WorkMode>('Hybrid');
  const [jobDeadline, setJobDeadline] = useState('2027-01-31');
  const [selectedSkillIds, setSelectedSkillIds] = useState<number[]>([]);
  const [skillProficiencies, setSkillProficiencies] = useState<Record<string, SkillProficiency>>({});
  const [savingJobAction, setSavingJobAction] = useState<JobStatus | null>(null);

  // Manage postings state
  const [postingStatusFilter, setPostingStatusFilter] = useState<'All' | JobStatus>('All');
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<number | null>(null);

  // Applicants filters
  const [minMatchFilter, setMinMatchFilter] = useState<number>(0);
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [yearFilter, setYearFilter] = useState<string>('All');

  const loadDashboard = useCallback(async () => {
    try {
      const payload = await apiFetch<RecruiterDashboardPayload>('/api/recruiter/me');
      setData(payload);
      setCompName(payload.company.name);
      setCompIndustry(payload.company.industry);
      setCompLocation(payload.company.location);
      setCompWebsite(payload.company.website);
      setCompSize(payload.company.size);
      setCompDesc(payload.company.description);
      setSelectedPostingId((prev) => {
        if (prev !== null && payload.postings.some((p) => p.id === prev)) {
          return prev;
        }
        return payload.postings[0]?.id ?? null;
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load recruiter workspace.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const skillMap = useMemo(() => new Map(catalog.skills.map((s) => [s.id, s])), [catalog.skills]);

  const activePostingsCount = useMemo(
    () => data?.postings.filter((p) => p.status === 'Open').length ?? 0,
    [data]
  );

  const totalApplicants = useMemo(
    () => data?.postings.reduce((acc, p) => acc + p.applicants.length, 0) ?? 0,
    [data]
  );

  const shortlistedCount = useMemo(
    () =>
      data?.postings.reduce(
        (acc, p) => acc + p.applicants.filter((a) => a.status === 'Shortlisted').length,
        0
      ) ?? 0,
    [data]
  );

  const selectedCount = useMemo(
    () =>
      data?.postings.reduce(
        (acc, p) => acc + p.applicants.filter((a) => a.status === 'Selected').length,
        0
      ) ?? 0,
    [data]
  );

  const activePosting = useMemo(() => {
    if (!data || data.postings.length === 0) return null;
    return data.postings.find((p) => p.id === selectedPostingId) ?? data.postings[0];
  }, [data, selectedPostingId]);

  const filteredPostings = useMemo(() => {
    if (!data) return [];
    if (postingStatusFilter === 'All') return data.postings;
    return data.postings.filter((p) => p.status === postingStatusFilter);
  }, [data, postingStatusFilter]);

  const applicantBranches = useMemo(() => {
    const base = new Set(['Computer Science', 'Data Science', 'Electronics & Comm', 'Mechanical']);
    if (activePosting) {
      for (const a of activePosting.applicants) {
        if (a.branch) base.add(a.branch);
      }
    }
    return Array.from(base).sort();
  }, [activePosting]);

  const filteredApplicants = useMemo(() => {
    if (!activePosting) return [];
    return filterApplicants(activePosting.applicants, {
      minMatch: minMatchFilter,
      branch: branchFilter,
      year: yearFilter,
    });
  }, [activePosting, minMatchFilter, branchFilter, yearFilter]);

  const resetJobForm = () => {
    setEditingJobId(null);
    setJobTitle('');
    setJobType('Internship');
    setJobRoleId('');
    setJobDesc('');
    setJobStipendAmount('25000');
    setJobDuration('6 Months');
    setJobLocation('Bengaluru');
    setJobWorkMode('Hybrid');
    setJobDeadline('2027-01-31');
    setSelectedSkillIds([]);
    setSkillProficiencies({});
  };

  const startEditPosting = (job: RecruiterPosting) => {
    setEditingJobId(job.id);
    setJobTitle(job.title);
    setJobType(job.type);
    setJobRoleId(job.roleId ? String(job.roleId) : '');
    setJobDesc(job.description);
    const amount = job.stipendAmount ?? parseINRAmount(job.stipend) ?? (job.type === 'Internship' ? 25000 : 800000);
    setJobStipendAmount(String(amount));
    setJobDuration(job.type === 'Internship' ? job.duration : '6 Months');
    setJobLocation(job.location);
    setJobWorkMode(job.workMode ?? 'Hybrid');
    setJobDeadline(job.deadline);
    setSelectedSkillIds(job.requiredSkillIds ?? []);
    const nextProfs: Record<string, SkillProficiency> = {};
    for (const sid of job.requiredSkillIds ?? []) {
      nextProfs[String(sid)] = job.requiredSkillProficiencies?.[String(sid)] ?? 'Intermediate';
    }
    setSkillProficiencies(nextProfs);
    setFeedback(null);
    setActiveTab('post-job');
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCompany(true);
    setFeedback(null);
    try {
      await apiFetch('/api/recruiter/company', {
        method: 'PUT',
        body: JSON.stringify({
          name: compName,
          industry: compIndustry,
          location: compLocation,
          website: compWebsite,
          size: compSize,
          description: compDesc,
        }),
      });
      await loadDashboard();
      setFeedback({ type: 'success', text: 'Company profile updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update company profile.',
      });
    } finally {
      setSavingCompany(false);
    }
  };

  const handleJobTypeChange = (nextType: 'Internship' | 'Full-Time') => {
    setJobType(nextType);
    if (!editingJobId) {
      if (nextType === 'Full-Time' && jobStipendAmount === '25000') {
        setJobStipendAmount('800000');
      } else if (nextType === 'Internship' && jobStipendAmount === '800000') {
        setJobStipendAmount('25000');
      }
    }
  };

  const handleSkillsSelectionChange = (nextIds: number[]) => {
    setSelectedSkillIds(nextIds);
    setSkillProficiencies((prev) => {
      const next: Record<string, SkillProficiency> = {};
      for (const id of nextIds) {
        next[String(id)] = prev[String(id)] ?? 'Intermediate';
      }
      return next;
    });
  };

  const handleRoleTemplateSelect = (roleIdStr: string) => {
    setJobRoleId(roleIdStr);
    const id = Number(roleIdStr);
    const found = catalog.roles.find((r) => r.id === id);
    if (found) {
      handleSkillsSelectionChange(found.requiredSkillIds);
      if (!jobTitle.trim()) {
        setJobTitle(jobType === 'Internship' ? `${found.title} Intern` : found.title);
      }
    }
  };

  const handleSubmitPosting = async (targetStatus: JobStatus) => {
    setFeedback(null);
    if (selectedSkillIds.length === 0) {
      setFeedback({ type: 'error', text: 'Please select at least one required skill.' });
      return;
    }
    const parsedAmount = parseINRAmount(jobStipendAmount);
    if (parsedAmount === null || parsedAmount <= 0) {
      setFeedback({ type: 'error', text: 'Please enter a valid compensation amount in ₹.' });
      return;
    }

    setSavingJobAction(targetStatus);
    try {
      const payload = {
        title: jobTitle,
        type: jobType,
        roleId: jobRoleId ? Number(jobRoleId) : null,
        description: jobDesc,
        requiredSkillIds: selectedSkillIds,
        requiredSkillProficiencies: skillProficiencies,
        stipendAmount: parsedAmount,
        stipend: formatCompensationINR(parsedAmount, jobType),
        duration: jobType === 'Internship' ? jobDuration : 'Full-Time',
        location: jobLocation,
        workMode: jobWorkMode,
        deadline: jobDeadline,
        status: targetStatus,
      };

      if (editingJobId !== null) {
        const res = await apiFetch<{ job: { id: number } }>(`/api/recruiter/jobs/${editingJobId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSelectedPostingId(res.job.id);
        setFeedback({
          type: 'success',
          text:
            targetStatus === 'Draft'
              ? 'Posting updated and saved as draft.'
              : 'Posting updated and live.',
        });
      } else {
        const res = await apiFetch<{ job: { id: number } }>('/api/recruiter/jobs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSelectedPostingId(res.job.id);
        setFeedback({
          type: 'success',
          text:
            targetStatus === 'Draft'
              ? 'Opportunity saved to drafts.'
              : 'Opportunity published and live for students.',
        });
      }

      resetJobForm();
      await loadDashboard();
      setActiveTab('manage-jobs');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save posting.',
      });
    } finally {
      setSavingJobAction(null);
    }
  };

  const handleSetJobStatus = async (jobId: number, nextStatus: JobStatus) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/recruiter/jobs/${jobId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadDashboard();
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'Open'
            ? 'Posting published and open for applications.'
            : nextStatus === 'Closed'
            ? 'Posting closed.'
            : 'Posting moved to draft.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update job status.',
      });
    }
  };

  const handleDeleteJob = async (jobId: number) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/recruiter/jobs/${jobId}`, {
        method: 'DELETE',
      });
      setConfirmDeleteJobId(null);
      if (editingJobId === jobId) {
        resetJobForm();
      }
      await loadDashboard();
      setFeedback({ type: 'success', text: 'Posting deleted.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete posting.',
      });
    }
  };

  const handleUpdateCandidateStatus = async (
    applicationId: number,
    status: ApplicationStatus
  ) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/recruiter/applications/${applicationId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadDashboard();
      setFeedback({ type: 'success', text: `Candidate marked as ${status}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update candidate status.',
      });
    }
  };

  const formattedCompensationPreview = useMemo(() => {
    const parsed = parseINRAmount(jobStipendAmount);
    if (!parsed || parsed <= 0) return null;
    return formatCompensationINR(parsed, jobType);
  }, [jobStipendAmount, jobType]);

  if (loading || !data) {
    return (
      <PortalLayout
        workspaceTitle="Recruiter Workspace"
        navItems={NAV_ITEMS}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      >
        <div className="space-y-4">
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      workspaceTitle={data.company.name}
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      primaryAction={
        <button
          type="button"
          onClick={() => {
            resetJobForm();
            setActiveTab('post-job');
          }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Post Opportunity
        </button>
      }
    >
      {feedback && (
        <div
          role="status"
          className={`mb-6 px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-4 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Active Postings</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {activePostingsCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.postings.filter((p) => p.status === 'Draft').length} drafts ·{' '}
                {data.postings.length} total
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Applicants</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
                {totalApplicants}
              </p>
              <p className="mt-1 text-xs text-slate-500">Ranked by skill match %</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Shortlisted</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {shortlistedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">Ready for interviews</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Selected</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {selectedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">Offers extended</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">Your Opportunities</h2>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('manage-jobs')}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  Manage all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetJobForm();
                    setActiveTab('post-job');
                  }}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  + Post opportunity
                </button>
              </div>
            </div>

            {data.postings.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900">No opportunities posted yet</p>
                <p className="text-xs text-slate-500">
                  Create your first internship or full-time listing to start matching with campus
                  talent.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    resetJobForm();
                    setActiveTab('post-job');
                  }}
                  className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg"
                >
                  Create First Posting
                </button>
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-200">
                  {data.postings.map((job) => (
                    <div key={job.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{job.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {job.type} · {job.workMode} · {job.location}
                          </p>
                        </div>
                        {renderJobStatusBadge(job.status)}
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-700">
                          {formatStipendDisplay(job.stipend, job.stipendAmount, job.type)} ·{' '}
                          {job.applicants.length} applicants
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPostingId(job.id);
                            setActiveTab('applicants');
                          }}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                        >
                          View Applicants
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Role Title</th>
                        <th className="py-3 px-4">Compensation</th>
                        <th className="py-3 px-4">Deadline</th>
                        <th className="py-3 px-4 text-right">Applicants</th>
                        <th className="py-3 px-4 text-right">Status</th>
                        <th className="py-3 px-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {data.postings.map((job) => (
                        <tr key={job.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-6">
                            <p className="font-semibold text-slate-900">{job.title}</p>
                            <p className="text-xs text-slate-500">
                              {job.type} · {job.workMode} · {job.location}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {formatStipendDisplay(job.stipend, job.stipendAmount, job.type)}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {job.deadline}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {job.applicants.length}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {renderJobStatusBadge(job.status)}
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPostingId(job.id);
                                setActiveTab('applicants');
                              }}
                              className="text-xs font-semibold text-blue-700 hover:underline"
                            >
                              View Applicants
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MANAGE POSTINGS TAB */}
      {activeTab === 'manage-jobs' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['All', 'Open', 'Draft', 'Closed'] as const).map((statusOption) => (
                <button
                  key={statusOption}
                  type="button"
                  onClick={() => setPostingStatusFilter(statusOption)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    postingStatusFilter === statusOption
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {statusOption}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                resetJobForm();
                setActiveTab('post-job');
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              + Create New Posting
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredPostings.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900">
                  No postings match this filter
                </p>
                <p className="text-xs text-slate-500">
                  Switch status filter or publish a new internship or full-time opportunity.
                </p>
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-200">
                  {filteredPostings.map((job) => (
                    <div key={job.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{job.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {job.type} · {job.workMode} · {job.location}
                          </p>
                          <p className="text-xs font-mono text-slate-700 mt-1">
                            {formatStipendDisplay(job.stipend, job.stipendAmount, job.type)} ·
                            Deadline {job.deadline}
                          </p>
                        </div>
                        {renderJobStatusBadge(job.status)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startEditPosting(job)}
                          className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md whitespace-nowrap"
                        >
                          Edit
                        </button>
                        {job.status === 'Open' ? (
                          <button
                            type="button"
                            onClick={() => handleSetJobStatus(job.id, 'Closed')}
                            className="px-3 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-md whitespace-nowrap"
                          >
                            Close
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetJobStatus(job.id, 'Open')}
                            className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-md whitespace-nowrap"
                          >
                            {job.status === 'Draft' ? 'Publish' : 'Reopen'}
                          </button>
                        )}
                        {confirmDeleteJobId === job.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteJob(job.id)}
                              className="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-md whitespace-nowrap"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteJobId(null)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteJobId(job.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-md whitespace-nowrap"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Opportunity</th>
                        <th className="py-3 px-4">Compensation</th>
                        <th className="py-3 px-4">Skills</th>
                        <th className="py-3 px-4">Deadline</th>
                        <th className="py-3 px-4 text-right">Applicants</th>
                        <th className="py-3 px-4 text-right">Status</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredPostings.map((job) => (
                        <tr key={job.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-6">
                            <p className="font-semibold text-slate-900">{job.title}</p>
                            <p className="text-xs text-slate-500">
                              {job.type}
                              {job.type === 'Internship' ? ` · ${job.duration}` : ''} ·{' '}
                              {job.workMode} · {job.location}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {formatStipendDisplay(job.stipend, job.stipendAmount, job.type)}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {job.requiredSkillIds.length} skills
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {job.deadline}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPostingId(job.id);
                                setActiveTab('applicants');
                              }}
                              className="font-mono tabular-nums font-semibold text-blue-700 hover:underline"
                            >
                              {job.applicants.length}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {renderJobStatusBadge(job.status)}
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => startEditPosting(job)}
                                aria-label={`Edit ${job.title}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              {job.status === 'Open' ? (
                                <button
                                  type="button"
                                  onClick={() => handleSetJobStatus(job.id, 'Closed')}
                                  aria-label={`Close ${job.title}`}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md whitespace-nowrap"
                                >
                                  Close
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetJobStatus(job.id, 'Open')}
                                  aria-label={`${job.status === 'Draft' ? 'Publish' : 'Reopen'} ${job.title}`}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                                >
                                  {job.status === 'Draft' ? 'Publish' : 'Reopen'}
                                </button>
                              )}
                              {confirmDeleteJobId === job.id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteJob(job.id)}
                                    className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md whitespace-nowrap"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteJobId(null)}
                                    className="px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteJobId(job.id)}
                                  aria-label={`Delete ${job.title}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-md whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* POST / EDIT OPPORTUNITY TAB */}
      {activeTab === 'post-job' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitPosting('Open');
          }}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 max-w-4xl"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {editingJobId !== null
                  ? 'Edit Opportunity'
                  : 'Publish Internship or Full-Time Role'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define required skills and minimum proficiency levels in INR (₹) to rank
                applicants automatically.
              </p>
            </div>
            {editingJobId !== null && (
              <button
                type="button"
                onClick={() => {
                  resetJobForm();
                  setActiveTab('manage-jobs');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg self-start sm:self-auto whitespace-nowrap"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="job-template" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Role Template (Optional)
              </label>
              <select
                id="job-template"
                value={jobRoleId}
                onChange={(e) => handleRoleTemplateSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Custom Role</option>
                {catalog.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="job-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Opportunity Type
              </label>
              <select
                id="job-type"
                value={jobType}
                onChange={(e) => handleJobTypeChange(e.target.value as 'Internship' | 'Full-Time')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Internship">Internship</option>
                <option value="Full-Time">Full-Time</option>
              </select>
            </div>
            <div>
              <label htmlFor="job-work-mode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Work Mode
              </label>
              <select
                id="job-work-mode"
                value={jobWorkMode}
                onChange={(e) => setJobWorkMode(e.target.value as WorkMode)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="job-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Role Title
            </label>
            <input
              id="job-title"
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Full-Stack Engineering Intern"
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="job-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Role Description & Responsibilities
            </label>
            <textarea
              id="job-desc"
              rows={3}
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Describe day-to-day engineering work, team structure, and learning outcomes..."
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="job-stipend" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {jobType === 'Internship' ? 'Monthly Stipend (₹)' : 'Annual CTC / Salary (₹)'}
              </label>
              <input
                id="job-stipend"
                type="number"
                min={1}
                step={1}
                value={jobStipendAmount}
                onChange={(e) => setJobStipendAmount(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
              {formattedCompensationPreview && (
                <p className="mt-1 text-xs font-mono text-blue-700">
                  {formattedCompensationPreview}
                </p>
              )}
            </div>

            {jobType === 'Internship' && (
              <div>
                <label htmlFor="job-duration" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Duration
                </label>
                <input
                  id="job-duration"
                  type="text"
                  value={jobDuration}
                  onChange={(e) => setJobDuration(e.target.value)}
                  placeholder="e.g. 6 Months"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <div>
              <label htmlFor="job-location" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Location
              </label>
              <input
                id="job-location"
                type="text"
                value={jobLocation}
                onChange={(e) => setJobLocation(e.target.value)}
                placeholder="e.g. Bengaluru"
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="job-deadline" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Application Deadline
              </label>
              <input
                id="job-deadline"
                type="date"
                value={jobDeadline}
                onChange={(e) => setJobDeadline(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3">
            <label htmlFor="recruiter-skills-picker" className="block text-xs font-semibold text-slate-700">
              Required Skills ({selectedSkillIds.length} selected)
            </label>
            <SkillPicker
              inputId="recruiter-skills-picker"
              skills={catalog.skills}
              selectedIds={selectedSkillIds}
              onChange={handleSkillsSelectionChange}
              placeholder="Search 200+ skills by category..."
            />

            {selectedSkillIds.length > 0 && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-slate-50/50">
                <div className="px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span>Skill</span>
                  <span>Minimum Proficiency Level</span>
                </div>
                {selectedSkillIds.map((skillId) => {
                  const sk = skillMap.get(skillId);
                  const currentLevel = skillProficiencies[String(skillId)] ?? 'Intermediate';
                  return (
                    <div
                      key={skillId}
                      className="px-4 py-2.5 flex items-center justify-between gap-4 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {sk?.name ?? 'Skill'}
                        </p>
                        <p className="text-xs text-slate-500">{sk?.category}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Minimum proficiency for ${sk?.name ?? 'skill'}`}
                          value={currentLevel}
                          onChange={(e) =>
                            setSkillProficiencies((prev) => ({
                              ...prev,
                              [String(skillId)]: e.target.value as SkillProficiency,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white"
                        >
                          <option value="Beginner">Beginner</option>
                          <option value="Intermediate">Intermediate</option>
                          <option value="Advanced">Advanced</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            handleSkillsSelectionChange(
                              selectedSkillIds.filter((id) => id !== skillId)
                            )
                          }
                          aria-label={`Remove ${sk?.name ?? 'skill'}`}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              disabled={savingJobAction !== null}
              onClick={() => handleSubmitPosting('Draft')}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-lg disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {savingJobAction === 'Draft' ? 'Saving Draft...' : 'Save as Draft'}
            </button>
            <button
              type="submit"
              disabled={savingJobAction !== null}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {savingJobAction === 'Open'
                ? 'Publishing...'
                : editingJobId !== null
                ? 'Save & Publish'
                : 'Publish Opportunity'}
            </button>
          </div>
        </form>
      )}

      {/* APPLICANTS TAB */}
      {activeTab === 'applicants' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Briefcase className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                <label
                  htmlFor="posting-selector"
                  className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                >
                  Posting:
                </label>
                <select
                  id="posting-selector"
                  value={activePosting?.id ?? ''}
                  onChange={(e) => setSelectedPostingId(Number(e.target.value))}
                  className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white max-w-xl w-full"
                >
                  {data.postings.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.applicants.length} applicants · {p.status})
                    </option>
                  ))}
                </select>
              </div>
              {activePosting && (
                <p className="text-xs font-mono text-slate-600 shrink-0">
                  {formatStipendDisplay(
                    activePosting.stipend,
                    activePosting.stipendAmount,
                    activePosting.type
                  )}{' '}
                  · {activePosting.workMode}
                </p>
              )}
            </div>

            {/* Filters: Minimum match %, branch, year */}
            <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label htmlFor="app-min-match" className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Match %
                </label>
                <select
                  id="app-min-match"
                  value={minMatchFilter}
                  onChange={(e) => setMinMatchFilter(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value={0}>All (0%+)</option>
                  <option value={25}>25% or higher</option>
                  <option value={50}>50% or higher</option>
                  <option value={75}>75% or higher</option>
                  <option value={90}>90% or higher</option>
                </select>
              </div>
              <div>
                <label htmlFor="app-branch-filter" className="block text-xs font-semibold text-slate-700 mb-1">
                  Branch
                </label>
                <select
                  id="app-branch-filter"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Branches</option>
                  {applicantBranches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="app-year-filter" className="block text-xs font-semibold text-slate-700 mb-1">
                  Academic Year
                </label>
                <select
                  id="app-year-filter"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Years</option>
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                </select>
              </div>
              {(minMatchFilter > 0 || branchFilter !== 'All' || yearFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setMinMatchFilter(0);
                    setBranchFilter('All');
                    setYearFilter('All');
                  }}
                  className="px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {!activePosting ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">No job postings available</p>
            </div>
          ) : filteredApplicants.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-900">
                {activePosting.applicants.length === 0
                  ? `No candidates have applied to ${activePosting.title} yet`
                  : 'No applicants match the active filters'}
              </p>
              <p className="text-xs text-slate-500">
                {activePosting.applicants.length === 0
                  ? 'Applicants will appear here automatically ranked by their skill match percentage.'
                  : 'Try lowering the minimum match percentage or clearing branch and year filters.'}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing <strong className="text-slate-900">{filteredApplicants.length}</strong> of{' '}
                  {activePosting.applicants.length} applicants
                </span>
                <span>Sorted descending by Skill Match %</span>
              </div>

              {/* Mobile view */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredApplicants.map((cand, index) => (
                  <div key={cand.applicationId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          #{index + 1} {cand.studentName}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {cand.college} · {cand.branch} · Year {cand.year}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-bold font-mono tabular-nums text-blue-700">
                          {cand.matchPercentage}%
                        </p>
                        {renderCandidateStatus(cand.status)}
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <p>
                        <span className="font-semibold text-emerald-800">Matched: </span>
                        <span className="text-slate-700">
                          {cand.matchedSkillIds.length > 0
                            ? cand.matchedSkillIds
                                .map((id) => skillMap.get(id)?.name)
                                .filter(Boolean)
                                .join(' · ')
                            : 'None'}
                        </span>
                      </p>
                      <p>
                        <span className="font-semibold text-amber-800">Missing: </span>
                        <span className="text-slate-600">
                          {cand.missingSkillIds.length > 0
                            ? cand.missingSkillIds
                                .map((id) => skillMap.get(id)?.name)
                                .filter(Boolean)
                                .join(' · ')
                            : 'None'}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateCandidateStatus(cand.applicationId, 'Shortlisted')
                        }
                        disabled={cand.status === 'Shortlisted'}
                        className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-md disabled:opacity-50"
                      >
                        Shortlist
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateCandidateStatus(cand.applicationId, 'Selected')}
                        disabled={cand.status === 'Selected'}
                        className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-md disabled:opacity-50"
                      >
                        Select
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateCandidateStatus(cand.applicationId, 'Rejected')}
                        disabled={cand.status === 'Rejected'}
                        className="px-3 py-1.5 text-xs font-semibold border border-slate-300 text-slate-700 rounded-md disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Ranked Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Applicant</th>
                      <th className="py-3 px-4">College & Year</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Match %</th>
                      <th className="py-3 px-4">Matched Skills</th>
                      <th className="py-3 px-4">Missing Skills</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm align-top">
                    {filteredApplicants.map((cand, index) => (
                      <tr key={cand.applicationId} className="hover:bg-slate-50/80">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono tabular-nums font-semibold text-slate-400">
                              #{index + 1}
                            </span>
                            <span className="font-semibold text-slate-900">{cand.studentName}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{cand.studentEmail}</p>
                          {cand.resumeDataUrl && cand.resumeName && (
                            <a
                              href={cand.resumeDataUrl}
                              download={cand.resumeName}
                              className="inline-block mt-1 text-xs font-semibold text-blue-700 hover:underline"
                            >
                              Download CV
                            </a>
                          )}
                        </td>
                        <td className="py-4 px-4 text-xs text-slate-700">
                          <p className="font-medium text-slate-900">{cand.college}</p>
                          <p className="text-slate-500 mt-0.5">
                            {cand.branch} · Year {cand.year}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <span className="text-base font-bold font-mono tabular-nums text-blue-700">
                            {cand.matchPercentage}%
                          </span>
                        </td>
                        <td className="py-4 px-4 text-xs text-emerald-800 max-w-xs">
                          {cand.matchedSkillIds.length > 0
                            ? cand.matchedSkillIds
                                .map((id) => skillMap.get(id)?.name)
                                .filter(Boolean)
                                .join(' · ')
                            : 'None'}
                        </td>
                        <td className="py-4 px-4 text-xs text-amber-800 max-w-xs">
                          {cand.missingSkillIds.length > 0
                            ? cand.missingSkillIds
                                .map((id) => {
                                  const skName = skillMap.get(id)?.name;
                                  const reqLevel =
                                    activePosting.requiredSkillProficiencies?.[String(id)];
                                  return skName
                                    ? reqLevel
                                      ? `${skName} (${reqLevel}+)`
                                      : skName
                                    : null;
                                })
                                .filter(Boolean)
                                .join(' · ')
                            : 'No gaps'}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          {renderCandidateStatus(cand.status)}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateCandidateStatus(cand.applicationId, 'Shortlisted')
                              }
                              disabled={cand.status === 'Shortlisted'}
                              aria-label={`Shortlist ${cand.studentName}`}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md disabled:opacity-50 transition-colors"
                            >
                              Shortlist
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateCandidateStatus(cand.applicationId, 'Selected')
                              }
                              disabled={cand.status === 'Selected'}
                              aria-label={`Select ${cand.studentName}`}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md disabled:opacity-50 transition-colors"
                            >
                              Select
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateCandidateStatus(cand.applicationId, 'Rejected')
                              }
                              disabled={cand.status === 'Rejected'}
                              aria-label={`Reject ${cand.studentName}`}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-300 text-slate-700 rounded-md disabled:opacity-50 transition-colors"
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* COMPANY PROFILE TAB */}
      {activeTab === 'company' && (
        <form
          onSubmit={handleSaveCompany}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Company Profile</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Shown alongside all your internship and full-time job postings.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingCompany}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 whitespace-nowrap"
            >
              {savingCompany ? 'Saving...' : 'Save Company'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Company Name
              </label>
              <input
                id="comp-name"
                type="text"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="comp-industry" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Industry
              </label>
              <input
                id="comp-industry"
                type="text"
                value={compIndustry}
                onChange={(e) => setCompIndustry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="comp-location" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Headquarters / Location
              </label>
              <input
                id="comp-location"
                type="text"
                value={compLocation}
                onChange={(e) => setCompLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="comp-website" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Website URL
              </label>
              <input
                id="comp-website"
                type="text"
                value={compWebsite}
                onChange={(e) => setCompWebsite(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="comp-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              About Company
            </label>
            <textarea
              id="comp-desc"
              rows={4}
              value={compDesc}
              onChange={(e) => setCompDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </form>
      )}
    </PortalLayout>
  );
};
