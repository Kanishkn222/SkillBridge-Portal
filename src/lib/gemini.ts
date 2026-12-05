import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { SkillProficiency } from '../types.ts';
import {
  normalizeLearningPathResponse,
  type RawGeminiLearningPath,
} from '../utils/learningPath.ts';
import type { SavedLearningPath } from '../types.ts';

let geminiClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;

export function getGeminiKeyStatus(): { configured: boolean; reason?: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    return {
      configured: false,
      reason: 'GEMINI_API_KEY is missing from the server environment.',
    };
  }
  if (apiKey === 'MY_GEMINI_API_KEY' || apiKey.startsWith('YOUR_') || apiKey.length < 10) {
    return {
      configured: false,
      reason: 'GEMINI_API_KEY is misconfigured or still set to a placeholder value.',
    };
  }
  return { configured: true };
}

function getGeminiClient(): GoogleGenAI {
  const status = getGeminiKeyStatus();
  if (!status.configured) {
    throw new Error(status.reason || 'GEMINI_API_KEY is missing or misconfigured.');
  }
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  if (!geminiClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

export interface GenerateLearningPathParams {
  roleId: number;
  roleTitle: string;
  roleDescription: string;
  missingSkillNames: string[];
  upgradeSkills: Array<{
    skillName: string;
    currentLevel: SkillProficiency;
    requiredLevel: SkillProficiency;
  }>;
  existingSkills: Array<{
    skillName: string;
    proficiency: SkillProficiency;
  }>;
}

function isRetryableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('network') ||
    msg.includes('econnreset')
  );
}

export async function generateLearningPathWithGemini(
  params: GenerateLearningPathParams
): Promise<SavedLearningPath> {
  const ai = getGeminiClient();

  const promptPayload = {
    targetRole: params.roleTitle,
    roleDescription: params.roleDescription,
    missingSkills: params.missingSkillNames,
    skillsBelowRequiredLevel: params.upgradeSkills.map((s) => ({
      skill: s.skillName,
      currentLevel: s.currentLevel,
      requiredLevel: s.requiredLevel,
    })),
    existingSkills: params.existingSkills.map((s) => ({
      skill: s.skillName,
      proficiency: s.proficiency,
    })),
  };

  const systemInstruction = [
    'You are an expert technical career mentor for university engineering students.',
    'Generate a structured, practical learning roadmap covering ONLY the student’s missing skills and skills below the required level.',
    'Order the steps strictly so foundational prerequisites come first (for example: HTML & CSS before JavaScript/React, or SQL before Data Visualization, or Python/Statistics before Machine Learning).',
    'For each step:',
    '- Use actionType "Learn" for missing skills and "Upgrade" for skills below the required level.',
    '- Write whyItMatters as exactly ONE clear sentence tailored to the target role.',
    '- Provide a realistic estimatedTime string such as "1 week" or "2 weeks".',
    '- Provide 2 to 3 learning resources using ONLY trusted platform or official documentation names (such as "Official Documentation", "MDN Web Docs", "freeCodeCamp", "NPTEL", "Coursera", "GeeksforGeeks", "Kaggle Learn"). Never invent or include URLs.',
    '- Provide one specific miniProject idea that proves proficiency in that skill.',
    'Ensure totalEstimatedTime summarizes the combined timeline realistically.',
  ].join(' ');

  const contents = `Create a prerequisite-ordered learning roadmap for this student profile:\n${JSON.stringify(
    promptPayload,
    null,
    2
  )}`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      totalEstimatedTime: {
        type: Type.STRING,
        description: 'Total estimated time across the roadmap, e.g. "6 weeks".',
      },
      steps: {
        type: Type.ARRAY,
        description: 'Ordered learning steps with prerequisites first.',
        items: {
          type: Type.OBJECT,
          properties: {
            skillName: {
              type: Type.STRING,
              description: 'Exact skill name from missingSkills or skillsBelowRequiredLevel.',
            },
            actionType: {
              type: Type.STRING,
              description: '"Learn" if missing, or "Upgrade" if below required level.',
            },
            whyItMatters: {
              type: Type.STRING,
              description: 'One sentence explaining why this skill matters for the target role.',
            },
            estimatedTime: {
              type: Type.STRING,
              description: 'Estimated time to learn or upgrade, e.g. "2 weeks".',
            },
            resources: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '2-3 trusted platform or official documentation names only (never URLs).',
            },
            miniProject: {
              type: Type.STRING,
              description: 'One concrete mini-project idea to prove the skill.',
            },
          },
          required: [
            'skillName',
            'actionType',
            'whyItMatters',
            'estimatedTime',
            'resources',
            'miniProject',
          ],
        },
      },
    },
    required: ['totalEstimatedTime', 'steps'],
  };

  const attemptModels = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: undefined },
  ];

  let lastError: unknown;
  for (let attempt = 0; attempt < attemptModels.length; attempt += 1) {
    const candidate = attemptModels[attempt];
    try {
      console.log('[learning-path][gemini] Sending request:', {
        attempt: attempt + 1,
        model: candidate.model,
        targetRole: params.roleTitle,
        missingSkills: params.missingSkillNames,
        upgradeSkills: params.upgradeSkills.map((s) => `${s.skillName} (${s.currentLevel}->${s.requiredLevel})`),
      });

      const response = await ai.models.generateContent({
        model: candidate.model,
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          ...(candidate.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: candidate.thinkingLevel } }
            : {}),
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Empty response received from Gemini API.');
      }

      const parsed = JSON.parse(rawText) as RawGeminiLearningPath;
      const normalized = normalizeLearningPathResponse(parsed, {
        roleId: params.roleId,
        roleTitle: params.roleTitle,
        missingSkillNames: params.missingSkillNames,
        upgradeSkills: params.upgradeSkills,
      });

      console.log('[learning-path][gemini] Response parsed successfully:', {
        model: candidate.model,
        responseChars: rawText.length,
        totalEstimatedTime: normalized.totalEstimatedTime,
        totalSteps: normalized.totalSteps,
      });

      return normalized;
    } catch (err) {
      lastError = err;
      console.error('[learning-path][gemini] Attempt failed:', {
        attempt: attempt + 1,
        model: candidate.model,
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempt < attemptModels.length - 1 && isRetryableError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
        continue;
      }
      break;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to generate AI learning path.');
}
