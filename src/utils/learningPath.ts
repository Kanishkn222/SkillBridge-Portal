import type { LearningPathStep, SavedLearningPath, SkillProficiency } from '../types';

export interface LearningPathGapInput {
  roleId: number;
  roleTitle: string;
  missingSkillNames: string[];
  upgradeSkills: Array<{
    skillName: string;
    currentLevel: SkillProficiency;
    requiredLevel: SkillProficiency;
  }>;
}

export interface RawGeminiLearningPath {
  totalEstimatedTime?: unknown;
  steps?: Array<{
    skillName?: unknown;
    actionType?: unknown;
    whyItMatters?: unknown;
    estimatedTime?: unknown;
    resources?: unknown;
    miniProject?: unknown;
  }>;
}

function cleanResourceLabel(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/www\.\S+/gi, '')
    .replace(/[()[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function ensureOneSentence(text: string, fallback: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  const firstSentenceMatch = cleaned.match(/^[^.!?]+[.!?]/);
  if (firstSentenceMatch) {
    return firstSentenceMatch[0].trim();
  }
  return cleaned.endsWith('.') ? cleaned : `${cleaned}.`;
}

export function normalizeLearningPathResponse(
  raw: RawGeminiLearningPath,
  input: LearningPathGapInput
): SavedLearningPath {
  const upgradeByLower = new Map(
    input.upgradeSkills.map((u) => [u.skillName.toLowerCase(), u])
  );
  const missingByLower = new Map(
    input.missingSkillNames.map((name) => [name.toLowerCase(), name])
  );

  const seenSkills = new Set<string>();
  const normalizedSteps: LearningPathStep[] = [];

  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];

  for (const item of rawSteps) {
    const rawName = typeof item?.skillName === 'string' ? item.skillName.trim() : '';
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    if (seenSkills.has(key)) continue;

    const upgradeMatch = upgradeByLower.get(key);
    const missingMatch = missingByLower.get(key);
    if (!upgradeMatch && !missingMatch) {
      // Skip skills that were not part of the student's actual gaps
      continue;
    }

    seenSkills.add(key);

    const canonicalName = upgradeMatch?.skillName ?? missingMatch ?? rawName;
    const actionType: 'Learn' | 'Upgrade' = upgradeMatch ? 'Upgrade' : 'Learn';

    const rawResources = Array.isArray(item.resources)
      ? item.resources
          .filter((r): r is string => typeof r === 'string')
          .map(cleanResourceLabel)
          .filter(Boolean)
      : [];

    const resources = Array.from(new Set(rawResources)).slice(0, 3);
    while (resources.length < 2) {
      const defaults = ['Official Documentation', 'freeCodeCamp', 'NPTEL'];
      const nextDefault = defaults.find((d) => !resources.includes(d));
      if (!nextDefault) break;
      resources.push(nextDefault);
    }

    const whyFallback =
      actionType === 'Upgrade'
        ? `${canonicalName} at ${upgradeMatch?.requiredLevel ?? 'Intermediate'} level is essential for day-to-day ${input.roleTitle} deliverables.`
        : `${canonicalName} is a core requirement for building production-ready ${input.roleTitle} solutions.`;

    const whyItMatters =
      typeof item.whyItMatters === 'string'
        ? ensureOneSentence(item.whyItMatters, whyFallback)
        : whyFallback;

    const estimatedTime =
      typeof item.estimatedTime === 'string' && item.estimatedTime.trim()
        ? item.estimatedTime.trim()
        : actionType === 'Upgrade'
        ? '1 week'
        : '2 weeks';

    const miniProject =
      typeof item.miniProject === 'string' && item.miniProject.trim()
        ? item.miniProject.trim()
        : `Build a focused ${canonicalName} module demonstrating core workflows for a ${input.roleTitle} portfolio.`;

    normalizedSteps.push({
      order: normalizedSteps.length + 1,
      skillName: canonicalName,
      actionType,
      currentLevel: upgradeMatch?.currentLevel,
      requiredLevel: upgradeMatch?.requiredLevel,
      whyItMatters,
      estimatedTime,
      resources,
      miniProject,
    });
  }

  // Ensure any remaining gap skills not returned by the model are appended cleanly
  for (const name of input.missingSkillNames) {
    if (seenSkills.has(name.toLowerCase())) continue;
    seenSkills.add(name.toLowerCase());
    normalizedSteps.push({
      order: normalizedSteps.length + 1,
      skillName: name,
      actionType: 'Learn',
      whyItMatters: `${name} is a core requirement for building production-ready ${input.roleTitle} solutions.`,
      estimatedTime: '2 weeks',
      resources: ['Official Documentation', 'freeCodeCamp', 'NPTEL'],
      miniProject: `Create a small hands-on ${name} project tailored to ${input.roleTitle} tasks.`,
    });
  }

  for (const up of input.upgradeSkills) {
    if (seenSkills.has(up.skillName.toLowerCase())) continue;
    seenSkills.add(up.skillName.toLowerCase());
    normalizedSteps.push({
      order: normalizedSteps.length + 1,
      skillName: up.skillName,
      actionType: 'Upgrade',
      currentLevel: up.currentLevel,
      requiredLevel: up.requiredLevel,
      whyItMatters: `Advancing ${up.skillName} from ${up.currentLevel} to ${up.requiredLevel} strengthens your ${input.roleTitle} readiness.`,
      estimatedTime: '1 week',
      resources: ['Official Documentation', 'NPTEL'],
      miniProject: `Refactor or extend an existing project using ${up.requiredLevel}-level ${up.skillName} patterns.`,
    });
  }

  const totalEstimatedTime =
    typeof raw.totalEstimatedTime === 'string' && raw.totalEstimatedTime.trim()
      ? raw.totalEstimatedTime.trim()
      : `${normalizedSteps.length * 2} weeks`;

  return {
    roleId: input.roleId,
    roleTitle: input.roleTitle,
    totalEstimatedTime,
    totalSteps: normalizedSteps.length,
    steps: normalizedSteps,
    updatedAt: new Date().toISOString(),
  };
}

export function buildFallbackLearningPath(input: LearningPathGapInput): SavedLearningPath {
  const steps: LearningPathStep[] = [];

  for (const up of input.upgradeSkills) {
    steps.push({
      order: steps.length + 1,
      skillName: up.skillName,
      actionType: 'Upgrade',
      currentLevel: up.currentLevel,
      requiredLevel: up.requiredLevel,
      whyItMatters: `Strengthen ${up.skillName} from ${up.currentLevel} to ${up.requiredLevel} to meet ${input.roleTitle} expectations.`,
      estimatedTime: '1 week',
      resources: ['Official Documentation', 'NPTEL'],
      miniProject: `Complete a focused practice exercise applying ${up.requiredLevel}-level ${up.skillName}.`,
    });
  }

  for (const name of input.missingSkillNames) {
    steps.push({
      order: steps.length + 1,
      skillName: name,
      actionType: 'Learn',
      whyItMatters: `${name} is required for the ${input.roleTitle} target role.`,
      estimatedTime: '2 weeks',
      resources: ['Official Documentation', 'freeCodeCamp'],
      miniProject: `Build a starter mini-project using ${name} fundamentals.`,
    });
  }

  const totalWeeks = input.upgradeSkills.length * 1 + input.missingSkillNames.length * 2;
  return {
    roleId: input.roleId,
    roleTitle: input.roleTitle,
    totalEstimatedTime: totalWeeks === 1 ? '1 week' : `${totalWeeks} weeks`,
    totalSteps: steps.length,
    steps,
    updatedAt: new Date().toISOString(),
  };
}
