import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PortalLayout, type NavItem } from './PortalLayout';
import type { AdminDashboardPayload, PlacementStatus } from '../types';

const NAV_ITEMS: NavItem[] = [
  { id: 'analytics', label: 'Campus Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'heatmap', label: 'Skill-Gap Heatmap', icon: <Flame className="w-4 h-4" /> },
  { id: 'students', label: 'Student Directory', icon: <Users className="w-4 h-4" /> },
];

export const AdminDashboard: React.FC = () => {
  const { apiFetch, catalog } = useAuth();
  const [activeTab, setActiveTab] = useState('analytics');
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters for Student Directory
  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [skillFilter, setSkillFilter] = useState('All');

  const loadOverview = useCallback(async () => {
    try {
      const payload = await apiFetch<AdminDashboardPayload>('/api/admin/overview');
      setData(payload);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load placement analytics.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const branches = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.students.map((s) => s.branch))).sort();
  }, [data]);

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.students.filter((st) => {
      if (branchFilter !== 'All' && st.branch !== branchFilter) return false;
      if (yearFilter !== 'All' && String(st.year) !== yearFilter) return false;
      if (skillFilter !== 'All' && !st.skills.some((sk) => String(sk.skillId) === skillFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.email.toLowerCase().includes(q) ||
        st.branch.toLowerCase().includes(q) ||
        st.targetRoleTitle.toLowerCase().includes(q)
      );
    });
  }, [data, searchTerm, branchFilter, yearFilter, skillFilter]);

  const handleToggleVerify = async (profileId: number, currentVerified: boolean) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/students/${profileId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ isVerified: !currentVerified }),
      });
      await loadOverview();
      setFeedback({
        type: 'success',
        text: !currentVerified ? 'Student profile verified.' : 'Verification removed.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update verification.',
      });
    }
  };

  const handlePlacementChange = async (profileId: number, placementStatus: PlacementStatus) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/students/${profileId}/placement`, {
        method: 'PATCH',
        body: JSON.stringify({ placementStatus }),
      });
      await loadOverview();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update placement status.',
      });
    }
  };

  if (loading || !data) {
    return (
      <PortalLayout
        workspaceTitle="College Placement Cell"
        navItems={NAV_ITEMS}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      >
        <div className="space-y-4">
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      workspaceTitle="College Placement Cell"
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      primaryAction={
        <button
          type="button"
          onClick={() => setActiveTab('students')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Verify Profiles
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

      {/* CAMPUS ANALYTICS TAB */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Students</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.stats.totalStudents}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.stats.verifiedStudents} verified by cell
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Full-Time Placements</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {data.stats.placedCount} ({data.stats.placementRate}%)
              </p>
              <p className="mt-1 text-xs text-slate-500">Confirmed graduate offers</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Active Internships</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
                {data.stats.internshipCount} ({data.stats.internshipRate}%)
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.stats.openPostingsCount} open industry postings
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Avg Role Readiness</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {data.stats.avgReadiness}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.stats.totalApplications} total applications
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Placement & Internship Status by Branch
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Student cohort distribution across academic departments
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.branchBreakdown} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="branch" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="placed" name="Placed" stackId="a" fill="#16a34a" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="internship" name="Internship" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="seeking" name="Seeking" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Top Campus Skill Gaps
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Most frequently missing target-role skills across students
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('heatmap')}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Full heatmap
                </button>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.skillGapHeatmap.slice(0, 7)}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="skillName"
                      width={110}
                      tick={{ fontSize: 11, fill: '#0f172a' }}
                    />
                    <Tooltip />
                    <Bar dataKey="missingCount" name="Students Missing Skill" radius={[0, 4, 4, 0]}>
                      {data.skillGapHeatmap.slice(0, 7).map((entry) => (
                        <Cell
                          key={entry.skillId}
                          fill={entry.affectedPercentage >= 50 ? '#1d4ed8' : '#60a5fa'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SKILL-GAP HEATMAP TAB */}
      {activeTab === 'heatmap' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Curriculum Skill-Gap Heatmap
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated count of students missing required skills for their chosen target industry roles.
              </p>
            </div>

            {data.skillGapHeatmap.length === 0 ? (
              <p className="text-sm text-slate-500">No skill gaps recorded across students.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Skill Name</th>
                      <th className="py-3 px-4">Domain Category</th>
                      <th className="py-3 px-4 text-right">Students Missing</th>
                      <th className="py-3 px-4">Cohort Gap Intensity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.skillGapHeatmap.map((row) => {
                      const intensityClass =
                        row.affectedPercentage >= 65
                          ? 'bg-blue-700'
                          : row.affectedPercentage >= 35
                          ? 'bg-blue-500'
                          : 'bg-blue-300';
                      return (
                        <tr key={row.skillId} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {row.skillName}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{row.category}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {row.missingCount} ({row.affectedPercentage}%)
                          </td>
                          <td className="py-3 px-4 w-64">
                            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${intensityClass}`}
                                style={{ width: `${Math.min(100, row.affectedPercentage)}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STUDENT DIRECTORY TAB */}
      {activeTab === 'students' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search student or role..."
                aria-label="Search students"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <select
              aria-label="Filter by branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Branches</option>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by academic year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Years</option>
              <option value="1">Year 1</option>
              <option value="2">Year 2</option>
              <option value="3">Year 3</option>
              <option value="4">Year 4</option>
            </select>

            <select
              aria-label="Filter by skill"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Skills</option>
              {catalog.skills.map((sk) => (
                <option key={sk.id} value={String(sk.id)}>
                  {sk.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Student Profiles</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Showing {filteredStudents.length} of {data.students.length}
              </span>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  No students match the selected filters
                </p>
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-200">
                  {filteredStudents.map((st) => (
                    <div key={st.profileId} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{st.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {st.branch} · Year {st.year} · CGPA{' '}
                            <span className="font-mono font-semibold text-slate-700">{st.cgpa}</span>
                          </p>
                        </div>
                        <span className="text-sm font-bold font-mono tabular-nums text-blue-700 shrink-0">
                          {st.readinessScore}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Target: <span className="font-medium text-slate-900">{st.targetRoleTitle}</span>
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <select
                          aria-label={`Mobile placement status for ${st.name}`}
                          value={st.placementStatus}
                          onChange={(e) =>
                            handlePlacementChange(st.profileId, e.target.value as PlacementStatus)
                          }
                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                        >
                          <option value="Seeking">Seeking</option>
                          <option value="Internship">Internship</option>
                          <option value="Placed">Placed</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleToggleVerify(st.profileId, st.isVerified)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                            st.isVerified
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                        >
                          {st.isVerified ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Verified</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Approve Profile</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Student</th>
                        <th className="py-3 px-4">Branch & Year</th>
                        <th className="py-3 px-4 text-right">CGPA</th>
                        <th className="py-3 px-4">Target Role</th>
                        <th className="py-3 px-4 text-right">Readiness</th>
                        <th className="py-3 px-4">Placement</th>
                        <th className="py-3 px-6 text-right">Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredStudents.map((st) => (
                        <tr key={st.profileId} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-6">
                            <p className="font-semibold text-slate-900 whitespace-nowrap">{st.name}</p>
                            <p className="text-xs text-slate-500">
                              {st.skills.slice(0, 3).map((sk) => sk.name).join(' · ') || 'No skills added'}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {st.branch} · Year {st.year}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-800">
                            {st.cgpa}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {st.targetRoleTitle}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-blue-700">
                            {st.readinessScore}%
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <select
                              aria-label={`Placement status for ${st.name}`}
                              value={st.placementStatus}
                              onChange={(e) =>
                                handlePlacementChange(
                                  st.profileId,
                                  e.target.value as PlacementStatus
                                )
                              }
                              className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
                            >
                              <option value="Seeking">Seeking</option>
                              <option value="Internship">Internship</option>
                              <option value="Placed">Placed</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleVerify(st.profileId, st.isVerified)}
                              aria-label={
                                st.isVerified ? `Revoke verification for ${st.name}` : `Verify ${st.name}`
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                st.isVerified
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-blue-600 text-white hover:bg-blue-700'
                              }`}
                            >
                              {st.isVerified ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Verified</span>
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Approve Profile</span>
                                </>
                              )}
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
    </PortalLayout>
  );
};
