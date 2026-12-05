import React from 'react';
import {
  AlertCircle,
  BookOpen,
  Clock,
  Hammer,
  ListChecks,
  Loader2,
  RefreshCw,
  Route,
} from 'lucide-react';
import type { SavedLearningPath } from '../types';

interface LearningPathPanelProps {
  roleTitle: string;
  learningPath: SavedLearningPath | null;
  fallbackPath: SavedLearningPath | null;
  loading: boolean;
  error: string | null;
  hasSkillGaps: boolean;
  onRetry: () => void;
  onRegenerate: () => void;
}

export const LearningPathPanel: React.FC<LearningPathPanelProps> = ({
  roleTitle,
  learningPath,
  fallbackPath,
  loading,
  error,
  hasSkillGaps,
  onRetry,
  onRegenerate,
}) => {
  if (!loading && !error && !learningPath) {
    return null;
  }

  const displayedPath = error ? fallbackPath : learningPath;

  return (
    <section
      aria-label="AI Learning Path"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
            <Route className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI Learning Path: {roleTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Prerequisite-ordered roadmap tailored to your current skill profile.
            </p>
          </div>
        </div>

        {!loading && learningPath && !error && (
          <button
            type="button"
            onClick={onRegenerate}
            disabled={!hasSkillGaps || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Regenerate</span>
          </button>
        )}
      </div>

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="py-10 px-4 border border-slate-200 rounded-xl bg-slate-50/60 flex flex-col items-center justify-center text-center gap-3"
        >
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Generating your learning roadmap...
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Sequencing prerequisites, trusted platforms, and mini-projects for {roleTitle}.
            </p>
          </div>
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 bg-red-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-red-900">
                Could not generate AI Learning Path
              </p>
              <p className="text-xs text-red-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {!loading && displayedPath && displayedPath.steps.length > 0 && (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-700 shrink-0">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Estimated Time</p>
                <p
                  data-testid="learning-path-total-time"
                  className="text-sm font-bold text-slate-900 font-mono tabular-nums"
                >
                  {displayedPath.totalEstimatedTime}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-700 shrink-0">
                <ListChecks className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  {error ? 'Fallback Roadmap Steps' : 'Roadmap Steps'}
                </p>
                <p
                  data-testid="learning-path-step-count"
                  className="text-sm font-bold text-slate-900 font-mono tabular-nums"
                >
                  {displayedPath.totalSteps} step{displayedPath.totalSteps === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2">
              Showing a basic fallback roadmap for your skill gaps while the AI service is unavailable.
            </p>
          )}

          {/* Ordered Roadmap Steps */}
          <ol className="space-y-3">
            {displayedPath.steps.map((step, index) => {
              const isUpgrade = step.actionType === 'Upgrade';
              return (
                <li
                  key={`${step.skillName}-${step.order ?? index}`}
                  className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold font-mono tabular-nums flex items-center justify-center shrink-0">
                        {step.order || index + 1}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">{step.skillName}</h3>
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-md ${
                          isUpgrade
                            ? 'bg-orange-50 text-orange-800 border border-orange-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {step.actionType}
                      </span>
                      {isUpgrade && step.currentLevel && step.requiredLevel && (
                        <span className="text-xs text-slate-500">
                          {step.currentLevel} to {step.requiredLevel}
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-mono font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md shrink-0">
                      <Clock className="w-3 h-3 text-slate-500" aria-hidden="true" />
                      <span>{step.estimatedTime}</span>
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{step.whyItMatters}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                        <span>Trusted Resources</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {step.resources.map((resName) => (
                          <span
                            key={resName}
                            className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md"
                          >
                            {resName}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                        <Hammer className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Mini-Project Idea</span>
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">{step.miniProject}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
};
