import React, { useState } from 'react';
import { Building2, GraduationCap, ShieldCheck, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'student',
    label: 'Student',
    subtitle: 'Skill gaps & internships',
    icon: <GraduationCap className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'recruiter',
    label: 'Industry Recruiter',
    subtitle: 'Post roles & rank talent',
    icon: <Building2 className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'admin',
    label: 'College Admin',
    subtitle: 'Placements & verification',
    icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
  },
];

const DEMO_ACCOUNTS: Array<{
  role: UserRole;
  label: string;
  email: string;
  person: string;
  detail: string;
}> = [
  {
    role: 'student',
    label: 'Student',
    email: 'student@skillbridge.edu',
    person: 'Aarav Mehta',
    detail: 'CS · Year 4',
  },
  {
    role: 'recruiter',
    label: 'Recruiter',
    email: 'recruiter@skillbridge.edu',
    person: 'Rohan Malhotra',
    detail: 'Veloce Cloud Systems',
  },
  {
    role: 'admin',
    label: 'College Admin',
    email: 'admin@skillbridge.edu',
    person: 'Dr. Kavita Rao',
    detail: 'Placement Officer',
  },
];

export const AuthScreen: React.FC = () => {
  const { loginWithEmail, signupWithEmail, loginWithGoogle } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [role, setRole] = useState<UserRole>('student');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [branch, setBranch] = useState('Computer Science');
  const [year, setYear] = useState('3');
  const [companyName, setCompanyName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email.trim(), password);
      } else {
        if (name.trim().length < 2) {
          setError('Please enter your full name.');
          setSubmitting(false);
          return;
        }
        await signupWithEmail({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          branch: role === 'student' ? branch : undefined,
          year: role === 'student' ? Number(year) : undefined,
          companyName: role === 'recruiter' ? companyName.trim() : undefined,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await loginWithEmail(demoEmail, 'Demo@1234');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle(role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            SkillBridge
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-6 text-sm text-slate-600">
          <span className="whitespace-nowrap">Skill Mapping</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="whitespace-nowrap">Internships & Hiring</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="whitespace-nowrap">Placement Analytics</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'signup' : 'login');
            setError(null);
          }}
          className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {mode === 'login' ? 'Create Account' : 'Sign In'}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Editorial & Demo Access Column */}
        <div className="lg:col-span-6 space-y-8">
          <div className="space-y-4">
            <p className="text-sm font-semibold text-blue-700">
              Academia-Industry Collaboration Portal
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
              Bridge campus skills with real industry readiness.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              SkillBridge connects students, college placement officers, and industry recruiters in
              one unified workspace with transparent skill-match scoring and curriculum gap
              analytics.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-slate-200 py-6">
            <div>
              <p className="text-xs font-medium text-slate-500">For Students</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Role Gap Analysis</p>
              <p className="mt-1 text-xs text-slate-600">
                Benchmark skills against target roles and apply with live match scores.
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">For Recruiters</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Ranked Pipelines</p>
              <p className="mt-1 text-xs text-slate-600">
                Publish internships and review applicants sorted by exact skill fit.
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">For Placement Cells</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Skill-Gap Heatmaps</p>
              <p className="mt-1 text-xs text-slate-600">
                Verify profiles and spot missing skills across every academic branch.
              </p>
            </div>
          </div>

          {/* Seeded Demo Quick Access */}
          <section aria-labelledby="demo-access-heading" className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="demo-access-heading" className="text-sm font-semibold text-slate-900">
                Explore Seeded Demo Workspaces
              </h2>
              <span className="text-xs font-mono text-slate-500">Password: Demo@1234</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DEMO_ACCOUNTS.map((demo) => (
                <button
                  key={demo.role}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(demo.email)}
                  className="text-left p-3.5 bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 rounded-xl transition-colors disabled:opacity-60 group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-700">{demo.label}</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-900 truncate">
                    {demo.person}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{demo.detail}</p>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Role selection (shown for signup, and used as default role if signing in with Google) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                {mode === 'signup' ? 'Select Your Role' : 'Workspace Role (for Google Sign-In)'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ROLE_OPTIONS.map((opt) => {
                  const selected = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className={selected ? 'text-blue-600' : 'text-slate-400'}>
                        {opt.icon}
                      </div>
                      <p className="mt-1.5 text-xs font-semibold leading-tight">{opt.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Riya Kulkarni"
                  required
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            {mode === 'signup' && role === 'student' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Branch
                  </label>
                  <select
                    id="auth-branch"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Computer Science">Computer Science</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Electronics & Comm">Electronics & Comm</option>
                    <option value="Mechanical">Mechanical</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="auth-year" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Academic Year
                  </label>
                  <select
                    id="auth-year"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="1">Year 1</option>
                    <option value="2">Year 2</option>
                    <option value="3">Year 3</option>
                    <option value="4">Year 4</option>
                  </select>
                </div>
              </div>
            )}

            {mode === 'signup' && role === 'recruiter' && (
              <div>
                <label htmlFor="auth-company" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Company Name
                </label>
                <input
                  id="auth-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Acme Robotics Inc."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In to Dashboard'
                : 'Create Account & Continue'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">or</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 whitespace-nowrap"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>
        </div>
      </main>
    </div>
  );
};
