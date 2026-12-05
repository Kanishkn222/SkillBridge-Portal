import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { eq, desc, and } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  applications,
  companies,
  jobPostings,
  learningPaths,
  roles,
  roleSkills,
  skills,
  studentProfiles,
  studentSkills,
  users,
  type ApplicationStatus,
  type JobStatus,
  type PlacementStatus,
  type SkillProficiency,
  type StudentCertification,
  type StudentProject,
  type UserRole,
  type WorkMode,
} from './src/db/schema.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/auth-crypto.ts';
import { generateLearningPathWithGemini, getGeminiKeyStatus } from './src/lib/gemini.ts';

const geminiKeyStatus = getGeminiKeyStatus();
console.log('[startup] Gemini API key status:', geminiKeyStatus.configured ? 'configured' : geminiKeyStatus.reason);
import {
  requireAuth,
  requireRole,
  type AuthenticatedUser,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { formatCompensationINR, parseINRAmount } from './src/utils/currency.ts';
import {
  calculateSkillMatch,
  computeSkillGapHeatmap,
  rankApplicantsByMatch,
} from './src/utils/skillMatching.ts';

const PORT = Number(process.env.PORT || 3000);
const VALID_ROLES: UserRole[] = ['student', 'admin', 'recruiter'];
const VALID_PROFICIENCIES: SkillProficiency[] = ['Beginner', 'Intermediate', 'Advanced'];
const VALID_APP_STATUSES: ApplicationStatus[] = ['Applied', 'Shortlisted', 'Selected', 'Rejected'];
const VALID_PLACEMENT_STATUSES: PlacementStatus[] = ['Seeking', 'Internship', 'Placed'];
const VALID_WORK_MODES: WorkMode[] = ['Remote', 'Hybrid', 'On-site'];
const VALID_JOB_STATUSES: JobStatus[] = ['Draft', 'Open', 'Closed'];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function getCatalogData() {
  const [allSkills, allRoles, allRoleSkills] = await Promise.all([
    db.select().from(skills).orderBy(skills.category, skills.name),
    db.select().from(roles).orderBy(roles.title),
    db.select().from(roleSkills),
  ]);

  const roleSkillsMap = new Map<number, number[]>();
  const roleProficienciesMap = new Map<number, Record<string, SkillProficiency>>();
  for (const rs of allRoleSkills) {
    const list = roleSkillsMap.get(rs.roleId) ?? [];
    list.push(rs.skillId);
    roleSkillsMap.set(rs.roleId, list);

    const profs = roleProficienciesMap.get(rs.roleId) ?? {};
    profs[String(rs.skillId)] = VALID_PROFICIENCIES.includes(rs.importance as SkillProficiency)
      ? (rs.importance as SkillProficiency)
      : 'Intermediate';
    roleProficienciesMap.set(rs.roleId, profs);
  }

  return {
    skills: allSkills,
    roles: allRoles.map((r) => ({
      ...r,
      requiredSkillIds: roleSkillsMap.get(r.id) ?? [],
      requiredSkillProficiencies: roleProficienciesMap.get(r.id) ?? {},
    })),
  };
}

async function ensureRoleProfile(
  userId: number,
  role: UserRole,
  userName: string,
  extras?: {
    college?: string;
    branch?: string;
    year?: number;
    companyName?: string;
    industry?: string;
    location?: string;
  }
) {
  if (role === 'student') {
    const existing = await db
      .select()
      .from(studentProfiles)
      .where(eq(studentProfiles.userId, userId))
      .limit(1);
    if (existing.length === 0) {
      const firstRole = await db.select({ id: roles.id }).from(roles).limit(1);
      await db.insert(studentProfiles).values({
        userId,
        college: extras?.college?.trim() || 'National Institute of Technology',
        branch: extras?.branch?.trim() || 'Computer Science',
        year: Number.isFinite(extras?.year) ? Math.min(4, Math.max(1, Number(extras?.year))) : 3,
        cgpa: '8.5',
        targetRoleId: firstRole[0]?.id ?? null,
        projects: [],
        certifications: [],
        isVerified: false,
        placementStatus: 'Seeking',
      });
    }
  } else if (role === 'recruiter') {
    const existing = await db
      .select()
      .from(companies)
      .where(eq(companies.recruiterUserId, userId))
      .limit(1);
    if (existing.length === 0) {
      await db.insert(companies).values({
        recruiterUserId: userId,
        name: extras?.companyName?.trim() || `${userName.split(' ')[0]} Tech Labs`,
        industry: extras?.industry?.trim() || 'Software & Cloud Services',
        location: extras?.location?.trim() || 'Remote / Hybrid',
        description: 'Industry partner hiring campus engineering talent via SkillBridge.',
        website: '',
        size: '50-200 employees',
      });
    }
  }
}

async function resolveRecruiterCompany(authUser: AuthenticatedUser) {
  if (authUser.demoCompanyId) {
    const demoRows = await db
      .select()
      .from(companies)
      .where(eq(companies.id, authUser.demoCompanyId))
      .limit(1);
    if (demoRows.length > 0) {
      return demoRows[0];
    }
  }

  await ensureRoleProfile(authUser.id, 'recruiter', authUser.name);
  const ownedRows = await db
    .select()
    .from(companies)
    .where(eq(companies.recruiterUserId, authUser.id))
    .limit(1);
  return ownedRows[0] ?? null;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Lazy seed middleware on /api routes (no top-level startup DB probe)
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureSeeded();
      next();
    } catch (error) {
      console.error('Database initialization error:', error);
      res.status(503).json({ error: 'Database service unavailable. Please retry shortly.' });
    }
  });

  // --- AUTH ROUTES ---
  app.post('/api/auth/signup', async (req, res) => {
    try {
      const { name, email, password, role, college, branch, year, companyName, industry, location } =
        req.body ?? {};

      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
        return;
      }
      if (typeof email !== 'string' || !isValidEmail(email.trim())) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }
      if (!VALID_ROLES.includes(role)) {
        res.status(400).json({ error: 'Please choose a valid role (student, admin, or recruiter).' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const uid = `local_${crypto.randomUUID()}`;
      const passwordHash = hashPassword(password);

      const inserted = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          name: name.trim(),
          role,
          passwordHash,
        })
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          name: users.name,
          role: users.role,
        });

      const createdUser = inserted[0];
      await ensureRoleProfile(createdUser.id, createdUser.role, createdUser.name, {
        college,
        branch,
        year,
        companyName,
        industry,
        location,
      });

      const token = signSessionToken({
        userId: createdUser.id,
        uid: createdUser.uid,
        email: createdUser.email,
        role: createdUser.role,
      });

      res.status(201).json({ token, user: createdUser });
    } catch (error) {
      console.error('Signup failed:', error);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const found = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      if (found.length === 0) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const userRecord = found[0];
      if (!userRecord.passwordHash || !verifyPassword(password, userRecord.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signSessionToken({
        userId: userRecord.id,
        uid: userRecord.uid,
        email: userRecord.email,
        role: userRecord.role,
      });

      res.json({
        token,
        user: {
          id: userRecord.id,
          uid: userRecord.uid,
          email: userRecord.email,
          name: userRecord.name,
          role: userRecord.role,
        },
      });
    } catch (error) {
      console.error('Login failed:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.authUser) {
        res.json({ user: req.authUser });
        return;
      }
      if (!req.firebaseClaims) {
        res.status(401).json({ error: 'Firebase credentials required.' });
        return;
      }

      const requestedRole = req.body?.role;
      const role: UserRole = VALID_ROLES.includes(requestedRole) ? requestedRole : 'student';
      const email = req.firebaseClaims.email.toLowerCase();
      const displayName =
        (typeof req.body?.name === 'string' && req.body.name.trim()) ||
        req.firebaseClaims.name ||
        email.split('@')[0];

      // Upsert by uid or match existing email
      const byEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      let syncedUser;
      if (byEmail.length > 0) {
        const updated = await db
          .update(users)
          .set({ uid: req.firebaseClaims.uid, name: byEmail[0].name || displayName })
          .where(eq(users.id, byEmail[0].id))
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            name: users.name,
            role: users.role,
          });
        syncedUser = updated[0];
      } else {
        const inserted = await db
          .insert(users)
          .values({
            uid: req.firebaseClaims.uid,
            email,
            name: displayName,
            role,
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: { email, name: displayName },
          })
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            name: users.name,
            role: users.role,
          });
        syncedUser = inserted[0];
      }

      await ensureRoleProfile(syncedUser.id, syncedUser.role, syncedUser.name);
      res.json({ user: syncedUser });
    } catch (error) {
      console.error('Firebase sync error:', error);
      res.status(500).json({ error: 'Failed to synchronize user account.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    if (!req.authUser) {
      res.status(404).json({ error: 'Account profile pending setup', needsRegistration: true });
      return;
    }
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/switch-role', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.authUser) {
        res.status(401).json({ error: 'Please sign in before switching roles.' });
        return;
      }

      const targetRole = req.body?.role;
      if (!VALID_ROLES.includes(targetRole)) {
        res.status(400).json({ error: 'Invalid role selected.' });
        return;
      }

      let demoCompanyId: number | undefined;
      if (targetRole === 'student') {
        await ensureRoleProfile(req.authUser.id, 'student', req.authUser.name);
      } else if (targetRole === 'recruiter') {
        const finPulseRows = await db
          .select({ id: companies.id })
          .from(companies)
          .where(eq(companies.name, 'FinPulse Technologies'))
          .limit(1);
        if (finPulseRows.length > 0) {
          demoCompanyId = finPulseRows[0].id;
        } else {
          const fallbackComp = await db.select({ id: companies.id }).from(companies).limit(1);
          demoCompanyId = fallbackComp[0]?.id;
        }
      }

      const token = signSessionToken({
        userId: req.authUser.id,
        uid: req.authUser.uid,
        email: req.authUser.email,
        role: targetRole,
        isDemoMode: true,
        demoCompanyId,
      });

      res.json({
        token,
        user: {
          ...req.authUser,
          role: targetRole,
          isDemoMode: true,
          demoCompanyId,
        },
      });
    } catch (error) {
      console.error('Switch role error:', error);
      res.status(500).json({ error: 'Failed to switch active role.' });
    }
  });

  // --- CATALOG ---
  app.get('/api/catalog', async (_req, res) => {
    try {
      const catalog = await getCatalogData();
      res.json(catalog);
    } catch (error) {
      console.error('Catalog fetch error:', error);
      res.status(500).json({ error: 'Failed to load skill and role catalog.' });
    }
  });

  app.post('/api/skills/custom', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawName = req.body?.name;
      if (typeof rawName !== 'string' || rawName.trim().length < 2 || rawName.trim().length > 60) {
        res.status(400).json({ error: 'Skill name must be between 2 and 60 characters.' });
        return;
      }

      const cleanName = rawName.trim();
      const allSkills = await db.select().from(skills);
      const existing = allSkills.find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        res.json({ skill: existing });
        return;
      }

      const inserted = await db
        .insert(skills)
        .values({ name: cleanName, category: 'Other' })
        .onConflictDoNothing({ target: skills.name })
        .returning();

      if (inserted.length > 0) {
        res.status(201).json({ skill: inserted[0] });
        return;
      }

      const fallback = await db.select().from(skills).where(eq(skills.name, cleanName)).limit(1);
      res.json({ skill: fallback[0] });
    } catch (error) {
      console.error('Create custom skill error:', error);
      res.status(500).json({ error: 'Failed to create custom skill.' });
    }
  });

  // --- STUDENT ROUTES ---
  app.get('/api/student/me', requireAuth, requireRole(['student']), async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      await ensureRoleProfile(userId, 'student', req.authUser!.name);

      const profileRows = await db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, userId))
        .limit(1);

      const profile = profileRows[0];

      const [mySkillsRows, allJobs, allCompanies, myApps, savedPathsRows, allRolesRows] = await Promise.all([
        db
          .select({
            id: studentSkills.id,
            skillId: studentSkills.skillId,
            proficiency: studentSkills.proficiency,
            skillName: skills.name,
            category: skills.category,
          })
          .from(studentSkills)
          .innerJoin(skills, eq(studentSkills.skillId, skills.id))
          .where(eq(studentSkills.studentProfileId, profile.id)),
        db.select().from(jobPostings).orderBy(desc(jobPostings.createdAt)),
        db.select().from(companies),
        db
          .select()
          .from(applications)
          .where(eq(applications.studentProfileId, profile.id))
          .orderBy(desc(applications.appliedAt)),
        db
          .select()
          .from(learningPaths)
          .where(eq(learningPaths.studentProfileId, profile.id))
          .orderBy(desc(learningPaths.updatedAt)),
        db.select({ id: roles.id, title: roles.title }).from(roles),
      ]);

      const roleTitleMap = new Map(allRolesRows.map((r) => [r.id, r.title]));
      const companyMap = new Map(allCompanies.map((c) => [c.id, c]));
      const appByJobId = new Map(myApps.map((a) => [a.jobId, a]));
      const studentSkillIds = mySkillsRows.map((s) => s.skillId);
      const studentProficiencies: Record<number, SkillProficiency> = {};
      for (const sk of mySkillsRows) {
        studentProficiencies[sk.skillId] = sk.proficiency;
      }

      const visibleJobs = allJobs.filter((j) => j.status !== 'Draft');

      const jobsWithMatch = visibleJobs.map((job) => {
        const company = companyMap.get(job.companyId);
        const match = calculateSkillMatch(studentSkillIds, job.requiredSkillIds ?? [], {
          studentProficiencies,
          requiredProficiencies: job.requiredSkillProficiencies ?? {},
        });
        const existingApp = appByJobId.get(job.id);
        return {
          ...job,
          companyName: company?.name ?? 'Partner Company',
          companyIndustry: company?.industry ?? '',
          companyLocation: company?.location ?? job.location,
          matchPercentage: match.matchPercentage,
          matchedSkillIds: match.matchedSkillIds,
          missingSkillIds: match.missingSkillIds,
          applicationStatus: existingApp?.status ?? null,
          appliedAt: existingApp?.appliedAt ?? null,
        };
      });

      const enrichedApplications = myApps.map((appRow) => {
        const job = allJobs.find((j) => j.id === appRow.jobId);
        const company = job ? companyMap.get(job.companyId) : undefined;
        const match = job
          ? calculateSkillMatch(studentSkillIds, job.requiredSkillIds ?? [], {
              studentProficiencies,
              requiredProficiencies: job.requiredSkillProficiencies ?? {},
            })
          : { matchPercentage: 0 };
        return {
          ...appRow,
          jobTitle: job?.title ?? 'Role',
          jobType: job?.type ?? 'Internship',
          stipend: job?.stipend ?? '',
          location: job?.location ?? '',
          companyName: company?.name ?? 'Partner Company',
          matchPercentage: match.matchPercentage,
        };
      });

      const formattedLearningPaths = savedPathsRows.map((lp) => ({
        id: lp.id,
        roleId: lp.roleId,
        roleTitle: roleTitleMap.get(lp.roleId) ?? 'Target Role',
        totalEstimatedTime: lp.totalEstimatedTime,
        totalSteps: lp.steps?.length ?? 0,
        steps: lp.steps ?? [],
        updatedAt: lp.updatedAt.toISOString(),
      }));

      res.json({
        user: req.authUser,
        profile,
        skills: mySkillsRows,
        jobs: jobsWithMatch,
        applications: enrichedApplications,
        learningPaths: formattedLearningPaths,
      });
    } catch (error) {
      console.error('Student dashboard fetch error:', error);
      res.status(500).json({ error: 'Failed to load student workspace.' });
    }
  });

  app.put('/api/student/profile', requireAuth, requireRole(['student']), async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { name, college, branch, year, cgpa, targetRoleId, projects, certifications, placementStatus } =
        req.body ?? {};

      if (typeof name === 'string' && name.trim().length >= 2) {
        await db.update(users).set({ name: name.trim() }).where(eq(users.id, userId));
      }

      const sanitizedProjects: StudentProject[] = Array.isArray(projects)
        ? projects
            .filter((p) => p && typeof p.title === 'string' && p.title.trim())
            .map((p) => ({
              title: String(p.title).trim(),
              description: String(p.description ?? '').trim(),
              techStack: String(p.techStack ?? '').trim(),
              link: p.link ? String(p.link).trim() : undefined,
            }))
        : [];

      const sanitizedCerts: StudentCertification[] = Array.isArray(certifications)
        ? certifications
            .filter((c) => c && typeof c.name === 'string' && c.name.trim())
            .map((c) => ({
              name: String(c.name).trim(),
              issuer: String(c.issuer ?? '').trim(),
              year: String(c.year ?? '').trim(),
            }))
        : [];

      const updateValues: Partial<typeof studentProfiles.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof college === 'string' && college.trim()) updateValues.college = college.trim();
      if (typeof branch === 'string' && branch.trim()) updateValues.branch = branch.trim();
      if (year !== undefined) {
        const yr = Number(year);
        if (Number.isInteger(yr) && yr >= 1 && yr <= 5) updateValues.year = yr;
      }
      if (typeof cgpa === 'string' && cgpa.trim()) updateValues.cgpa = cgpa.trim();
      if (targetRoleId !== undefined) {
        updateValues.targetRoleId = targetRoleId === null ? null : Number(targetRoleId);
      }
      if (Array.isArray(projects)) updateValues.projects = sanitizedProjects;
      if (Array.isArray(certifications)) updateValues.certifications = sanitizedCerts;
      if (VALID_PLACEMENT_STATUSES.includes(placementStatus)) {
        updateValues.placementStatus = placementStatus;
      }

      const updated = await db
        .update(studentProfiles)
        .set(updateValues)
        .where(eq(studentProfiles.userId, userId))
        .returning();

      res.json({ profile: updated[0] });
    } catch (error) {
      console.error('Update student profile error:', error);
      res.status(500).json({ error: 'Failed to update student profile.' });
    }
  });

  app.post('/api/student/resume', requireAuth, requireRole(['student']), async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { resumeName, resumeDataUrl } = req.body ?? {};
      if (typeof resumeName !== 'string' || !resumeName.trim()) {
        res.status(400).json({ error: 'Resume file name is required.' });
        return;
      }
      if (typeof resumeDataUrl !== 'string' || !resumeDataUrl.startsWith('data:')) {
        res.status(400).json({ error: 'Invalid resume file encoding.' });
        return;
      }
      if (resumeDataUrl.length > 3_000_000) {
        res.status(400).json({ error: 'Resume file must be under 2 MB.' });
        return;
      }

      const updated = await db
        .update(studentProfiles)
        .set({
          resumeName: resumeName.trim().slice(0, 120),
          resumeDataUrl,
          updatedAt: new Date(),
        })
        .where(eq(studentProfiles.userId, userId))
        .returning({
          resumeName: studentProfiles.resumeName,
          resumeDataUrl: studentProfiles.resumeDataUrl,
        });

      res.json(updated[0]);
    } catch (error) {
      console.error('Resume upload error:', error);
      res.status(500).json({ error: 'Failed to save resume.' });
    }
  });

  app.post('/api/student/skills', requireAuth, requireRole(['student']), async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { skillId, skillIds, proficiency } = req.body ?? {};
      const idsInput: number[] = Array.isArray(skillIds)
        ? skillIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
        : Number.isInteger(Number(skillId)) && Number(skillId) > 0
        ? [Number(skillId)]
        : [];

      const uniqueIds = Array.from(new Set(idsInput));
      if (uniqueIds.length === 0) {
        res.status(400).json({ error: 'At least one valid skill ID is required.' });
        return;
      }
      const level: SkillProficiency = VALID_PROFICIENCIES.includes(proficiency)
        ? proficiency
        : 'Intermediate';

      const profileRows = await db
        .select({ id: studentProfiles.id })
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, userId))
        .limit(1);
      if (profileRows.length === 0) {
        res.status(404).json({ error: 'Student profile not found.' });
        return;
      }

      const profileId = profileRows[0].id;
      for (const sidItem of uniqueIds) {
        await db
          .insert(studentSkills)
          .values({
            studentProfileId: profileId,
            skillId: sidItem,
            proficiency: level,
          })
          .onConflictDoUpdate({
            target: [studentSkills.studentProfileId, studentSkills.skillId],
            set: { proficiency: level },
          });
      }

      const updatedSkills = await db
        .select({
          id: studentSkills.id,
          skillId: studentSkills.skillId,
          proficiency: studentSkills.proficiency,
          skillName: skills.name,
          category: skills.category,
        })
        .from(studentSkills)
        .innerJoin(skills, eq(studentSkills.skillId, skills.id))
        .where(eq(studentSkills.studentProfileId, profileId));

      res.json({ skills: updatedSkills });
    } catch (error) {
      console.error('Add student skill error:', error);
      res.status(500).json({ error: 'Failed to add skill.' });
    }
  });

  app.delete(
    '/api/student/skills/:skillId',
    requireAuth,
    requireRole(['student']),
    async (req: AuthRequest, res) => {
      try {
        const userId = req.authUser!.id;
        const skillId = Number(req.params.skillId);
        if (!Number.isInteger(skillId)) {
          res.status(400).json({ error: 'Invalid skill ID.' });
          return;
        }

        const profileRows = await db
          .select({ id: studentProfiles.id })
          .from(studentProfiles)
          .where(eq(studentProfiles.userId, userId))
          .limit(1);

        if (profileRows.length === 0) {
          res.status(404).json({ error: 'Student profile not found.' });
          return;
        }

        await db
          .delete(studentSkills)
          .where(
            and(
              eq(studentSkills.studentProfileId, profileRows[0].id),
              eq(studentSkills.skillId, skillId)
            )
          );

        res.json({ success: true });
      } catch (error) {
        console.error('Remove student skill error:', error);
        res.status(500).json({ error: 'Failed to remove skill.' });
      }
    }
  );

  app.post('/api/student/apply', requireAuth, requireRole(['student']), async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { jobId, coverNote } = req.body ?? {};
      const parsedJobId = Number(jobId);
      if (!Number.isInteger(parsedJobId) || parsedJobId <= 0) {
        res.status(400).json({ error: 'Valid job ID is required.' });
        return;
      }

      const [profileRows, jobRows] = await Promise.all([
        db
          .select({ id: studentProfiles.id })
          .from(studentProfiles)
          .where(eq(studentProfiles.userId, userId))
          .limit(1),
        db.select().from(jobPostings).where(eq(jobPostings.id, parsedJobId)).limit(1),
      ]);

      if (profileRows.length === 0) {
        res.status(404).json({ error: 'Student profile not found.' });
        return;
      }
      if (jobRows.length === 0 || jobRows[0].status !== 'Open') {
        res.status(404).json({ error: 'This posting is no longer accepting applications.' });
        return;
      }

      const existing = await db
        .select()
        .from(applications)
        .where(
          and(
            eq(applications.jobId, parsedJobId),
            eq(applications.studentProfileId, profileRows[0].id)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        res.status(409).json({ error: 'You have already applied to this opportunity.' });
        return;
      }

      const inserted = await db
        .insert(applications)
        .values({
          jobId: parsedJobId,
          studentProfileId: profileRows[0].id,
          status: 'Applied',
          coverNote: typeof coverNote === 'string' ? coverNote.trim().slice(0, 600) : '',
        })
        .returning();

      res.status(201).json({ application: inserted[0] });
    } catch (error) {
      console.error('Apply job error:', error);
      res.status(500).json({ error: 'Failed to submit application.' });
    }
  });

  app.post(
    '/api/student/learning-path',
    requireAuth,
    requireRole(['student']),
    async (req: AuthRequest, res) => {
      try {
        const userId = req.authUser!.id;
        await ensureRoleProfile(userId, 'student', req.authUser!.name);

        const profileRows = await db
          .select()
          .from(studentProfiles)
          .where(eq(studentProfiles.userId, userId))
          .limit(1);

        if (profileRows.length === 0) {
          res.status(404).json({ error: 'Student profile not found.' });
          return;
        }

        const profile = profileRows[0];
        const requestedRoleId = req.body?.roleId !== undefined ? Number(req.body.roleId) : profile.targetRoleId;
        console.log('[learning-path] Request received:', {
          userId,
          studentProfileId: profile.id,
          requestedRoleId,
        });

        if (!requestedRoleId || !Number.isInteger(requestedRoleId) || requestedRoleId <= 0) {
          console.warn('[learning-path] Rejected invalid roleId:', { requestedRoleId });
          res.status(400).json({ error: 'Please select a valid target role first.' });
          return;
        }

        const [roleRows, roleSkillRows, studentSkillRows, allSkillRows] = await Promise.all([
          db.select().from(roles).where(eq(roles.id, requestedRoleId)).limit(1),
          db.select().from(roleSkills).where(eq(roleSkills.roleId, requestedRoleId)),
          db
            .select({
              skillId: studentSkills.skillId,
              proficiency: studentSkills.proficiency,
              skillName: skills.name,
            })
            .from(studentSkills)
            .innerJoin(skills, eq(studentSkills.skillId, skills.id))
            .where(eq(studentSkills.studentProfileId, profile.id)),
          db.select({ id: skills.id, name: skills.name }).from(skills),
        ]);

        if (roleRows.length === 0) {
          console.warn('[learning-path] Target role not found:', { requestedRoleId });
          res.status(404).json({ error: 'Target role not found.' });
          return;
        }

        const role = roleRows[0];
        const skillNameById = new Map(allSkillRows.map((s) => [s.id, s.name]));
        const requiredSkillIds = roleSkillRows.map((rs) => rs.skillId);
        const requiredProficiencies: Record<string, SkillProficiency> = {};
        for (const rs of roleSkillRows) {
          requiredProficiencies[String(rs.skillId)] = VALID_PROFICIENCIES.includes(
            rs.importance as SkillProficiency
          )
            ? (rs.importance as SkillProficiency)
            : 'Intermediate';
        }

        const studentProficiencies: Record<number, SkillProficiency> = {};
        for (const sk of studentSkillRows) {
          studentProficiencies[sk.skillId] = sk.proficiency;
        }

        const match = calculateSkillMatch(
          studentSkillRows.map((s) => s.skillId),
          requiredSkillIds,
          { studentProficiencies, requiredProficiencies }
        );

        const missingSkillNames = match.unacquiredSkillIds
          .map((id) => skillNameById.get(id))
          .filter((n): n is string => Boolean(n));

        const upgradeSkills = match.needsUpgradeSkills
          .map((item) => {
            const skillName = skillNameById.get(item.skillId);
            if (!skillName) return null;
            return {
              skillName,
              currentLevel: item.currentLevel,
              requiredLevel: item.requiredLevel,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        console.log('[learning-path] Computed skill gaps:', {
          roleId: role.id,
          roleTitle: role.title,
          missingCount: missingSkillNames.length,
          upgradeCount: upgradeSkills.length,
          existingCount: studentSkillRows.length,
        });

        if (missingSkillNames.length === 0 && upgradeSkills.length === 0) {
          console.log('[learning-path] No skill gaps for role:', { roleId: role.id, roleTitle: role.title });
          res.status(400).json({ error: 'No skill gaps for this role. Try another target role.' });
          return;
        }

        const generated = await generateLearningPathWithGemini({
          roleId: role.id,
          roleTitle: role.title,
          roleDescription: role.description,
          missingSkillNames,
          upgradeSkills,
          existingSkills: studentSkillRows.map((s) => ({
            skillName: s.skillName,
            proficiency: s.proficiency,
          })),
        });

        const savedRows = await db
          .insert(learningPaths)
          .values({
            studentProfileId: profile.id,
            roleId: role.id,
            totalEstimatedTime: generated.totalEstimatedTime,
            steps: generated.steps,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [learningPaths.studentProfileId, learningPaths.roleId],
            set: {
              totalEstimatedTime: generated.totalEstimatedTime,
              steps: generated.steps,
              updatedAt: new Date(),
            },
          })
          .returning();

        const saved = savedRows[0];
        const responsePayload = {
          learningPath: {
            id: saved.id,
            roleId: saved.roleId,
            roleTitle: role.title,
            totalEstimatedTime: saved.totalEstimatedTime,
            totalSteps: saved.steps.length,
            steps: saved.steps,
            updatedAt: saved.updatedAt.toISOString(),
          },
        };

        console.log('[learning-path] Response sent (200 OK):', {
          learningPathId: saved.id,
          roleId: saved.roleId,
          roleTitle: role.title,
          totalSteps: saved.steps.length,
          totalEstimatedTime: saved.totalEstimatedTime,
        });

        res.json(responsePayload);
      } catch (error) {
        const rawMessage = error instanceof Error ? error.message : String(error ?? '');
        let extractedReason = rawMessage;
        try {
          const parsedErr = JSON.parse(rawMessage);
          if (parsedErr?.error?.message) {
            extractedReason = `${parsedErr.error.code ? `(${parsedErr.error.code}) ` : ''}${parsedErr.error.message}`;
          }
        } catch {
          // rawMessage is plain text
        }

        const lower = extractedReason.toLowerCase();
        let msg = extractedReason
          ? `AI learning path generation failed: ${extractedReason}`
          : 'Unable to generate your AI learning path right now. Please retry.';
        if (lower.includes('missing') || lower.includes('misconfigured') || lower.includes('not configured')) {
          msg = extractedReason;
        } else if (
          lower.includes('api_key_invalid') ||
          lower.includes('permission_denied') ||
          lower.includes('403') ||
          lower.includes('api key')
        ) {
          msg = `Gemini API key error: ${extractedReason}`;
        } else if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
          msg = `Gemini API rate limit reached: ${extractedReason}`;
        } else if (lower.includes('503') || lower.includes('high demand') || lower.includes('unavailable')) {
          msg = `AI service temporarily unavailable (503 high demand): ${extractedReason}`;
        }

        console.error('[learning-path] Response sent (502 error):', {
          error: msg,
          rawMessage,
        });
        res.status(502).json({ error: msg });
      }
    }
  );

  // --- RECRUITER ROUTES ---
  app.get('/api/recruiter/me', requireAuth, requireRole(['recruiter']), async (req: AuthRequest, res) => {
    try {
      const company = await resolveRecruiterCompany(req.authUser!);
      if (!company) {
        res.status(404).json({ error: 'Company profile not found.' });
        return;
      }

      const postings = await db
        .select()
        .from(jobPostings)
        .where(eq(jobPostings.companyId, company.id))
        .orderBy(desc(jobPostings.createdAt));

      const [allApps, allProfiles, allUsers, allStudentSkills, allSkills] = await Promise.all([
        db.select().from(applications).orderBy(desc(applications.appliedAt)),
        db.select().from(studentProfiles),
        db.select({ id: users.id, name: users.name, email: users.email }).from(users),
        db.select().from(studentSkills),
        db.select().from(skills),
      ]);

      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
      const skillNameMap = new Map(allSkills.map((s) => [s.id, s.name]));

      const skillsByProfile = new Map<
        number,
        { ids: number[]; proficiencyMap: Record<number, SkillProficiency>; labels: Array<{ id: number; name: string; proficiency: SkillProficiency }> }
      >();

      for (const ss of allStudentSkills) {
        const entry = skillsByProfile.get(ss.studentProfileId) ?? {
          ids: [],
          proficiencyMap: {},
          labels: [],
        };
        entry.ids.push(ss.skillId);
        entry.proficiencyMap[ss.skillId] = ss.proficiency;
        entry.labels.push({
          id: ss.skillId,
          name: skillNameMap.get(ss.skillId) ?? 'Skill',
          proficiency: ss.proficiency,
        });
        skillsByProfile.set(ss.studentProfileId, entry);
      }

      const postingsWithRankedApplicants = postings.map((job) => {
        const jobApps = allApps.filter((a) => a.jobId === job.id);
        const enrichedApplicants = jobApps
          .map((appRow) => {
            const prof = profileMap.get(appRow.studentProfileId);
            if (!prof) return null;
            const studentUser = userMap.get(prof.userId);
            const skillBundle = skillsByProfile.get(prof.id) ?? {
              ids: [],
              proficiencyMap: {},
              labels: [],
            };
            return {
              applicationId: appRow.id,
              status: appRow.status,
              coverNote: appRow.coverNote,
              appliedAt: appRow.appliedAt,
              studentProfileId: prof.id,
              studentName: studentUser?.name ?? 'Student',
              studentEmail: studentUser?.email ?? '',
              college: prof.college,
              branch: prof.branch,
              year: prof.year,
              cgpa: prof.cgpa,
              isVerified: prof.isVerified,
              resumeName: prof.resumeName,
              resumeDataUrl: prof.resumeDataUrl,
              studentSkillIds: skillBundle.ids,
              proficiencyMap: skillBundle.proficiencyMap,
              skills: skillBundle.labels,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        const rankedApplicants = rankApplicantsByMatch(
          enrichedApplicants,
          job.requiredSkillIds ?? [],
          job.requiredSkillProficiencies ?? {}
        );

        return {
          ...job,
          applicants: rankedApplicants,
        };
      });

      res.json({
        user: req.authUser,
        company,
        postings: postingsWithRankedApplicants,
      });
    } catch (error) {
      console.error('Recruiter dashboard fetch error:', error);
      res.status(500).json({ error: 'Failed to load recruiter workspace.' });
    }
  });

  app.put('/api/recruiter/company', requireAuth, requireRole(['recruiter']), async (req: AuthRequest, res) => {
    try {
      const company = await resolveRecruiterCompany(req.authUser!);
      if (!company) {
        res.status(404).json({ error: 'Company profile not found.' });
        return;
      }
      const { name, industry, website, location, description, size } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Company name is required.' });
        return;
      }

      const updated = await db
        .update(companies)
        .set({
          name: name.trim(),
          industry: typeof industry === 'string' && industry.trim() ? industry.trim() : 'Technology',
          website: typeof website === 'string' ? website.trim() : '',
          location: typeof location === 'string' && location.trim() ? location.trim() : 'Remote',
          description: typeof description === 'string' ? description.trim() : '',
          size: typeof size === 'string' && size.trim() ? size.trim() : '50-200 employees',
        })
        .where(eq(companies.id, company.id))
        .returning();

      res.json({ company: updated[0] });
    } catch (error) {
      console.error('Company profile update error:', error);
      res.status(500).json({ error: 'Failed to update company profile.' });
    }
  });

  function validateAndNormalizeJobBody(rawBody: Record<string, unknown>) {
    const {
      title,
      type,
      roleId,
      description,
      requiredSkillIds,
      requiredSkillProficiencies,
      stipend,
      stipendAmount,
      duration,
      location,
      workMode,
      deadline,
      status,
    } = rawBody;

    if (typeof title !== 'string' || title.trim().length < 3) {
      return { error: 'Job title must be at least 3 characters.' } as const;
    }
    if (typeof description !== 'string' || description.trim().length < 10) {
      return { error: 'Please provide a role description (at least 10 characters).' } as const;
    }
    if (!Array.isArray(requiredSkillIds) || requiredSkillIds.length === 0) {
      return { error: 'Select at least one required skill.' } as const;
    }

    const jobType = type === 'Full-Time' ? 'Full-Time' : 'Internship';
    const parsedAmount =
      parseINRAmount(stipendAmount as string | number | undefined) ??
      parseINRAmount(stipend as string | number | undefined);
    if (parsedAmount === null || parsedAmount <= 0) {
      return { error: 'Please enter a valid stipend or salary amount in ₹.' } as const;
    }

    const formattedStipend = formatCompensationINR(parsedAmount, jobType);
    const cleanDuration =
      jobType === 'Full-Time'
        ? typeof duration === 'string' && duration.trim()
          ? duration.trim()
          : 'Full-Time'
        : typeof duration === 'string' && duration.trim()
        ? duration.trim()
        : '';

    if (jobType === 'Internship' && !cleanDuration) {
      return { error: 'Duration is required for internship postings.' } as const;
    }
    if (typeof location !== 'string' || !location.trim()) {
      return { error: 'Location is required.' } as const;
    }
    if (typeof deadline !== 'string' || !deadline.trim()) {
      return { error: 'Application deadline is required.' } as const;
    }

    const cleanWorkMode: WorkMode = VALID_WORK_MODES.includes(workMode as WorkMode)
      ? (workMode as WorkMode)
      : 'Hybrid';
    const cleanStatus: JobStatus = VALID_JOB_STATUSES.includes(status as JobStatus)
      ? (status as JobStatus)
      : 'Open';

    const cleanSkillIds = Array.from(
      new Set(requiredSkillIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
    );
    if (cleanSkillIds.length === 0) {
      return { error: 'Select at least one valid required skill.' } as const;
    }

    const profMapInput =
      requiredSkillProficiencies && typeof requiredSkillProficiencies === 'object'
        ? (requiredSkillProficiencies as Record<string, unknown>)
        : {};
    const cleanProficiencies: Record<string, SkillProficiency> = {};
    for (const skillIdItem of cleanSkillIds) {
      const rawLevel = profMapInput[String(skillIdItem)];
      cleanProficiencies[String(skillIdItem)] = VALID_PROFICIENCIES.includes(
        rawLevel as SkillProficiency
      )
        ? (rawLevel as SkillProficiency)
        : 'Intermediate';
    }

    return {
      data: {
        roleId: roleId ? Number(roleId) : null,
        title: title.trim(),
        type: jobType,
        description: description.trim(),
        requiredSkillIds: cleanSkillIds,
        requiredSkillProficiencies: cleanProficiencies,
        stipend: formattedStipend,
        stipendAmount: parsedAmount,
        duration: cleanDuration,
        location: location.trim(),
        workMode: cleanWorkMode,
        deadline: deadline.trim(),
        status: cleanStatus,
      },
    } as const;
  }

  app.post('/api/recruiter/jobs', requireAuth, requireRole(['recruiter']), async (req: AuthRequest, res) => {
    try {
      const parsed = validateAndNormalizeJobBody((req.body ?? {}) as Record<string, unknown>);
      if ('error' in parsed) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const company = await resolveRecruiterCompany(req.authUser!);
      if (!company) {
        res.status(404).json({ error: 'Company profile not found.' });
        return;
      }

      const created = await db
        .insert(jobPostings)
        .values({
          companyId: company.id,
          ...parsed.data,
        })
        .returning();

      res.status(201).json({ job: created[0] });
    } catch (error) {
      console.error('Create job posting error:', error);
      res.status(500).json({ error: 'Failed to create job posting.' });
    }
  });

  app.put('/api/recruiter/jobs/:id', requireAuth, requireRole(['recruiter']), async (req: AuthRequest, res) => {
    try {
      const jobId = Number(req.params.id);
      if (!Number.isInteger(jobId) || jobId <= 0) {
        res.status(400).json({ error: 'Valid job ID is required.' });
        return;
      }

      const parsed = validateAndNormalizeJobBody((req.body ?? {}) as Record<string, unknown>);
      if ('error' in parsed) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const company = await resolveRecruiterCompany(req.authUser!);
      if (!company) {
        res.status(404).json({ error: 'Company profile not found.' });
        return;
      }

      const updated = await db
        .update(jobPostings)
        .set(parsed.data)
        .where(and(eq(jobPostings.id, jobId), eq(jobPostings.companyId, company.id)))
        .returning();

      if (updated.length === 0) {
        res.status(404).json({ error: 'Job posting not found.' });
        return;
      }

      res.json({ job: updated[0] });
    } catch (error) {
      console.error('Update job posting error:', error);
      res.status(500).json({ error: 'Failed to update job posting.' });
    }
  });

  app.patch('/api/recruiter/jobs/:id', requireAuth, requireRole(['recruiter']), async (req: AuthRequest, res) => {
    try {
      const jobId = Number(req.params.id);
      const { status } = req.body ?? {};
      if (!Number.isInteger(jobId) || !VALID_JOB_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Valid job ID and status (Draft/Open/Closed) are required.' });
        return;
      }

      const company = await resolveRecruiterCompany(req.authUser!);
      if (!company) {
        res.status(404).json({ error: 'Company profile not found.' });
        return;
      }

      const updated = await db
        .update(jobPostings)
        .set({ status })
        .where(and(eq(jobPostings.id, jobId), eq(jobPostings.companyId, company.id)))
        .returning();

      if (updated.length === 0) {
        res.status(404).json({ error: 'Job posting not found.' });
        return;
      }

      res.json({ job: updated[0] });
    } catch (error) {
      console.error('Update job status error:', error);
      res.status(500).json({ error: 'Failed to update job posting.' });
    }
  });

  app.delete('/api/recruiter/jobs/:id', requireAuth, requireRole(['recruiter']), async (req: AuthRequest, res) => {
    try {
      const jobId = Number(req.params.id);
      if (!Number.isInteger(jobId) || jobId <= 0) {
        res.status(400).json({ error: 'Valid job ID is required.' });
        return;
      }

      const company = await resolveRecruiterCompany(req.authUser!);
      if (!company) {
        res.status(404).json({ error: 'Company profile not found.' });
        return;
      }

      const deleted = await db
        .delete(jobPostings)
        .where(and(eq(jobPostings.id, jobId), eq(jobPostings.companyId, company.id)))
        .returning({ id: jobPostings.id });

      if (deleted.length === 0) {
        res.status(404).json({ error: 'Job posting not found.' });
        return;
      }

      res.json({ deletedId: deleted[0].id });
    } catch (error) {
      console.error('Delete job posting error:', error);
      res.status(500).json({ error: 'Failed to delete job posting.' });
    }
  });

  app.patch(
    '/api/recruiter/applications/:id/status',
    requireAuth,
    requireRole(['recruiter']),
    async (req: AuthRequest, res) => {
      try {
        const applicationId = Number(req.params.id);
        const { status } = req.body ?? {};
        if (!Number.isInteger(applicationId) || !VALID_APP_STATUSES.includes(status)) {
          res.status(400).json({ error: 'Valid application ID and status are required.' });
          return;
        }

        const company = await resolveRecruiterCompany(req.authUser!);
        if (!company) {
          res.status(404).json({ error: 'Company profile not found.' });
          return;
        }

        const appRows = await db
          .select({
            id: applications.id,
            jobId: applications.jobId,
            studentProfileId: applications.studentProfileId,
            jobCompanyId: jobPostings.companyId,
            jobType: jobPostings.type,
          })
          .from(applications)
          .innerJoin(jobPostings, eq(applications.jobId, jobPostings.id))
          .where(eq(applications.id, applicationId))
          .limit(1);

        if (appRows.length === 0 || appRows[0].jobCompanyId !== company.id) {
          res.status(404).json({ error: 'Application not found for your company.' });
          return;
        }

        const updated = await db
          .update(applications)
          .set({ status })
          .where(eq(applications.id, applicationId))
          .returning();

        if (status === 'Selected') {
          const newPlacement: PlacementStatus =
            appRows[0].jobType === 'Full-Time' ? 'Placed' : 'Internship';
          await db
            .update(studentProfiles)
            .set({ placementStatus: newPlacement, updatedAt: new Date() })
            .where(eq(studentProfiles.id, appRows[0].studentProfileId));
        }

        res.json({ application: updated[0] });
      } catch (error) {
        console.error('Update application status error:', error);
        res.status(500).json({ error: 'Failed to update candidate status.' });
      }
    }
  );

  // --- COLLEGE ADMIN ROUTES ---
  app.get('/api/admin/overview', requireAuth, requireRole(['admin']), async (_req: AuthRequest, res) => {
    try {
      const [
        allProfiles,
        allUsers,
        allStudentSkills,
        allSkills,
        allRoles,
        allRoleSkills,
        allJobs,
        allApps,
      ] = await Promise.all([
        db.select().from(studentProfiles).orderBy(studentProfiles.id),
        db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users),
        db.select().from(studentSkills),
        db.select().from(skills),
        db.select().from(roles),
        db.select().from(roleSkills),
        db.select().from(jobPostings),
        db.select().from(applications),
      ]);

      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      const roleMap = new Map(allRoles.map((r) => [r.id, r]));
      const skillsMetaMap: Record<number, { id: number; name: string; category: string }> = {};
      for (const s of allSkills) {
        skillsMetaMap[s.id] = s;
      }

      const roleRequiredSkillsMap: Record<number, number[]> = {};
      for (const rs of allRoleSkills) {
        if (!roleRequiredSkillsMap[rs.roleId]) roleRequiredSkillsMap[rs.roleId] = [];
        roleRequiredSkillsMap[rs.roleId].push(rs.skillId);
      }

      const studentSkillBundle = new Map<
        number,
        { ids: number[]; items: Array<{ skillId: number; name: string; proficiency: SkillProficiency }> }
      >();

      for (const ss of allStudentSkills) {
        const bundle = studentSkillBundle.get(ss.studentProfileId) ?? { ids: [], items: [] };
        bundle.ids.push(ss.skillId);
        bundle.items.push({
          skillId: ss.skillId,
          name: skillsMetaMap[ss.skillId]?.name ?? 'Skill',
          proficiency: ss.proficiency,
        });
        studentSkillBundle.set(ss.studentProfileId, bundle);
      }

      const heatmapInput = allProfiles.map((p) => ({
        id: p.id,
        targetRoleId: p.targetRoleId,
        skillIds: studentSkillBundle.get(p.id)?.ids ?? [],
      }));

      const skillGapHeatmap = computeSkillGapHeatmap(
        heatmapInput,
        roleRequiredSkillsMap,
        skillsMetaMap
      );

      let matchTotal = 0;
      let matchCount = 0;

      const students = allProfiles.map((p) => {
        const u = userMap.get(p.userId);
        const targetRole = p.targetRoleId ? roleMap.get(p.targetRoleId) : undefined;
        const bundle = studentSkillBundle.get(p.id) ?? { ids: [], items: [] };
        const reqSkillIds = p.targetRoleId ? roleRequiredSkillsMap[p.targetRoleId] ?? [] : [];
        const match = p.targetRoleId
          ? calculateSkillMatch(bundle.ids, reqSkillIds)
          : { matchPercentage: 0, matchedSkillIds: [], missingSkillIds: [] };

        if (p.targetRoleId) {
          matchTotal += match.matchPercentage;
          matchCount += 1;
        }

        const studentApps = allApps.filter((a) => a.studentProfileId === p.id);

        return {
          profileId: p.id,
          userId: p.userId,
          name: u?.name ?? 'Student',
          email: u?.email ?? '',
          college: p.college,
          branch: p.branch,
          year: p.year,
          cgpa: p.cgpa,
          targetRoleId: p.targetRoleId,
          targetRoleTitle: targetRole?.title ?? 'Not Selected',
          readinessScore: match.matchPercentage,
          isVerified: p.isVerified,
          placementStatus: p.placementStatus,
          resumeName: p.resumeName,
          skills: bundle.items,
          projectsCount: p.projects?.length ?? 0,
          certificationsCount: p.certifications?.length ?? 0,
          applicationsCount: studentApps.length,
        };
      });

      const branchMap = new Map<
        string,
        { branch: string; total: number; placed: number; internship: number; seeking: number }
      >();
      for (const s of students) {
        const row = branchMap.get(s.branch) ?? {
          branch: s.branch,
          total: 0,
          placed: 0,
          internship: 0,
          seeking: 0,
        };
        row.total += 1;
        if (s.placementStatus === 'Placed') row.placed += 1;
        else if (s.placementStatus === 'Internship') row.internship += 1;
        else row.seeking += 1;
        branchMap.set(s.branch, row);
      }

      const totalStudents = students.length;
      const verifiedStudents = students.filter((s) => s.isVerified).length;
      const placedCount = students.filter((s) => s.placementStatus === 'Placed').length;
      const internshipCount = students.filter((s) => s.placementStatus === 'Internship').length;

      res.json({
        stats: {
          totalStudents,
          verifiedStudents,
          placedCount,
          internshipCount,
          placementRate: totalStudents ? Math.round((placedCount / totalStudents) * 100) : 0,
          internshipRate: totalStudents ? Math.round((internshipCount / totalStudents) * 100) : 0,
          openPostingsCount: allJobs.filter((j) => j.status === 'Open').length,
          totalApplications: allApps.length,
          avgReadiness: matchCount ? Math.round(matchTotal / matchCount) : 0,
        },
        skillGapHeatmap,
        branchBreakdown: Array.from(branchMap.values()),
        students,
      });
    } catch (error) {
      console.error('Admin overview fetch error:', error);
      res.status(500).json({ error: 'Failed to load college admin analytics.' });
    }
  });

  app.patch(
    '/api/admin/students/:profileId/verify',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthRequest, res) => {
      try {
        const profileId = Number(req.params.profileId);
        const { isVerified } = req.body ?? {};
        if (!Number.isInteger(profileId) || typeof isVerified !== 'boolean') {
          res.status(400).json({ error: 'Valid profileId and isVerified boolean are required.' });
          return;
        }

        const updated = await db
          .update(studentProfiles)
          .set({ isVerified, updatedAt: new Date() })
          .where(eq(studentProfiles.id, profileId))
          .returning();

        if (updated.length === 0) {
          res.status(404).json({ error: 'Student profile not found.' });
          return;
        }

        res.json({ profile: updated[0] });
      } catch (error) {
        console.error('Verify student error:', error);
        res.status(500).json({ error: 'Failed to update student verification status.' });
      }
    }
  );

  app.patch(
    '/api/admin/students/:profileId/placement',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthRequest, res) => {
      try {
        const profileId = Number(req.params.profileId);
        const { placementStatus } = req.body ?? {};
        if (!Number.isInteger(profileId) || !VALID_PLACEMENT_STATUSES.includes(placementStatus)) {
          res.status(400).json({ error: 'Valid profileId and placementStatus are required.' });
          return;
        }

        const updated = await db
          .update(studentProfiles)
          .set({ placementStatus, updatedAt: new Date() })
          .where(eq(studentProfiles.id, profileId))
          .returning();

        if (updated.length === 0) {
          res.status(404).json({ error: 'Student profile not found.' });
          return;
        }

        res.json({ profile: updated[0] });
      } catch (error) {
        console.error('Update placement status error:', error);
        res.status(500).json({ error: 'Failed to update placement status.' });
      }
    }
  );

  // Serve Vite or built assets
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) {
        next();
        return;
      }
      try {
        const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, indexHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillBridge server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start SkillBridge server:', err);
  process.exit(1);
});
