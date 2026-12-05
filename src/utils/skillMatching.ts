export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface NeedsUpgradeSkill {
  skillId: number;
  currentLevel: ProficiencyLevel;
  requiredLevel: ProficiencyLevel;
}

export interface SkillMatchResult {
  matchPercentage: number;
  matchedSkillIds: number[];
  missingSkillIds: number[];
  unacquiredSkillIds: number[];
  needsUpgradeSkills: NeedsUpgradeSkill[];
  matchedCount: number;
  totalRequired: number;
}

const PROFICIENCY_WEIGHT: Record<ProficiencyLevel, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
};

export interface SkillMatchOptions {
  studentProficiencies?: Record<number, ProficiencyLevel>;
  requiredProficiencies?: Record<string, ProficiencyLevel> | Record<number, ProficiencyLevel>;
}

export function calculateSkillMatch(
  studentSkillIds: number[],
  requiredSkillIds: number[],
  options?: SkillMatchOptions
): SkillMatchResult {
  const studentSet = new Set(studentSkillIds);
  const uniqueRequired = Array.from(new Set(requiredSkillIds));

  if (uniqueRequired.length === 0) {
    return {
      matchPercentage: 100,
      matchedSkillIds: [],
      missingSkillIds: [],
      unacquiredSkillIds: [],
      needsUpgradeSkills: [],
      matchedCount: 0,
      totalRequired: 0,
    };
  }

  const matchedSkillIds: number[] = [];
  const missingSkillIds: number[] = [];
  const unacquiredSkillIds: number[] = [];
  const needsUpgradeSkills: NeedsUpgradeSkill[] = [];
  const studentProfs = options?.studentProficiencies;
  const reqProfs = options?.requiredProficiencies as Record<string, ProficiencyLevel> | undefined;

  for (const reqId of uniqueRequired) {
    if (!studentSet.has(reqId)) {
      missingSkillIds.push(reqId);
      unacquiredSkillIds.push(reqId);
      continue;
    }

    if (studentProfs && reqProfs) {
      const minRequiredLevel = reqProfs[String(reqId)] ?? reqProfs[reqId as unknown as string];
      if (minRequiredLevel) {
        const studentLevel = studentProfs[reqId] ?? 'Intermediate';
        if ((PROFICIENCY_WEIGHT[studentLevel] ?? 1) < (PROFICIENCY_WEIGHT[minRequiredLevel] ?? 1)) {
          missingSkillIds.push(reqId);
          needsUpgradeSkills.push({
            skillId: reqId,
            currentLevel: studentLevel,
            requiredLevel: minRequiredLevel,
          });
          continue;
        }
      }
    }

    matchedSkillIds.push(reqId);
  }

  const matchPercentage = Math.round((matchedSkillIds.length / uniqueRequired.length) * 100);

  return {
    matchPercentage,
    matchedSkillIds,
    missingSkillIds,
    unacquiredSkillIds,
    needsUpgradeSkills,
    matchedCount: matchedSkillIds.length,
    totalRequired: uniqueRequired.length,
  };
}

export interface RankableApplicant {
  studentSkillIds: number[];
  proficiencyMap?: Record<number, ProficiencyLevel>;
  appliedAt?: string | Date;
}

export type RankedApplicant<T extends RankableApplicant> = T &
  SkillMatchResult & {
    proficiencyScore: number;
  };

export function rankApplicantsByMatch<T extends RankableApplicant>(
  applicants: T[],
  requiredSkillIds: number[],
  requiredProficiencies?: Record<string, ProficiencyLevel>
): RankedApplicant<T>[] {
  return applicants
    .map((applicant) => {
      const match = calculateSkillMatch(applicant.studentSkillIds, requiredSkillIds, {
        studentProficiencies: applicant.proficiencyMap,
        requiredProficiencies,
      });
      const proficiencyScore = match.matchedSkillIds.reduce((sum, skillId) => {
        const level = applicant.proficiencyMap?.[skillId] ?? 'Intermediate';
        return sum + (PROFICIENCY_WEIGHT[level] ?? 1);
      }, 0);

      return {
        ...applicant,
        ...match,
        proficiencyScore,
      };
    })
    .sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) {
        return b.matchPercentage - a.matchPercentage;
      }
      if (b.proficiencyScore !== a.proficiencyScore) {
        return b.proficiencyScore - a.proficiencyScore;
      }
      const timeA = a.appliedAt ? new Date(a.appliedAt).getTime() : 0;
      const timeB = b.appliedAt ? new Date(b.appliedAt).getTime() : 0;
      return timeA - timeB;
    });
}

export function filterApplicants<
  T extends { matchPercentage: number; branch: string; year: number }
>(
  applicants: T[],
  filters: { minMatch: number; branch: string; year: string }
): T[] {
  return applicants.filter((applicant) => {
    if (applicant.matchPercentage < filters.minMatch) return false;
    if (filters.branch !== 'All' && applicant.branch !== filters.branch) return false;
    if (filters.year !== 'All' && String(applicant.year) !== filters.year) return false;
    return true;
  });
}

export interface SkillGapHeatmapEntry {
  skillId: number;
  skillName: string;
  category: string;
  missingCount: number;
  affectedPercentage: number;
}

export function computeSkillGapHeatmap(
  students: Array<{ id: number; targetRoleId: number | null; skillIds: number[] }>,
  roleRequiredSkillsMap: Record<number, number[]>,
  skillsMetaMap: Record<number, { id: number; name: string; category: string }>
): SkillGapHeatmapEntry[] {
  const missingCounts = new Map<number, number>();
  let evaluatedStudents = 0;

  for (const student of students) {
    if (!student.targetRoleId) continue;
    const required = roleRequiredSkillsMap[student.targetRoleId];
    if (!required || required.length === 0) continue;

    evaluatedStudents += 1;
    const { missingSkillIds } = calculateSkillMatch(student.skillIds, required);
    for (const skillId of missingSkillIds) {
      missingCounts.set(skillId, (missingCounts.get(skillId) ?? 0) + 1);
    }
  }

  if (evaluatedStudents === 0) {
    return [];
  }

  const entries: SkillGapHeatmapEntry[] = [];
  for (const [skillId, missingCount] of missingCounts.entries()) {
    const meta = skillsMetaMap[skillId];
    if (!meta) continue;
    entries.push({
      skillId,
      skillName: meta.name,
      category: meta.category,
      missingCount,
      affectedPercentage: Math.round((missingCount / evaluatedStudents) * 100),
    });
  }

  return entries.sort((a, b) => {
    if (b.missingCount !== a.missingCount) {
      return b.missingCount - a.missingCount;
    }
    return a.skillName.localeCompare(b.skillName);
  });
}
