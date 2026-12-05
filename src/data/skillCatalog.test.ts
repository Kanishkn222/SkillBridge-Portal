import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_ROLES, CATALOG_SKILLS } from './skillCatalog';

test('CATALOG_SKILLS has 200+ unique skills and includes all requested categories', () => {
  assert.ok(CATALOG_SKILLS.length >= 200, `Expected 200+ skills, got ${CATALOG_SKILLS.length}`);

  const seen = new Set<string>();
  for (const s of CATALOG_SKILLS) {
    assert.ok(!seen.has(s.name), `Duplicate skill name: ${s.name}`);
    seen.add(s.name);
  }

  const requiredCategories = [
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
  ];

  const presentCategories = new Set(CATALOG_SKILLS.map((s) => s.category));
  for (const cat of requiredCategories) {
    assert.ok(presentCategories.has(cat), `Missing category: ${cat}`);
  }
});

test('CATALOG_ROLES has all 18 roles, each with 8-10 valid skills from CATALOG_SKILLS', () => {
  assert.equal(CATALOG_ROLES.length, 18);
  const skillNames = new Set(CATALOG_SKILLS.map((s) => s.name));
  const roleTitles = new Set<string>();

  for (const role of CATALOG_ROLES) {
    assert.ok(!roleTitles.has(role.title), `Duplicate role: ${role.title}`);
    roleTitles.add(role.title);
    assert.ok(
      role.requiredSkills.length >= 8 && role.requiredSkills.length <= 10,
      `Role ${role.title} must have 8-10 required skills, got ${role.requiredSkills.length}`
    );
    for (const sk of role.requiredSkills) {
      assert.ok(skillNames.has(sk), `Role ${role.title} references unknown skill: ${sk}`);
    }
  }
});
