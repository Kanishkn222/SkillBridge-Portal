import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSkillMatch,
  rankApplicantsByMatch,
  computeSkillGapHeatmap,
  filterApplicants,
  type ProficiencyLevel,
} from './skillMatching';

test('calculateSkillMatch computes exact percentage, matched, and missing skills', () => {
  const result = calculateSkillMatch([1, 2, 5], [1, 2, 3, 4]);
  assert.equal(result.matchPercentage, 50);
  assert.deepEqual(result.matchedSkillIds, [1, 2]);
  assert.deepEqual(result.missingSkillIds, [3, 4]);
  assert.equal(result.matchedCount, 2);
  assert.equal(result.totalRequired, 4);
});

test('calculateSkillMatch respects minimum required proficiency when provided', () => {
  const result = calculateSkillMatch([1, 2, 3], [1, 2, 3, 4], {
    studentProficiencies: { 1: 'Beginner', 2: 'Advanced', 3: 'Intermediate' },
    requiredProficiencies: {
      '1': 'Intermediate',
      '2': 'Intermediate',
      '3': 'Advanced',
      '4': 'Beginner',
    },
  });
  assert.equal(result.matchPercentage, 25);
  assert.deepEqual(result.matchedSkillIds, [2]);
  assert.deepEqual(result.missingSkillIds, [1, 3, 4]);
  assert.deepEqual(result.unacquiredSkillIds, [4]);
  assert.deepEqual(result.needsUpgradeSkills, [
    { skillId: 1, currentLevel: 'Beginner', requiredLevel: 'Intermediate' },
    { skillId: 3, currentLevel: 'Intermediate', requiredLevel: 'Advanced' },
  ]);
  assert.equal(result.matchedCount, 1);
  assert.equal(result.totalRequired, 4);
});

test('calculateSkillMatch matches skills whose proficiency equals required level', () => {
  const result = calculateSkillMatch([1, 2], [1, 2], {
    studentProficiencies: { 1: 'Beginner', 2: 'Intermediate' },
    requiredProficiencies: { '1': 'Beginner', '2': 'Intermediate' },
  });
  assert.equal(result.matchPercentage, 100);
  assert.deepEqual(result.matchedSkillIds, [1, 2]);
  assert.deepEqual(result.needsUpgradeSkills, []);
  assert.deepEqual(result.unacquiredSkillIds, []);
});

test('calculateSkillMatch deduplicates duplicate IDs and handles empty required skills', () => {
  const emptyReq = calculateSkillMatch([1, 2], []);
  assert.equal(emptyReq.matchPercentage, 100);
  assert.equal(emptyReq.totalRequired, 0);

  const duped = calculateSkillMatch([1, 1, 3], [1, 2, 2, 3]);
  assert.equal(duped.matchPercentage, 67);
  assert.deepEqual(duped.matchedSkillIds, [1, 3]);
  assert.deepEqual(duped.missingSkillIds, [2]);
});

test('rankApplicantsByMatch sorts descending by matchPercentage then proficiencyScore', () => {
  const applicants: Array<{
    id: string;
    studentSkillIds: number[];
    proficiencyMap: Record<number, ProficiencyLevel>;
    appliedAt: string;
  }> = [
    {
      id: 'c1',
      studentSkillIds: [1, 2],
      proficiencyMap: { 1: 'Beginner', 2: 'Beginner' },
      appliedAt: '2026-11-01T10:00:00Z',
    },
    {
      id: 'c2',
      studentSkillIds: [1, 2, 3, 4],
      proficiencyMap: { 1: 'Intermediate', 2: 'Intermediate', 3: 'Intermediate', 4: 'Intermediate' },
      appliedAt: '2026-11-02T10:00:00Z',
    },
    {
      id: 'c3',
      studentSkillIds: [1, 2],
      proficiencyMap: { 1: 'Advanced', 2: 'Advanced' },
      appliedAt: '2026-11-03T10:00:00Z',
    },
  ];

  const ranked = rankApplicantsByMatch(applicants, [1, 2, 3, 4]);
  assert.deepEqual(
    ranked.map((r) => r.id),
    ['c2', 'c3', 'c1']
  );
  assert.equal(ranked[0].matchPercentage, 100);
  assert.equal(ranked[1].matchPercentage, 50);
  assert.equal(ranked[1].proficiencyScore, 6);
  assert.equal(ranked[2].proficiencyScore, 2);
});

test('computeSkillGapHeatmap aggregates and sorts missing skills across target roles', () => {
  const students = [
    { id: 1, targetRoleId: 10, skillIds: [1] },
    { id: 2, targetRoleId: 10, skillIds: [1, 2] },
    { id: 3, targetRoleId: 20, skillIds: [2] },
    { id: 4, targetRoleId: null, skillIds: [1] },
  ];
  const roles = {
    10: [1, 2, 3],
    20: [2, 3],
  };
  const skills = {
    1: { id: 1, name: 'React', category: 'Frontend' },
    2: { id: 2, name: 'TypeScript', category: 'Frontend' },
    3: { id: 3, name: 'PostgreSQL', category: 'Backend' },
  };

  const heatmap = computeSkillGapHeatmap(students, roles, skills);
  assert.equal(heatmap.length, 2);
  assert.equal(heatmap[0].skillName, 'PostgreSQL');
  assert.equal(heatmap[0].missingCount, 3);
  assert.equal(heatmap[0].affectedPercentage, 100);
  assert.equal(heatmap[1].skillName, 'TypeScript');
  assert.equal(heatmap[1].missingCount, 1);
  assert.equal(heatmap[1].affectedPercentage, 33);
});

test('filterApplicants filters by minimum match %, branch, and academic year', () => {
  const rows = [
    { id: 1, matchPercentage: 85, branch: 'Computer Science', year: 4 },
    { id: 2, matchPercentage: 60, branch: 'Data Science', year: 3 },
    { id: 3, matchPercentage: 40, branch: 'Computer Science', year: 4 },
  ];
  assert.deepEqual(
    filterApplicants(rows, { minMatch: 50, branch: 'Computer Science', year: '4' }).map((r) => r.id),
    [1]
  );
  assert.deepEqual(
    filterApplicants(rows, { minMatch: 50, branch: 'All', year: 'All' }).map((r) => r.id),
    [1, 2]
  );
});
