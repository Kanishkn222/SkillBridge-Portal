import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export type UserRole = 'student' | 'admin' | 'recruiter';
export type SkillProficiency = 'Beginner' | 'Intermediate' | 'Advanced';
export type ApplicationStatus = 'Applied' | 'Shortlisted' | 'Selected' | 'Rejected';
export type PlacementStatus = 'Seeking' | 'Internship' | 'Placed';
export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';
export type JobStatus = 'Draft' | 'Open' | 'Closed';

export interface StudentProject {
  title: string;
  description: string;
  techStack: string;
  link?: string;
}

export interface StudentCertification {
  name: string;
  issuer: string;
  year: string;
}

export interface LearningPathStep {
  order: number;
  skillName: string;
  actionType: 'Learn' | 'Upgrade';
  currentLevel?: SkillProficiency;
  requiredLevel?: SkillProficiency;
  whyItMatters: string;
  estimatedTime: string;
  resources: string[];
  miniProject: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').$type<UserRole>().notNull().default('student'),
  passwordHash: text('password_hash'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  title: text('title').notNull().unique(),
  description: text('description').notNull(),
  avgSalary: text('avg_salary').notNull(),
});

export const skills = pgTable('skills', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  category: text('category').notNull(),
});

export const roleSkills = pgTable(
  'role_skills',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    skillId: integer('skill_id')
      .references(() => skills.id, { onDelete: 'cascade' })
      .notNull(),
    importance: text('importance').notNull().default('Required'),
  },
  (table) => [uniqueIndex('role_skills_role_skill_idx').on(table.roleId, table.skillId)]
);

export const studentProfiles = pgTable('student_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  college: text('college').notNull().default('National Institute of Technology'),
  branch: text('branch').notNull().default('Computer Science'),
  year: integer('year').notNull().default(3),
  cgpa: text('cgpa').notNull().default('8.5'),
  targetRoleId: integer('target_role_id').references(() => roles.id, { onDelete: 'set null' }),
  projects: jsonb('projects').$type<StudentProject[]>().notNull().default([]),
  certifications: jsonb('certifications').$type<StudentCertification[]>().notNull().default([]),
  resumeName: text('resume_name'),
  resumeDataUrl: text('resume_data_url'),
  isVerified: boolean('is_verified').notNull().default(false),
  placementStatus: text('placement_status').$type<PlacementStatus>().notNull().default('Seeking'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studentSkills = pgTable(
  'student_skills',
  {
    id: serial('id').primaryKey(),
    studentProfileId: integer('student_profile_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    skillId: integer('skill_id')
      .references(() => skills.id, { onDelete: 'cascade' })
      .notNull(),
    proficiency: text('proficiency').$type<SkillProficiency>().notNull().default('Intermediate'),
  },
  (table) => [uniqueIndex('student_skills_profile_skill_idx').on(table.studentProfileId, table.skillId)]
);

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  recruiterUserId: integer('recruiter_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  name: text('name').notNull(),
  industry: text('industry').notNull(),
  website: text('website').notNull().default(''),
  location: text('location').notNull(),
  description: text('description').notNull(),
  size: text('size').notNull().default('250-500 employees'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const jobPostings = pgTable('job_postings', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  roleId: integer('role_id').references(() => roles.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  type: text('type').notNull().default('Internship'),
  description: text('description').notNull(),
  requiredSkillIds: jsonb('required_skill_ids').$type<number[]>().notNull().default([]),
  requiredSkillProficiencies: jsonb('required_skill_proficiencies')
    .$type<Record<string, SkillProficiency>>()
    .notNull()
    .default({}),
  stipend: text('stipend').notNull(),
  stipendAmount: integer('stipend_amount'),
  duration: text('duration').notNull(),
  location: text('location').notNull(),
  workMode: text('work_mode').$type<WorkMode>().notNull().default('Hybrid'),
  deadline: text('deadline').notNull(),
  status: text('status').$type<JobStatus>().notNull().default('Open'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const applications = pgTable(
  'applications',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id')
      .references(() => jobPostings.id, { onDelete: 'cascade' })
      .notNull(),
    studentProfileId: integer('student_profile_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').$type<ApplicationStatus>().notNull().default('Applied'),
    coverNote: text('cover_note').notNull().default(''),
    appliedAt: timestamp('applied_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('applications_job_student_idx').on(table.jobId, table.studentProfileId)]
);

export const learningPaths = pgTable(
  'learning_paths',
  {
    id: serial('id').primaryKey(),
    studentProfileId: integer('student_profile_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    totalEstimatedTime: text('total_estimated_time').notNull(),
    steps: jsonb('steps').$type<LearningPathStep[]>().notNull().default([]),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('learning_paths_profile_role_idx').on(table.studentProfileId, table.roleId)]
);

export const usersRelations = relations(users, ({ one }) => ({
  studentProfile: one(studentProfiles, {
    fields: [users.id],
    references: [studentProfiles.userId],
  }),
  company: one(companies, {
    fields: [users.id],
    references: [companies.recruiterUserId],
  }),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
  roleSkills: many(roleSkills),
}));

export const skillsRelations = relations(skills, ({ many }) => ({
  roleSkills: many(roleSkills),
  studentSkills: many(studentSkills),
}));

export const roleSkillsRelations = relations(roleSkills, ({ one }) => ({
  role: one(roles, {
    fields: [roleSkills.roleId],
    references: [roles.id],
  }),
  skill: one(skills, {
    fields: [roleSkills.skillId],
    references: [skills.id],
  }),
}));

export const studentProfilesRelations = relations(studentProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [studentProfiles.userId],
    references: [users.id],
  }),
  targetRole: one(roles, {
    fields: [studentProfiles.targetRoleId],
    references: [roles.id],
  }),
  skills: many(studentSkills),
  applications: many(applications),
  learningPaths: many(learningPaths),
}));

export const studentSkillsRelations = relations(studentSkills, ({ one }) => ({
  studentProfile: one(studentProfiles, {
    fields: [studentSkills.studentProfileId],
    references: [studentProfiles.id],
  }),
  skill: one(skills, {
    fields: [studentSkills.skillId],
    references: [skills.id],
  }),
}));

export const companiesRelations = relations(companies, ({ one, many }) => ({
  recruiter: one(users, {
    fields: [companies.recruiterUserId],
    references: [users.id],
  }),
  jobPostings: many(jobPostings),
}));

export const jobPostingsRelations = relations(jobPostings, ({ one, many }) => ({
  company: one(companies, {
    fields: [jobPostings.companyId],
    references: [companies.id],
  }),
  role: one(roles, {
    fields: [jobPostings.roleId],
    references: [roles.id],
  }),
  applications: many(applications),
}));

export const applicationsRelations = relations(applications, ({ one }) => ({
  job: one(jobPostings, {
    fields: [applications.jobId],
    references: [jobPostings.id],
  }),
  studentProfile: one(studentProfiles, {
    fields: [applications.studentProfileId],
    references: [studentProfiles.id],
  }),
}));

export const learningPathsRelations = relations(learningPaths, ({ one }) => ({
  studentProfile: one(studentProfiles, {
    fields: [learningPaths.studentProfileId],
    references: [studentProfiles.id],
  }),
  role: one(roles, {
    fields: [learningPaths.roleId],
    references: [roles.id],
  }),
}));
