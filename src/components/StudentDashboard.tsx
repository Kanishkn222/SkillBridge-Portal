import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PortalLayout, type NavItem } from './PortalLayout';
import { SkillPicker } from './SkillPicker';
import { RolePicker } from './RolePicker';
import { LearningPathPanel } from './LearningPathPanel';
import type {
  ApplicationStatus,
  PlacementStatus,
  SavedLearningPath,
  SkillItem,
  SkillProficiency,
  StudentCertification,
  StudentDashboardPayload,
  StudentJobPosting,
  StudentProject,
} from '../types';
import { calculateSkillMatch } from '../utils/skillMatching';
import { buildFallbackLearningPath } from '../utils/learningPath';

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'profile', label: 'Profile & Resume', icon: <FileText className="w-4 h-4" /> },
  { id: 'skill-gap', label: 'Skill Gap Analysis', icon: <Target className="w-4 h-4" /> },
  { id: 'opportunities', label: 'Opportunities', icon: <Briefcase className="w-4 h-4" /> },
  { id: 'applications', label: 'Applications', icon: <ClipboardList className="w-4 h-4" /> },
];

function renderApplicationStatus(status: ApplicationStatus) {
  switch (status) {
    case 'Selected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Selected
        </span>
      );
    case 'Shortlisted':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md">
          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
          Shortlisted
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-md">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          Rejected
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          Applied
        </span>
      );
  }
}

