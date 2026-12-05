import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackLearningPath,
  normalizeLearningPathResponse,
} from './learningPath';

test('normalizeLearningPathResponse preserves prerequisite order, enforces Learn vs Upgrade, strips URLs, and keeps one sentence', () => {
  const normalized = normalizeLearningPathResponse(
    {
      totalEstimatedTime: '5 weeks',
      steps: [
        {
          skillName: 'HTML',
          actionType: 'Upgrade', // intentionally wrong from model; should normalize to Learn
          whyItMatters:
            'Semantic HTML structures accessible web interfaces for users and search engines. More extra text here.',
          estimatedTime: '1 week',
          resources: ['MDN Web Docs (https://developer.mozilla.org)', 'freeCodeCamp'],
          miniProject: 'Build a semantic multi-section portfolio page.',
        },
        {
          skillName: 'Tailwind CSS',
          actionType: 'Learn', // intentionally wrong from model; should normalize to Upgrade
          whyItMatters: 'Utility-first styling speeds up responsive UI development.',
          estimatedTime: '1 week',
          resources: ['Official Tailwind CSS Docs', 'Scrimba'],
          miniProject: 'Style a responsive analytics dashboard layout.',
        },
        {
          skillName: 'Rust', // not in gaps; should be filtered out
          actionType: 'Learn',
          whyItMatters: 'Unrelated skill.',
          estimatedTime: '3 weeks',
          resources: ['Rust Book'],
          miniProject: 'CLI tool.',
        },
      ],
    },
    {
      roleId: 1,
      roleTitle: 'Web Developer',
      missingSkillNames: ['HTML', 'CSS'],
      upgradeSkills: [
        {
          skillName: 'Tailwind CSS',
          currentLevel: 'Beginner',
          requiredLevel: 'Intermediate',
        },
      ],
    }
  );

  assert.equal(normalized.totalEstimatedTime, '5 weeks');
  assert.equal(normalized.totalSteps, 3);
  assert.equal(normalized.steps[0].skillName, 'HTML');
  assert.equal(normalized.steps[0].actionType, 'Learn');
  assert.equal(
    normalized.steps[0].whyItMatters,
    'Semantic HTML structures accessible web interfaces for users and search engines.'
  );
  assert.deepEqual(normalized.steps[0].resources, ['MDN Web Docs', 'freeCodeCamp']);

  assert.equal(normalized.steps[1].skillName, 'Tailwind CSS');
  assert.equal(normalized.steps[1].actionType, 'Upgrade');
  assert.equal(normalized.steps[1].currentLevel, 'Beginner');
  assert.equal(normalized.steps[1].requiredLevel, 'Intermediate');

  // Remaining missing skill 'CSS' appended cleanly
  assert.equal(normalized.steps[2].skillName, 'CSS');
  assert.equal(normalized.steps[2].actionType, 'Learn');
  assert.equal(normalized.steps[2].order, 3);
});

test('buildFallbackLearningPath lists upgrade and missing skills with clean summary', () => {
  const fallback = buildFallbackLearningPath({
    roleId: 2,
    roleTitle: 'Data Analyst',
    missingSkillNames: ['SQL', 'Data Visualization'],
    upgradeSkills: [
      {
        skillName: 'Excel',
        currentLevel: 'Beginner',
        requiredLevel: 'Intermediate',
      },
    ],
  });

  assert.equal(fallback.totalSteps, 3);
  assert.equal(fallback.totalEstimatedTime, '5 weeks');
  assert.equal(fallback.steps[0].actionType, 'Upgrade');
  assert.equal(fallback.steps[1].actionType, 'Learn');
  assert.equal(fallback.steps[2].skillName, 'Data Visualization');
});
