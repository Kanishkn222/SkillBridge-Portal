import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import type { SkillItem } from '../types';

const CATEGORY_ORDER = [
  'Programming Languages',
  'Web Development',
  'Mobile Development',
  'Databases',
  'Data and Analytics',
  'AI and Machine Learning',
  'Cloud and DevOps',
  'Cybersecurity',
  'Core CS',
  'Electronics and Embedded',
  'Testing and Tools',
  'Design',
  'Emerging Tech',
  'Soft Skills',
  'Other',
];

interface SkillPickerProps {
  skills: SkillItem[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  allowCustomSkill?: boolean;
  onCreateCustomSkill?: (name: string) => Promise<SkillItem | null>;
  existingSkillIds?: number[];
  placeholder?: string;
  inputId?: string;
}

export const SkillPicker: React.FC<SkillPickerProps> = ({
  skills,
  selectedIds,
  onChange,
  allowCustomSkill = false,
  onCreateCustomSkill,
  existingSkillIds = [],
  placeholder = 'Search and select skills...',
  inputId = 'skill-picker-trigger',
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customDraft, setCustomDraft] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setCustomError(null);
    }
  }, [open]);

  const skillById = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const existingSet = useMemo(() => new Set(existingSkillIds), [existingSkillIds]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const trimmedQuery = search.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const exactMatchExists = useMemo(() => {
    if (!normalizedQuery) return false;
    return skills.some((s) => s.name.toLowerCase() === normalizedQuery);
  }, [normalizedQuery, skills]);

  const groupedSkills = useMemo(() => {
    const filtered = normalizedQuery
      ? skills.filter(
          (s) =>
            s.name.toLowerCase().includes(normalizedQuery) ||
            s.category.toLowerCase().includes(normalizedQuery)
        )
      : skills;

    const groups = new Map<string, SkillItem[]>();
    for (const sk of filtered) {
      const cat = sk.category || 'Other';
      const list = groups.get(cat) ?? [];
      list.push(sk);
      groups.set(cat, list);
    }

    const sortedCategories = Array.from(groups.keys()).sort((a, b) => {
      const idxA = CATEGORY_ORDER.indexOf(a);
      const idxB = CATEGORY_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    return sortedCategories.map((category) => ({
      category,
      items: (groups.get(category) ?? []).slice().sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, [normalizedQuery, skills]);

  const toggleSkill = (skillId: number) => {
    if (selectedSet.has(skillId)) {
      onChange(selectedIds.filter((id) => id !== skillId));
    } else {
      onChange([...selectedIds, skillId]);
    }
  };

  const handleCreateCustom = async (rawName: string) => {
    const clean = rawName.trim();
    if (!onCreateCustomSkill) return;
    if (clean.length < 2) {
      setCustomError('Enter at least 2 characters for the custom skill.');
      return;
    }
    setCreatingCustom(true);
    setCustomError(null);
    try {
      const created = await onCreateCustomSkill(clean);
      if (created) {
        if (!selectedIds.includes(created.id)) {
          onChange([...selectedIds, created.id]);
        }
        setSearch('');
        setCustomDraft('');
        setShowCustomForm(false);
      }
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Unable to add custom skill.');
    } finally {
      setCreatingCustom(false);
    }
  };

  const selectedSkills = useMemo(
    () => selectedIds.map((id) => skillById.get(id)).filter((s): s is SkillItem => Boolean(s)),
    [selectedIds, skillById]
  );

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="relative">
        <button
          id={inputId}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg flex items-center justify-between gap-2 text-left hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <span className={selectedIds.length === 0 ? 'text-slate-500 truncate' : 'text-slate-900 font-medium truncate'}>
            {selectedIds.length === 0
              ? placeholder
              : `${selectedIds.length} skill${selectedIds.length === 1 ? '' : 's'} selected`}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {open && (
          <div
            role="dialog"
            aria-label="Select skills"
            className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          >
          <div className="p-2.5 border-b border-slate-200 bg-slate-50 space-y-2">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search skills or categories..."
                aria-label="Search skills"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
              <span>
                {skills.length} skills across {groupedSkills.length} matching categories
              </span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Done ({selectedIds.length})
                </button>
              )}
            </div>
          </div>

          <div role="listbox" aria-multiselectable="true" className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {groupedSkills.length === 0 ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  No catalog skills match "{trimmedQuery}".
                </p>
                {allowCustomSkill && onCreateCustomSkill && trimmedQuery.length >= 2 && (
                  <button
                    type="button"
                    disabled={creatingCustom}
                    onClick={() => handleCreateCustom(trimmedQuery)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-60 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {creatingCustom ? 'Adding...' : `Add "${trimmedQuery}" under Other`}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              groupedSkills.map((group) => (
                <div key={group.category} className="py-1.5">
                  <div className="px-3 py-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50/70 flex items-center justify-between">
                    <span>{group.category}</span>
                    <span className="font-mono tabular-nums text-slate-400">{group.items.length}</span>
                  </div>
                  <div className="divide-y divide-slate-50">
                    {group.items.map((skill) => {
                      const isSelected = selectedSet.has(skill.id);
                      const isInProfile = existingSet.has(skill.id);
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => toggleSkill(skill.id)}
                          className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-3 transition-colors ${
                            isSelected ? 'bg-blue-50/70 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" aria-hidden="true" />}
                            </span>
                            <span className="truncate font-medium">{skill.name}</span>
                          </span>
                          {isInProfile && (
                            <span className="text-xs text-slate-400 shrink-0">In profile</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {allowCustomSkill && onCreateCustomSkill && (
            <div className="p-2.5 border-t border-slate-200 bg-slate-50 space-y-2">
              {trimmedQuery.length >= 2 && !exactMatchExists && groupedSkills.length > 0 && (
                <button
                  type="button"
                  disabled={creatingCustom}
                  onClick={() => handleCreateCustom(trimmedQuery)}
                  className="w-full px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {creatingCustom ? 'Adding...' : `Add "${trimmedQuery}" as custom skill (Other)`}
                  </span>
                </button>
              )}

              {!showCustomForm ? (
                <button
                  type="button"
                  onClick={() => setShowCustomForm(true)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-blue-700 flex items-center justify-center gap-1.5 rounded-md hover:bg-slate-100 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add custom skill (saved under Other)</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customDraft}
                    onChange={(e) => setCustomDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateCustom(customDraft);
                      }
                    }}
                    placeholder="Type custom skill name..."
                    aria-label="Custom skill name"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    disabled={creatingCustom}
                    onClick={() => handleCreateCustom(customDraft)}
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-md disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {creatingCustom ? 'Adding...' : 'Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomForm(false);
                      setCustomDraft('');
                      setCustomError(null);
                    }}
                    className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {customError && <p className="text-xs text-red-600 px-1">{customError}</p>}
            </div>
          )}
          </div>
        )}
      </div>

      {selectedSkills.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedSkills.map((sk) => (
            <span
              key={sk.id}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200 rounded-md"
            >
              <span>{sk.name}</span>
              <button
                type="button"
                onClick={() => toggleSkill(sk.id)}
                aria-label={`Deselect ${sk.name}`}
                className="text-blue-600 hover:text-blue-900 rounded"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          {selectedSkills.length > 1 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-1.5 py-1 whitespace-nowrap"
            >
              Clear all
            </button>
          )}
        </div>
      )}
    </div>
  );
};