export const StudentDashboard: React.FC = () => {
  const { apiFetch, catalog, refreshCatalog } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Profile form state
  const [nameInput, setNameInput] = useState('');
  const [collegeInput, setCollegeInput] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [yearInput, setYearInput] = useState(3);
  const [cgpaInput, setCgpaInput] = useState('');
  const [placementInput, setPlacementInput] = useState<PlacementStatus>('Seeking');
  const [projects, setProjects] = useState<StudentProject[]>([]);
  const [certifications, setCertifications] = useState<StudentCertification[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);

  // New project/cert forms
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjTech, setNewProjTech] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [newCertName, setNewCertName] = useState('');
  const [newCertIssuer, setNewCertIssuer] = useState('');
  const [newCertYear, setNewCertYear] = useState('2026');

  // Skill management
  const [pendingSkillIds, setPendingSkillIds] = useState<number[]>([]);
  const [selectedProficiency, setSelectedProficiency] = useState<SkillProficiency>('Intermediate');
  const [savingSkills, setSavingSkills] = useState(false);

  // Opportunity filters & apply modal
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Internship' | 'Full-Time'>('All');
  const [applyingJob, setApplyingJob] = useState<StudentJobPosting | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [submittingApply, setSubmittingApply] = useState(false);

  // AI Learning Path state
  const [generatingPath, setGeneratingPath] = useState(false);
  const [pathError, setPathError] = useState<string | null>(null);
  const [noGapsMessage, setNoGapsMessage] = useState<string | null>(null);
  const [fallbackPath, setFallbackPath] = useState<SavedLearningPath | null>(null);
  const learningPathSectionRef = useRef<HTMLDivElement | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const payload = await apiFetch<StudentDashboardPayload>('/api/student/me');
      setData(payload);
      setNameInput(payload.user.name);
      setCollegeInput(payload.profile.college);
      setBranchInput(payload.profile.branch);
      setYearInput(payload.profile.year);
      setCgpaInput(payload.profile.cgpa);
      setPlacementInput(payload.profile.placementStatus);
      setProjects(payload.profile.projects ?? []);
      setCertifications(payload.profile.certifications ?? []);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load student workspace.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const skillMap = useMemo(() => {
    return new Map(catalog.skills.map((s) => [s.id, s]));
  }, [catalog.skills]);

  const targetRole = useMemo(() => {
    if (!data?.profile.targetRoleId) return catalog.roles[0] ?? null;
    return catalog.roles.find((r) => r.id === data.profile.targetRoleId) ?? catalog.roles[0] ?? null;
  }, [catalog.roles, data?.profile.targetRoleId]);

  const targetMatch = useMemo(() => {
    if (!targetRole || !data) {
      return {
        matchPercentage: 0,
        matchedSkillIds: [],
        missingSkillIds: [],
        unacquiredSkillIds: [],
        needsUpgradeSkills: [],
        matchedCount: 0,
        totalRequired: 0,
      };
    }
    const studentProficiencies: Record<number, SkillProficiency> = {};
    for (const sk of data.skills) {
      studentProficiencies[sk.skillId] = sk.proficiency;
    }
    const requiredProficiencies: Record<string, SkillProficiency> = {};
    for (const reqId of targetRole.requiredSkillIds) {
      requiredProficiencies[String(reqId)] =
        targetRole.requiredSkillProficiencies?.[String(reqId)] ?? 'Intermediate';
    }
    return calculateSkillMatch(
      data.skills.map((s) => s.skillId),
      targetRole.requiredSkillIds,
      {
        studentProficiencies,
        requiredProficiencies,
      }
    );
  }, [data, targetRole]);

  const hasSkillGaps =
    targetMatch.unacquiredSkillIds.length > 0 || targetMatch.needsUpgradeSkills.length > 0;

  const activeLearningPath = useMemo(() => {
    if (!targetRole || !data?.learningPaths) return null;
    return data.learningPaths.find((lp) => lp.roleId === targetRole.id) ?? null;
  }, [data?.learningPaths, targetRole]);

  const filteredJobs = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.jobs.filter((job) => {
      if (job.status !== 'Open') return false;
      if (typeFilter !== 'All' && job.type !== typeFilter) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.companyName.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, typeFilter]);

  const handleSaveProfile = async (e?: React.FormEvent, overrideProjects?: StudentProject[], overrideCerts?: StudentCertification[]) => {
    if (e) e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: nameInput,
          college: collegeInput,
          branch: branchInput,
          year: Number(yearInput),
          cgpa: cgpaInput,
          placementStatus: placementInput,
          projects: overrideProjects ?? projects,
          certifications: overrideCerts ?? certifications,
        }),
      });
      await loadDashboard();
      setFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddProject = async () => {
    if (!newProjTitle.trim()) return;
    const updated = [
      ...projects,
      {
        title: newProjTitle.trim(),
        techStack: newProjTech.trim(),
        description: newProjDesc.trim(),
      },
    ];
    setProjects(updated);
    setNewProjTitle('');
    setNewProjTech('');
    setNewProjDesc('');
    await handleSaveProfile(undefined, updated, certifications);
  };

  const handleRemoveProject = async (idx: number) => {
    const updated = projects.filter((_, i) => i !== idx);
    setProjects(updated);
    await handleSaveProfile(undefined, updated, certifications);
  };

  const handleAddCert = async () => {
    if (!newCertName.trim()) return;
    const updated = [
      ...certifications,
      {
        name: newCertName.trim(),
        issuer: newCertIssuer.trim() || 'Verified Provider',
        year: newCertYear.trim() || '2026',
      },
    ];
    setCertifications(updated);
    setNewCertName('');
    setNewCertIssuer('');
    await handleSaveProfile(undefined, projects, updated);
  };

  const handleRemoveCert = async (idx: number) => {
    const updated = certifications.filter((_, i) => i !== idx);
    setCertifications(updated);
    await handleSaveProfile(undefined, projects, updated);
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Resume file must be under 2 MB.' });
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiFetch('/api/student/resume', {
          method: 'POST',
          body: JSON.stringify({
            resumeName: file.name,
            resumeDataUrl: String(reader.result),
          }),
        });
        await loadDashboard();
        setFeedback({ type: 'success', text: `Uploaded ${file.name}` });
      } catch (err) {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Resume upload failed.',
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTargetRoleChange = async (roleId: number) => {
    setFeedback(null);
    setPathError(null);
    setNoGapsMessage(null);
    setFallbackPath(null);
    try {
      await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ targetRoleId: roleId }),
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update target role.',
      });
    }
  };

  const handleGenerateLearningPath = async () => {
    if (generatingPath) return;
    setPathError(null);
    setNoGapsMessage(null);
    setFallbackPath(null);

    if (!targetRole || !data) {
      setPathError('Please select a target role first.');
      return;
    }

    if (!hasSkillGaps) {
      setNoGapsMessage('No skill gaps for this role. Try another target role.');
      return;
    }

    setGeneratingPath(true);
    requestAnimationFrame(() => {
      learningPathSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    try {
      const res = await apiFetch<{ learningPath: SavedLearningPath }>('/api/student/learning-path', {
        method: 'POST',
        body: JSON.stringify({ roleId: targetRole.id }),
      });
      setData((prev) => {
        if (!prev) return prev;
        const remaining = (prev.learningPaths ?? []).filter((lp) => lp.roleId !== targetRole.id);
        return {
          ...prev,
          learningPaths: [res.learningPath, ...remaining],
        };
      });
      requestAnimationFrame(() => {
        learningPathSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } catch (err) {
      const missingSkillNames = targetMatch.unacquiredSkillIds
        .map((id) => skillMap.get(id)?.name)
        .filter((name): name is string => Boolean(name));

      const upgradeSkills = targetMatch.needsUpgradeSkills
        .map((item) => {
          const skillName = skillMap.get(item.skillId)?.name;
          if (!skillName) return null;
          return {
            skillName,
            currentLevel: item.currentLevel,
            requiredLevel: item.requiredLevel,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      setPathError(
        err instanceof Error ? err.message : 'Unable to generate your AI learning path right now.'
      );
      setFallbackPath(
        buildFallbackLearningPath({
          roleId: targetRole.id,
          roleTitle: targetRole.title,
          missingSkillNames,
          upgradeSkills,
        })
      );
      requestAnimationFrame(() => {
        learningPathSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } finally {
      setGeneratingPath(false);
    }
  };

  const handleAddOrUpdateSkill = async (skillId: number, proficiency: SkillProficiency) => {
    setFeedback(null);
    setPathError(null);
    setNoGapsMessage(null);
    setFallbackPath(null);
    try {
      await apiFetch('/api/student/skills', {
        method: 'POST',
        body: JSON.stringify({ skillId, proficiency }),
      });
      await loadDashboard();
      setFeedback({ type: 'success', text: 'Skill profile updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update skill.',
      });
    }
  };

  const handleBatchAddSkills = async () => {
    if (pendingSkillIds.length === 0) return;
    setSavingSkills(true);
    setFeedback(null);
    setPathError(null);
    setNoGapsMessage(null);
    setFallbackPath(null);
    try {
      await apiFetch('/api/student/skills', {
        method: 'POST',
        body: JSON.stringify({ skillIds: pendingSkillIds, proficiency: selectedProficiency }),
      });
      const count = pendingSkillIds.length;
      setPendingSkillIds([]);
      await loadDashboard();
      setFeedback({
        type: 'success',
        text: `${count} skill${count === 1 ? '' : 's'} added to your profile.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update skills.',
      });
    } finally {
      setSavingSkills(false);
    }
  };

  const handleCreateCustomSkill = async (name: string): Promise<SkillItem | null> => {
    const res = await apiFetch<{ skill: SkillItem }>('/api/skills/custom', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    await refreshCatalog();
    return res.skill;
  };

  const handleRemoveSkill = async (skillId: number) => {
    setFeedback(null);
    setPathError(null);
    setNoGapsMessage(null);
    setFallbackPath(null);
    try {
      await apiFetch(`/api/student/skills/${skillId}`, { method: 'DELETE' });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove skill.',
      });
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingJob) return;
    setSubmittingApply(true);
    setFeedback(null);
    try {
      await apiFetch('/api/student/apply', {
        method: 'POST',
        body: JSON.stringify({
          jobId: applyingJob.id,
          coverNote,
        }),
      });
      setApplyingJob(null);
      setCoverNote('');
      await loadDashboard();
      setFeedback({ type: 'success', text: `Applied to ${applyingJob.title}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Application failed.',
      });
    } finally {
      setSubmittingApply(false);
    }
  };

  if (loading || !data) {
    return (
      <PortalLayout
        workspaceTitle="Student Workspace"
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
      workspaceTitle="Student Workspace"
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      primaryAction={
        <button
          type="button"
          onClick={() => setActiveTab('opportunities')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Browse Roles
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
          {/* 4-column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Target Role Match</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
                {targetMatch.matchPercentage}%
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {targetRole?.title ?? 'Select a role'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Mapped Skills</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.skills.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.skills.filter((s) => s.proficiency === 'Advanced').length} Advanced
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Active Applications</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.applications.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.applications.filter((a) => a.status === 'Shortlisted' || a.status === 'Selected').length}{' '}
                Shortlisted / Selected
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Campus Verification</p>
              <p className="mt-2 text-lg font-semibold text-slate-900 flex items-center gap-2">
                {data.profile.isVerified ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                    <span>Verified Profile</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-5 h-5 text-amber-600" aria-hidden="true" />
                    <span>Pending Review</span>
                  </>
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.profile.branch} · Year {data.profile.year}
              </p>
            </div>
          </div>

          {/* Target Role Readiness Snapshot */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Role Readiness: {targetRole?.title ?? 'Unassigned'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {targetMatch.matchedCount} of {targetMatch.totalRequired} required skills matched
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('skill-gap')}
                className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Open Skill Gap Analyzer
              </button>
            </div>

            <div className="mt-4 w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${targetMatch.matchPercentage}%` }}
              />
            </div>

            {targetMatch.needsUpgradeSkills.length > 0 && (
              <p className="mt-3 text-xs text-slate-600">
                Needs upgrade:{' '}
                <span className="font-medium text-amber-800">
                  {targetMatch.needsUpgradeSkills
                    .map((item) => {
                      const skillName = skillMap.get(item.skillId)?.name;
                      return skillName
                        ? `${skillName}: ${item.currentLevel}, need ${item.requiredLevel}`
                        : null;
                    })
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </p>
            )}

            {targetMatch.unacquiredSkillIds.length > 0 && (
              <p className={`${targetMatch.needsUpgradeSkills.length > 0 ? 'mt-2' : 'mt-3'} text-xs text-slate-600`}>
                Priority gaps:{' '}
                <span className="font-medium text-slate-900">
                  {targetMatch.unacquiredSkillIds
                    .map((id) => skillMap.get(id)?.name)
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </p>
            )}
          </div>

          {/* Top Matched Opportunities */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-base font-semibold text-slate-900">Recommended Opportunities</h2>
              <button
                type="button"
                onClick={() => setActiveTab('opportunities')}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                View all postings
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {data.jobs
                .filter((j) => j.status === 'Open')
                .sort((a, b) => b.matchPercentage - a.matchPercentage)
                .slice(0, 3)
                .map((job) => (
                  <div
                    key={job.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{job.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {job.companyName} · {job.type} · {job.stipend} · {job.location}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-bold font-mono tabular-nums text-blue-700">
                          {job.matchPercentage}%
                        </p>
                        <p className="text-xs text-slate-500">Skill match</p>
                      </div>
                      {job.applicationStatus ? (
                        renderApplicationStatus(job.applicationStatus)
                      ) : (
                        <button
                          type="button"
                          onClick={() => setApplyingJob(job)}
                          className="px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors whitespace-nowrap"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* PROFILE & RESUME TAB */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => handleSaveProfile(e)}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Academic & Personal Details</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Visible to recruiters and placement officers when reviewing applications.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="prof-college" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Institution / College
                </label>
                <input
                  id="prof-college"
                  type="text"
                  value={collegeInput}
                  onChange={(e) => setCollegeInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="prof-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Branch / Major
                </label>
                <select
                  id="prof-branch"
                  value={branchInput}
                  onChange={(e) => setBranchInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="Computer Science">Computer Science</option>
                  <option value="Data Science">Data Science</option>
                  <option value="Electronics & Comm">Electronics & Comm</option>
                  <option value="Mechanical">Mechanical</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-year" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Year of Study
                </label>
                <select
                  id="prof-year"
                  value={yearInput}
                  onChange={(e) => setYearInput(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value={1}>Year 1</option>
                  <option value={2}>Year 2</option>
                  <option value={3}>Year 3</option>
                  <option value={4}>Year 4</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-cgpa" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Current CGPA
                </label>
                <input
                  id="prof-cgpa"
                  type="text"
                  value={cgpaInput}
                  onChange={(e) => setCgpaInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="prof-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Placement Status
                </label>
                <select
                  id="prof-status"
                  value={placementInput}
                  onChange={(e) => setPlacementInput(e.target.value as PlacementStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="Seeking">Seeking</option>
                  <option value="Internship">Internship</option>
                  <option value="Placed">Placed</option>
                </select>
              </div>
            </div>
          </form>

          {/* Resume Upload */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Resume / CV</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {data.profile.resumeName
                    ? `Current file: ${data.profile.resumeName}`
                    : 'Upload PDF, DOCX, or TXT up to 2 MB.'}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {data.profile.resumeDataUrl && data.profile.resumeName && (
                  <a
                    href={data.profile.resumeDataUrl}
                    download={data.profile.resumeName}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Download CV
                  </a>
                )}
                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload Resume</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt"
                    onChange={handleResumeUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Projects & Certifications */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Projects */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Projects</h2>
              <div className="space-y-3">
                {projects.length === 0 ? (
                  <p className="text-sm text-slate-500">No projects added yet.</p>
                ) : (
                  projects.map((proj, idx) => (
                    <div
                      key={`${proj.title}-${idx}`}
                      className="p-3.5 border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{proj.title}</p>
                        {proj.techStack && (
                          <p className="text-xs font-medium text-blue-700 mt-0.5">{proj.techStack}</p>
                        )}
                        {proj.description && (
                          <p className="text-xs text-slate-600 mt-1">{proj.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveProject(idx)}
                        aria-label={`Remove project ${proj.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <input
                  type="text"
                  value={newProjTitle}
                  onChange={(e) => setNewProjTitle(e.target.value)}
                  placeholder="Project title"
                  aria-label="New project title"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={newProjTech}
                  onChange={(e) => setNewProjTech(e.target.value)}
                  placeholder="Tech stack (e.g. React, PostgreSQL)"
                  aria-label="New project tech stack"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={newProjDesc}
                  onChange={(e) => setNewProjDesc(e.target.value)}
                  placeholder="Brief impact summary"
                  aria-label="New project summary"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddProject}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Project</span>
                </button>
              </div>
            </div>

            {/* Certifications */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Certifications</h2>
              <div className="space-y-3">
                {certifications.length === 0 ? (
                  <p className="text-sm text-slate-500">No certifications added yet.</p>
                ) : (
                  certifications.map((cert, idx) => (
                    <div
                      key={`${cert.name}-${idx}`}
                      className="p-3.5 border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{cert.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {cert.issuer} · {cert.year}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCert(idx)}
                        aria-label={`Remove certification ${cert.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <input
                  type="text"
                  value={newCertName}
                  onChange={(e) => setNewCertName(e.target.value)}
                  placeholder="Certification name"
                  aria-label="New certification name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newCertIssuer}
                    onChange={(e) => setNewCertIssuer(e.target.value)}
                    placeholder="Issuer"
                    aria-label="Certification issuer"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newCertYear}
                    onChange={(e) => setNewCertYear(e.target.value)}
                    placeholder="Year"
                    aria-label="Certification year"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCert}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Certification</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SKILL GAP ANALYSIS TAB */}
      {activeTab === 'skill-gap' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: My Skill Profile */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Your Skill Inventory</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add technical skills with proficiency levels to compute live role matching.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <label htmlFor="add-skill-picker" className="block text-xs font-semibold text-slate-700 mb-1">
                  Skills (Search by category, multi-select, or add custom)
                </label>
                <SkillPicker
                  inputId="add-skill-picker"
                  skills={catalog.skills}
                  selectedIds={pendingSkillIds}
                  onChange={setPendingSkillIds}
                  existingSkillIds={data.skills.map((s) => s.skillId)}
                  allowCustomSkill
                  onCreateCustomSkill={handleCreateCustomSkill}
                  placeholder="Search 200+ skills or add custom..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div>
                  <label htmlFor="add-prof-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Proficiency
                  </label>
                  <select
                    id="add-prof-select"
                    value={selectedProficiency}
                    onChange={(e) => setSelectedProficiency(e.target.value as SkillProficiency)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={pendingSkillIds.length === 0 || savingSkills}
                  onClick={handleBatchAddSkills}
                  className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  {savingSkills
                    ? 'Saving...'
                    : pendingSkillIds.length > 0
                    ? `Add ${pendingSkillIds.length} Selected Skill${pendingSkillIds.length === 1 ? '' : 's'}`
                    : 'Add Selected Skills'}
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
              {data.skills.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">
                  No skills recorded yet. Add your first skill above.
                </p>
              ) : (
                data.skills.map((sk) => (
                  <div key={sk.skillId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{sk.skillName}</p>
                      <p className="text-xs text-slate-500">
                        {sk.category} · {sk.proficiency}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Proficiency for ${sk.skillName}`}
                        value={sk.proficiency}
                        onChange={(e) =>
                          handleAddOrUpdateSkill(sk.skillId, e.target.value as SkillProficiency)
                        }
                        className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-slate-50"
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(sk.skillId)}
                        aria-label={`Remove skill ${sk.skillName}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Target Role Skill Gap Analyzer + AI Learning Path */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <label htmlFor="target-role-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Target Industry Role ({catalog.roles.length} roles)
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="flex-1 min-w-0">
                      <RolePicker
                        inputId="target-role-select"
                        roles={catalog.roles}
                        selectedRoleId={targetRole?.id ?? null}
                        onChange={handleTargetRoleChange}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateLearningPath}
                      disabled={generatingPath}
                      title="Generate a prerequisite-ordered AI learning roadmap"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-wait text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      {generatingPath ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Generating...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Generate Learning Path</span>
                        </>
                      )}
                    </button>
                  </div>
                  {noGapsMessage && (
                    <p
                      role="status"
                      className="mt-2.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                    >
                      {noGapsMessage}
                    </p>
                  )}
                  {pathError && (
                    <p
                      role="alert"
                      className="mt-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                    >
                      {pathError}
                    </p>
                  )}
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-xs font-medium text-slate-500">Match Percentage</p>
                  <p
                    data-testid="skill-gap-percentage"
                    className="text-3xl font-bold font-mono tabular-nums text-blue-700"
                  >
                    {targetMatch.matchPercentage}%
                  </p>
                </div>
              </div>

            {targetRole && (
              <p className="text-sm text-slate-600">{targetRole.description}</p>
            )}

            {/* Progress Bar */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                <span>Role Readiness Progress</span>
                <span className="font-mono tabular-nums">
                  {targetMatch.matchedCount} of {targetMatch.totalRequired} required skills matched
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${targetMatch.matchPercentage}%` }}
                />
              </div>
            </div>

            {/* Matched vs Needs Upgrade & Missing Columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-emerald-800 flex items-center gap-2 mb-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Matched Skills ({targetMatch.matchedSkillIds.length})</span>
                </h3>
                {targetMatch.matchedSkillIds.length === 0 ? (
                  <p className="text-xs text-slate-500">No matching skills yet for this role.</p>
                ) : (
                  <ul className="space-y-2">
                    {targetMatch.matchedSkillIds.map((id) => {
                      const s = skillMap.get(id);
                      const mySk = data.skills.find((item) => item.skillId === id);
                      return (
                        <li
                          key={id}
                          className="px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs flex items-center justify-between"
                        >
                          <span className="font-semibold text-emerald-900">{s?.name}</span>
                          <span className="text-emerald-700">{mySk?.proficiency}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="space-y-5">
                {targetMatch.needsUpgradeSkills.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-orange-800 flex items-center gap-2 mb-3">
                      <ArrowUpCircle className="w-4 h-4 text-orange-600" aria-hidden="true" />
                      <span>Needs upgrade ({targetMatch.needsUpgradeSkills.length})</span>
                    </h3>
                    <ul className="space-y-2">
                      {targetMatch.needsUpgradeSkills.map((item) => {
                        const s = skillMap.get(item.skillId);
                        return (
                          <li
                            key={item.skillId}
                            className="px-3 py-2 rounded-lg bg-orange-50/70 border border-orange-200 text-xs flex items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-orange-950">
                              {s?.name}: {item.currentLevel}, need {item.requiredLevel}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAddOrUpdateSkill(item.skillId, item.requiredLevel)}
                              className="text-blue-700 font-semibold hover:underline whitespace-nowrap shrink-0"
                            >
                              Upgrade
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-amber-800 flex items-center gap-2 mb-3">
                    <Sparkles className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>Missing Skills ({targetMatch.unacquiredSkillIds.length})</span>
                  </h3>
                  {targetMatch.unacquiredSkillIds.length === 0 ? (
                    <p className="text-xs text-emerald-700 font-medium">
                      {targetMatch.needsUpgradeSkills.length === 0
                        ? 'All required role skills satisfied.'
                        : 'All required skills added; upgrade proficiency levels above to match.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {targetMatch.unacquiredSkillIds.map((id) => {
                        const s = skillMap.get(id);
                        return (
                          <li
                            key={id}
                            className="px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200 text-xs flex items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-amber-900">{s?.name}</span>
                            <button
                              type="button"
                              onClick={() => handleAddOrUpdateSkill(id, 'Beginner')}
                              className="text-blue-700 font-semibold hover:underline whitespace-nowrap"
                            >
                              + Add skill
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>
            </div>

            <div ref={learningPathSectionRef}>
              {targetRole && (
                <LearningPathPanel
                  roleTitle={targetRole.title}
                  learningPath={activeLearningPath}
                  fallbackPath={fallbackPath}
                  loading={generatingPath}
                  error={pathError}
                  hasSkillGaps={hasSkillGaps}
                  onRetry={handleGenerateLearningPath}
                  onRegenerate={handleGenerateLearningPath}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* BROWSE OPPORTUNITIES TAB */}
      {activeTab === 'opportunities' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by role, company, or location..."
                aria-label="Search opportunities"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              {(['All', 'Internship', 'Full-Time'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    typeFilter === t
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {filteredJobs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">No matching postings found</p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing your search query or switching the opportunity type filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredJobs.map((job) => (
                <div
                  key={job.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-blue-700">{job.companyName}</p>
                        <h3 className="mt-0.5 text-base font-semibold text-slate-900">{job.title}</h3>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-base font-bold font-mono tabular-nums text-blue-700">
                          {job.matchPercentage}%
                        </span>
                        <p className="text-xs text-slate-500">Match</p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      {job.duration !== job.type ? `${job.type} · ${job.duration}` : job.type} ·{' '}
                      {job.stipend} · {job.location} · Deadline{' '}
                      <span className="font-mono">{job.deadline}</span>
                    </p>

                    <p className="text-sm text-slate-600 leading-relaxed">{job.description}</p>

                    <div className="pt-1">
                      <p className="text-xs font-semibold text-slate-700 mb-1.5">Required Skills</p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {job.requiredSkillIds.map((id, index) => {
                          const s = skillMap.get(id);
                          const isMatched = job.matchedSkillIds.includes(id);
                          return (
                            <span key={id}>
                              {index > 0 && (
                                <span className="text-slate-300 mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                              )}
                              <span
                                className={
                                  isMatched ? 'font-semibold text-emerald-700' : 'text-slate-500'
                                }
                              >
                                {s?.name ?? 'Skill'}
                              </span>
                            </span>
                          );
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                    <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600"
                        style={{ width: `${job.matchPercentage}%` }}
                      />
                    </div>
                    {job.applicationStatus ? (
                      renderApplicationStatus(job.applicationStatus)
                    ) : (
                      <button
                        type="button"
                        onClick={() => setApplyingJob(job)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Apply Now
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY APPLICATIONS TAB */}
      {activeTab === 'applications' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Application Status Tracker</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {data.applications.length} total
            </span>
          </div>

          {data.applications.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">No applications submitted yet</p>
              <p className="text-xs text-slate-500">
                Browse open internships and full-time roles to submit your first application.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('opportunities')}
                className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg"
              >
                Explore Opportunities
              </button>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-200">
                {data.applications.map((appItem) => (
                  <div key={appItem.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{appItem.jobTitle}</p>
                        <p className="text-xs text-slate-500">
                          {appItem.companyName} · {appItem.location}
                        </p>
                      </div>
                      {renderApplicationStatus(appItem.status)}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        {appItem.jobType} · <span className="font-mono">{appItem.stipend}</span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-blue-700">
                        {appItem.matchPercentage}% match
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Role & Company</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Stipend / Pay</th>
                      <th className="py-3 px-4 text-right">Skill Match</th>
                      <th className="py-3 px-6 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.applications.map((appItem) => (
                      <tr key={appItem.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-6">
                          <p className="font-semibold text-slate-900">{appItem.jobTitle}</p>
                          <p className="text-xs text-slate-500">
                            {appItem.companyName} · {appItem.location}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {appItem.jobType}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {appItem.stipend}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-blue-700 whitespace-nowrap">
                          {appItem.matchPercentage}%
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          {renderApplicationStatus(appItem.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* APPLY MODAL */}
      {applyingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="apply-modal-title"
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-semibold text-blue-700">{applyingJob.companyName}</p>
              <h2 id="apply-modal-title" className="text-lg font-bold text-slate-900 mt-0.5">
                Apply for {applyingJob.title}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Your current skill match is{' '}
                <span className="font-mono font-semibold text-blue-700">
                  {applyingJob.matchPercentage}%
                </span>
              </p>
            </div>

            <form onSubmit={handleSubmitApplication} className="space-y-4">
              <div>
                <label htmlFor="cover-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Brief Cover Note (Optional)
                </label>
                <textarea
                  id="cover-note"
                  rows={3}
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder="Highlight a relevant project or certification..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setApplyingJob(null);
                    setCoverNote('');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingApply}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60 whitespace-nowrap"
                >
                  {submittingApply ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalLayout>
  );
};
