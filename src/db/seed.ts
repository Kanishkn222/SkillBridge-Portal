import { count, eq, inArray, like, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  applications,
  companies,
  jobPostings,
  roles,
  roleSkills,
  skills,
  studentProfiles,
  studentSkills,
  users,
  type SkillProficiency,
  type WorkMode,
} from './schema.ts';
import { hashPassword } from '../lib/auth-crypto.ts';
import { CATALOG_ROLES, CATALOG_SKILLS } from '../data/skillCatalog.ts';

let seedPromise: Promise<void> | null = null;
let seededDone = false;

export async function ensureSeeded(): Promise<void> {
  if (seededDone) return;
  if (seedPromise) return seedPromise;

  seedPromise = runSeed()
    .then(() => {
      seededDone = true;
    })
    .catch((err) => {
      seedPromise = null;
      console.error('Database seed error:', err);
      throw err;
    });

  return seedPromise;
}

async function syncCatalog(): Promise<{
  skillByName: Map<string, number>;
  roleByTitle: Map<string, number>;
}> {
  const [skillCountRow, roleCountRow, roleSkillCountRow, usdRoleRows] = await Promise.all([
    db.select({ value: count() }).from(skills),
    db.select({ value: count() }).from(roles),
    db.select({ value: count() }).from(roleSkills),
    db.select({ value: count() }).from(roles).where(like(roles.avgSalary, '$%')),
  ]);

  const existingSkillsCount = skillCountRow[0]?.value ?? 0;
  const existingRolesCount = roleCountRow[0]?.value ?? 0;
  const existingRoleSkillsCount = roleSkillCountRow[0]?.value ?? 0;
  const hasUsdRoleSalaries = (usdRoleRows[0]?.value ?? 0) > 0;

  const needsCatalogSync =
    existingSkillsCount < CATALOG_SKILLS.length ||
    existingRolesCount < CATALOG_ROLES.length ||
    existingRoleSkillsCount < CATALOG_ROLES.length * 8 ||
    hasUsdRoleSalaries;

  if (needsCatalogSync) {
    await db
      .insert(skills)
      .values(CATALOG_SKILLS)
      .onConflictDoUpdate({
        target: skills.name,
        set: { category: sql`excluded.category` },
      });

    await db
      .insert(roles)
      .values(
        CATALOG_ROLES.map((r) => ({
          title: r.title,
          description: r.description,
          avgSalary: r.avgSalary,
        }))
      )
      .onConflictDoUpdate({
        target: roles.title,
        set: {
          description: sql`excluded.description`,
          avgSalary: sql`excluded.avg_salary`,
        },
      });
  }

  const [allSkills, allRoles] = await Promise.all([db.select().from(skills), db.select().from(roles)]);
  const skillByName = new Map(allSkills.map((s) => [s.name, s.id]));
  const roleByTitle = new Map(allRoles.map((r) => [r.title, r.id]));

  if (needsCatalogSync) {
    const catalogRoleIds = CATALOG_ROLES.map((r) => roleByTitle.get(r.title)).filter(
      (id): id is number => typeof id === 'number'
    );

    if (catalogRoleIds.length > 0) {
      await db.delete(roleSkills).where(inArray(roleSkills.roleId, catalogRoleIds));
    }

    const roleSkillRows: Array<{ roleId: number; skillId: number; importance: string }> = [];
    for (const roleDef of CATALOG_ROLES) {
      const roleId = roleByTitle.get(roleDef.title);
      if (!roleId) continue;
      for (const skillName of roleDef.requiredSkills) {
        const skillId = skillByName.get(skillName);
        if (!skillId) continue;
        roleSkillRows.push({
          roleId,
          skillId,
          importance: 'Required',
        });
      }
    }

    if (roleSkillRows.length > 0) {
      await db
        .insert(roleSkills)
        .values(roleSkillRows)
        .onConflictDoNothing({ target: [roleSkills.roleId, roleSkills.skillId] });
    }
  }

  return { skillByName, roleByTitle };
}

async function migrateUsdJobPostingsToInr(): Promise<void> {
  const usdJobs = await db.select().from(jobPostings).where(like(jobPostings.stipend, '$%'));
  if (usdJobs.length === 0) return;

  const titleConversion: Record<string, { stipend: string; stipendAmount: number; workMode: WorkMode }> = {
    'Frontend & Full-Stack Engineering Intern': {
      stipend: '₹25,000/month',
      stipendAmount: 25000,
      workMode: 'Hybrid',
    },
    'Cloud Infrastructure & SRE Intern': {
      stipend: '₹30,000/month',
      stipendAmount: 30000,
      workMode: 'Remote',
    },
    'Associate Backend Engineer (2026 Grad)': {
      stipend: '₹9,50,000/year',
      stipendAmount: 950000,
      workMode: 'On-site',
    },
    'Applied Machine Learning Intern': {
      stipend: '₹32,000/month',
      stipendAmount: 32000,
      workMode: 'Hybrid',
    },
    'Product & Business Data Analyst': {
      stipend: '₹7,50,000/year',
      stipendAmount: 750000,
      workMode: 'Remote',
    },
  };

  for (const job of usdJobs) {
    const mapped = titleConversion[job.title];
    const fallbackAmount = job.type === 'Internship' ? 25000 : 800000;
    const fallbackText = job.type === 'Internship' ? '₹25,000/month' : '₹8,00,000/year';
    const profMap: Record<string, SkillProficiency> = {};
    for (const sidItem of job.requiredSkillIds ?? []) {
      profMap[String(sidItem)] = job.requiredSkillProficiencies?.[String(sidItem)] ?? 'Intermediate';
    }

    await db
      .update(jobPostings)
      .set({
        stipend: mapped?.stipend ?? fallbackText,
        stipendAmount: mapped?.stipendAmount ?? fallbackAmount,
        workMode: mapped?.workMode ?? (job.location.toLowerCase().includes('remote') ? 'Remote' : 'Hybrid'),
        requiredSkillProficiencies: profMap,
      })
      .where(eq(jobPostings.id, job.id));
  }
}

async function ensureThirdDemoCompany(
  sid: (name: string) => number,
  rid: (title: string) => number
): Promise<void> {
  const existingCompanies = await db.select().from(companies);
  if (existingCompanies.length >= 3) return;

  const demoPasswordHash = hashPassword('Demo@1234');

  // Ensure FinPulse Technologies recruiter account exists
  let finUserRows = await db
    .select()
    .from(users)
    .where(eq(users.email, 'careers@finpulse.in'))
    .limit(1);

  if (finUserRows.length === 0) {
    finUserRows = await db
      .insert(users)
      .values({
        uid: 'demo-recruiter-003',
        email: 'careers@finpulse.in',
        name: 'Vikram Nair',
        role: 'recruiter',
        passwordHash: demoPasswordHash,
      })
      .onConflictDoNothing()
      .returning();
  }

  const finUser = finUserRows[0];
  if (!finUser) return;

  let finCompRows = await db
    .select()
    .from(companies)
    .where(eq(companies.recruiterUserId, finUser.id))
    .limit(1);

  if (finCompRows.length === 0) {
    finCompRows = await db
      .insert(companies)
      .values({
        recruiterUserId: finUser.id,
        name: 'FinPulse Technologies',
        industry: 'FinTech & Digital Payments',
        website: 'https://finpulse.in',
        location: 'Mumbai, Maharashtra',
        size: '300-600 employees',
        description:
          'UPI infrastructure, real-time merchant settlement APIs, and fraud-scoring analytics platform serving 1.2M+ Indian businesses.',
      })
      .returning();
  }

  const finCompany = finCompRows[0];
  if (!finCompany) return;

  const existingFinJobs = await db
    .select({ id: jobPostings.id })
    .from(jobPostings)
    .where(eq(jobPostings.companyId, finCompany.id));

  if (existingFinJobs.length === 0) {
    const profs = (pairs: Array<[string, SkillProficiency]>): {
      ids: number[];
      map: Record<string, SkillProficiency>;
    } => {
      const ids: number[] = [];
      const map: Record<string, SkillProficiency> = {};
      for (const [name, level] of pairs) {
        const id = sid(name);
        ids.push(id);
        map[String(id)] = level;
      }
      return { ids, map };
    };

    const fullStackReq = profs([
      ['TypeScript', 'Intermediate'],
      ['React', 'Intermediate'],
      ['Node.js', 'Intermediate'],
      ['PostgreSQL', 'Beginner'],
      ['REST APIs', 'Intermediate'],
    ]);
    const backendReq = profs([
      ['Java', 'Intermediate'],
      ['Spring Boot', 'Intermediate'],
      ['PostgreSQL', 'Intermediate'],
      ['Redis', 'Beginner'],
      ['Docker', 'Beginner'],
    ]);
    const securityReq = profs([
      ['OWASP', 'Intermediate'],
      ['Network Security', 'Intermediate'],
      ['Security Auditing', 'Beginner'],
      ['Linux', 'Intermediate'],
      ['Python', 'Beginner'],
    ]);

    const insertedFinJobs = await db
      .insert(jobPostings)
      .values([
        {
          companyId: finCompany.id,
          roleId: rid('Full Stack Developer'),
          title: 'Merchant Dashboard Engineering Intern',
          type: 'Internship',
          description:
            'Build high-clarity merchant settlement analytics UIs in React/TypeScript alongside real-time Node.js webhook APIs.',
          requiredSkillIds: fullStackReq.ids,
          requiredSkillProficiencies: fullStackReq.map,
          stipend: '₹28,000/month',
          stipendAmount: 28000,
          duration: '6 Months',
          location: 'Mumbai',
          workMode: 'Hybrid',
          deadline: '2027-01-18',
          status: 'Open',
        },
        {
          companyId: finCompany.id,
          roleId: rid('Backend Developer'),
          title: 'Payments Core Backend Engineer',
          type: 'Full-Time',
          description:
            'Engineer idempotent ledger pipelines, distributed Redis locks, and low-latency Java Spring Boot settlement services.',
          requiredSkillIds: backendReq.ids,
          requiredSkillProficiencies: backendReq.map,
          stipend: '₹10,50,000/year',
          stipendAmount: 1050000,
          duration: 'Full-Time',
          location: 'Mumbai',
          workMode: 'On-site',
          deadline: '2027-02-05',
          status: 'Open',
        },
        {
          companyId: finCompany.id,
          roleId: rid('Cybersecurity Analyst'),
          title: 'Application Security Intern',
          type: 'Internship',
          description:
            'Conduct OWASP API audits, automated dependency scanning, and payment gateway threat modeling.',
          requiredSkillIds: securityReq.ids,
          requiredSkillProficiencies: securityReq.map,
          stipend: '₹22,000/month',
          stipendAmount: 22000,
          duration: '4 Months',
          location: 'Remote',
          workMode: 'Remote',
          deadline: '2027-01-28',
          status: 'Draft',
        },
      ])
      .returning();

    // Seed sample applications on first FinPulse posting if students exist
    const allProfiles = await db.select().from(studentProfiles).limit(3);
    if (insertedFinJobs[0] && allProfiles.length > 0) {
      await db
        .insert(applications)
        .values(
          allProfiles.slice(0, 2).map((p, idx) => ({
            jobId: insertedFinJobs[0].id,
            studentProfileId: p.id,
            status: idx === 0 ? ('Applied' as const) : ('Shortlisted' as const),
            coverNote: 'Excited to contribute to FinPulse merchant analytics and payment APIs.',
          }))
        )
        .onConflictDoNothing();
    }
  }
}

async function runSeed(): Promise<void> {
  const { skillByName, roleByTitle } = await syncCatalog();

  const sid = (name: string): number => {
    const id = skillByName.get(name);
    if (!id) throw new Error(`Missing seeded skill: ${name}`);
    return id;
  };

  const rid = (title: string): number => {
    const id = roleByTitle.get(title);
    if (!id) throw new Error(`Missing seeded role: ${title}`);
    return id;
  };

  const existingUsers = await db.select({ value: count() }).from(users);
  if ((existingUsers[0]?.value ?? 0) > 0) {
    await migrateUsdJobPostingsToInr();
    await ensureThirdDemoCompany(sid, rid);
    return;
  }

  const demoPasswordHash = hashPassword('Demo@1234');

  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'demo-admin-001',
        email: 'admin@skillbridge.edu',
        name: 'Dr. Kavita Rao',
        role: 'admin',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-recruiter-001',
        email: 'recruiter@skillbridge.edu',
        name: 'Rohan Malhotra',
        role: 'recruiter',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-recruiter-002',
        email: 'talent@novadata.io',
        name: 'Elena Rostova',
        role: 'recruiter',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-recruiter-003',
        email: 'careers@finpulse.in',
        name: 'Vikram Nair',
        role: 'recruiter',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-student-001',
        email: 'student@skillbridge.edu',
        name: 'Aarav Mehta',
        role: 'student',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-student-002',
        email: 'priya.sharma@campus.edu',
        name: 'Priya Sharma',
        role: 'student',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-student-003',
        email: 'lucas.chen@campus.edu',
        name: 'Lucas Chen',
        role: 'student',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-student-004',
        email: 'ananya.iyer@campus.edu',
        name: 'Ananya Iyer',
        role: 'student',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-student-005',
        email: 'dev.patel@campus.edu',
        name: 'Dev Patel',
        role: 'student',
        passwordHash: demoPasswordHash,
      },
      {
        uid: 'demo-student-006',
        email: 'meera.nair@campus.edu',
        name: 'Meera Nair',
        role: 'student',
        passwordHash: demoPasswordHash,
      },
    ])
    .onConflictDoNothing()
    .returning();

  const userByEmail = new Map(insertedUsers.map((u) => [u.email, u.id]));
  const uidFor = (email: string): number => {
    const id = userByEmail.get(email);
    if (!id) throw new Error(`Missing seeded user: ${email}`);
    return id;
  };

  const insertedCompanies = await db
    .insert(companies)
    .values([
      {
        recruiterUserId: uidFor('recruiter@skillbridge.edu'),
        name: 'Veloce Cloud Systems',
        industry: 'Enterprise Cloud & SaaS',
        website: 'https://velocecloud.example.com',
        location: 'Bengaluru, Karnataka',
        size: '500-1,000 employees',
        description:
          'Cloud-native developer infrastructure and distributed telemetry platform partnering with top engineering campuses for early-career internships and full-time roles.',
      },
      {
        recruiterUserId: uidFor('talent@novadata.io'),
        name: 'NovaData Analytics',
        industry: 'Applied AI & Data Intelligence',
        website: 'https://novadata.example.com',
        location: 'Hyderabad, Telangana',
        size: '150-300 employees',
        description:
          'Enterprise data science and applied machine learning studio building predictive supply-chain and analytics products.',
      },
      {
        recruiterUserId: uidFor('careers@finpulse.in'),
        name: 'FinPulse Technologies',
        industry: 'FinTech & Digital Payments',
        website: 'https://finpulse.in',
        location: 'Mumbai, Maharashtra',
        size: '300-600 employees',
        description:
          'UPI infrastructure, real-time merchant settlement APIs, and fraud-scoring analytics platform serving 1.2M+ Indian businesses.',
      },
    ])
    .returning();

  const insertedProfiles = await db
    .insert(studentProfiles)
    .values([
      {
        userId: uidFor('student@skillbridge.edu'),
        college: 'National Institute of Technology',
        branch: 'Computer Science',
        year: 4,
        cgpa: '9.1',
        targetRoleId: rid('Web Developer'),
        projects: [
          {
            title: 'Campus Event & Resource Scheduler',
            description: 'Built a real-time room booking portal with conflict detection for 40+ student clubs.',
            techStack: 'React, TypeScript, Node.js, PostgreSQL',
          },
          {
            title: 'OpenAPI Latency Profiler',
            description: 'CLI and web dashboard tracking p95 endpoint response times across microservices.',
            techStack: 'TypeScript, REST APIs, Docker',
          },
        ],
        certifications: [
          { name: 'Full-Stack Web Engineering Specialization', issuer: 'Coursera', year: '2026' },
          { name: 'PostgreSQL Performance & Indexing', issuer: 'EDB Academy', year: '2025' },
        ],
        resumeName: 'Aarav_Mehta_CS_2026.pdf',
        isVerified: true,
        placementStatus: 'Internship',
      },
      {
        userId: uidFor('priya.sharma@campus.edu'),
        college: 'National Institute of Technology',
        branch: 'Data Science',
        year: 4,
        cgpa: '9.4',
        targetRoleId: rid('ML Engineer'),
        projects: [
          {
            title: 'Predictive Equipment Anomaly Detector',
            description: 'Time-series anomaly scoring model using PyTorch autoencoders on sensor telemetry.',
            techStack: 'Python, PyTorch, Pandas, Scikit-learn',
          },
        ],
        certifications: [
          { name: 'Deep Learning Specialization', issuer: 'DeepLearning.AI', year: '2026' },
        ],
        resumeName: 'Priya_Sharma_ML_CV.pdf',
        isVerified: true,
        placementStatus: 'Placed',
      },
      {
        userId: uidFor('lucas.chen@campus.edu'),
        college: 'National Institute of Technology',
        branch: 'Computer Science',
        year: 3,
        cgpa: '8.7',
        targetRoleId: rid('DevOps Engineer'),
        projects: [
          {
            title: 'Zero-Downtime K8s Canary Operator',
            description: 'Automated traffic shifting controller with Prometheus health checks.',
            techStack: 'Docker, Kubernetes, AWS',
          },
        ],
        certifications: [
          { name: 'Certified Kubernetes Application Developer', issuer: 'CNCF', year: '2026' },
        ],
        resumeName: 'Lucas_Chen_Resume.pdf',
        isVerified: true,
        placementStatus: 'Seeking',
      },
      {
        userId: uidFor('ananya.iyer@campus.edu'),
        college: 'National Institute of Technology',
        branch: 'Data Science',
        year: 3,
        cgpa: '8.9',
        targetRoleId: rid('Data Analyst'),
        projects: [
          {
            title: 'Retail Cohort Retention BI Suite',
            description: 'Interactive cohort survival and revenue retention dashboard across 120K orders.',
            techStack: 'Python, SQL, Pandas, Power BI',
          },
        ],
        certifications: [
          { name: 'Google Data Analytics Professional', issuer: 'Coursera', year: '2025' },
        ],
        resumeName: 'Ananya_Iyer_Data.pdf',
        isVerified: false,
        placementStatus: 'Seeking',
      },
      {
        userId: uidFor('dev.patel@campus.edu'),
        college: 'National Institute of Technology',
        branch: 'Electronics & Comm',
        year: 4,
        cgpa: '8.4',
        targetRoleId: rid('Embedded Systems Engineer'),
        projects: [
          {
            title: 'FreeRTOS Telemetry Node',
            description: 'Low-power CAN-bus telemetry acquisition firmware on ARM Cortex-M4.',
            techStack: 'C, C++, RTOS, Embedded Linux',
          },
        ],
        certifications: [
          { name: 'ARM Embedded Systems Firmware Track', issuer: 'ARM Education', year: '2026' },
        ],
        resumeName: 'Dev_Patel_Embedded.pdf',
        isVerified: false,
        placementStatus: 'Internship',
      },
      {
        userId: uidFor('meera.nair@campus.edu'),
        college: 'National Institute of Technology',
        branch: 'Computer Science',
        year: 2,
        cgpa: '8.8',
        targetRoleId: rid('Backend Developer'),
        projects: [
          {
            title: 'Distributed Rate Limiter Service',
            description: 'Token-bucket API gateway middleware with PostgreSQL audit logging.',
            techStack: 'Node.js, TypeScript, REST APIs',
          },
        ],
        certifications: [],
        resumeName: null,
        isVerified: false,
        placementStatus: 'Seeking',
      },
    ])
    .returning();

  const studentSkillsInput: Array<{
    profileIdx: number;
    items: Array<[string, 'Beginner' | 'Intermediate' | 'Advanced']>;
  }> = [
    {
      profileIdx: 0,
      items: [
        ['HTML', 'Advanced'],
        ['CSS', 'Advanced'],
        ['JavaScript', 'Advanced'],
        ['React', 'Advanced'],
        ['TypeScript', 'Advanced'],
        ['Node.js', 'Intermediate'],
        ['REST APIs', 'Advanced'],
      ],
    },
    {
      profileIdx: 1,
      items: [
        ['Python', 'Advanced'],
        ['Pandas', 'Advanced'],
        ['Machine Learning', 'Advanced'],
        ['Scikit-learn', 'Advanced'],
        ['PyTorch', 'Intermediate'],
        ['Statistics', 'Advanced'],
        ['Docker', 'Intermediate'],
      ],
    },
    {
      profileIdx: 2,
      items: [
        ['Docker', 'Advanced'],
        ['Kubernetes', 'Intermediate'],
        ['CI/CD', 'Advanced'],
        ['Linux', 'Intermediate'],
        ['Git', 'Advanced'],
      ],
    },
    {
      profileIdx: 3,
      items: [
        ['Python', 'Intermediate'],
        ['SQL', 'Advanced'],
        ['Pandas', 'Advanced'],
        ['Power BI', 'Intermediate'],
        ['Excel', 'Advanced'],
      ],
    },
    {
      profileIdx: 4,
      items: [
        ['C', 'Advanced'],
        ['C++', 'Advanced'],
        ['Embedded C', 'Intermediate'],
        ['RTOS', 'Intermediate'],
        ['Embedded Linux', 'Intermediate'],
      ],
    },
    {
      profileIdx: 5,
      items: [
        ['Node.js', 'Intermediate'],
        ['TypeScript', 'Intermediate'],
        ['REST APIs', 'Intermediate'],
        ['PostgreSQL', 'Beginner'],
      ],
    },
  ];

  const studentSkillRows: Array<{
    studentProfileId: number;
    skillId: number;
    proficiency: 'Beginner' | 'Intermediate' | 'Advanced';
  }> = [];

  for (const entry of studentSkillsInput) {
    const profileId = insertedProfiles[entry.profileIdx]?.id;
    if (!profileId) continue;
    for (const [skillName, proficiency] of entry.items) {
      studentSkillRows.push({
        studentProfileId: profileId,
        skillId: sid(skillName),
        proficiency,
      });
    }
  }
  await db.insert(studentSkills).values(studentSkillRows).onConflictDoNothing();

  const veloceId = insertedCompanies[0].id;
  const novaId = insertedCompanies[1].id;
  const finId = insertedCompanies[2].id;

  const profs = (pairs: Array<[string, SkillProficiency]>): {
    ids: number[];
    map: Record<string, SkillProficiency>;
  } => {
    const ids: number[] = [];
    const map: Record<string, SkillProficiency> = {};
    for (const [name, level] of pairs) {
      const id = sid(name);
      ids.push(id);
      map[String(id)] = level;
    }
    return { ids, map };
  };

  const j0 = profs([
    ['React', 'Intermediate'],
    ['TypeScript', 'Intermediate'],
    ['Tailwind CSS', 'Beginner'],
    ['Node.js', 'Beginner'],
    ['PostgreSQL', 'Beginner'],
    ['REST APIs', 'Intermediate'],
  ]);
  const j1 = profs([
    ['Docker', 'Intermediate'],
    ['Kubernetes', 'Intermediate'],
    ['AWS', 'Beginner'],
    ['CI/CD', 'Intermediate'],
    ['Linux', 'Intermediate'],
  ]);
  const j2 = profs([
    ['Node.js', 'Intermediate'],
    ['TypeScript', 'Intermediate'],
    ['PostgreSQL', 'Intermediate'],
    ['REST APIs', 'Intermediate'],
    ['GraphQL', 'Beginner'],
    ['Docker', 'Beginner'],
  ]);
  const j3 = profs([
    ['Python', 'Intermediate'],
    ['Pandas', 'Intermediate'],
    ['Scikit-learn', 'Intermediate'],
    ['PyTorch', 'Intermediate'],
    ['Statistics', 'Intermediate'],
    ['Docker', 'Beginner'],
  ]);
  const j4 = profs([
    ['Python', 'Intermediate'],
    ['SQL', 'Intermediate'],
    ['Pandas', 'Intermediate'],
    ['Power BI', 'Beginner'],
    ['Statistics', 'Intermediate'],
  ]);
  const j5 = profs([
    ['TypeScript', 'Intermediate'],
    ['React', 'Intermediate'],
    ['Node.js', 'Intermediate'],
    ['PostgreSQL', 'Beginner'],
    ['REST APIs', 'Intermediate'],
  ]);
  const j6 = profs([
    ['Java', 'Intermediate'],
    ['Spring Boot', 'Intermediate'],
    ['PostgreSQL', 'Intermediate'],
    ['Redis', 'Beginner'],
    ['Docker', 'Beginner'],
  ]);

  const insertedJobs = await db
    .insert(jobPostings)
    .values([
      {
        companyId: veloceId,
        roleId: rid('Web Developer'),
        title: 'Frontend & Full-Stack Engineering Intern',
        type: 'Internship',
        description:
          'Collaborate with our core platform team to build responsive telemetry dashboards, reusable TypeScript component libraries, and PostgreSQL-backed APIs.',
        requiredSkillIds: j0.ids,
        requiredSkillProficiencies: j0.map,
        stipend: '₹25,000/month',
        stipendAmount: 25000,
        duration: '6 Months',
        location: 'Bengaluru',
        workMode: 'Hybrid',
        deadline: '2026-12-28',
        status: 'Open',
      },
      {
        companyId: veloceId,
        roleId: rid('DevOps Engineer'),
        title: 'Cloud Infrastructure & SRE Intern',
        type: 'Internship',
        description:
          'Automate Kubernetes deployment pipelines, container image hardening, and multi-region observability alerts.',
        requiredSkillIds: j1.ids,
        requiredSkillProficiencies: j1.map,
        stipend: '₹30,000/month',
        stipendAmount: 30000,
        duration: '6 Months',
        location: 'Bengaluru',
        workMode: 'Remote',
        deadline: '2027-01-10',
        status: 'Open',
      },
      {
        companyId: veloceId,
        roleId: rid('Backend Developer'),
        title: 'Associate Backend Engineer (2026 Grad)',
        type: 'Full-Time',
        description:
          'Design high-throughput Node.js/TypeScript ingestion APIs, optimize PostgreSQL queries, and deploy containerized workloads.',
        requiredSkillIds: j2.ids,
        requiredSkillProficiencies: j2.map,
        stipend: '₹9,50,000/year',
        stipendAmount: 950000,
        duration: 'Full-Time',
        location: 'Bengaluru',
        workMode: 'On-site',
        deadline: '2027-01-25',
        status: 'Open',
      },
      {
        companyId: novaId,
        roleId: rid('ML Engineer'),
        title: 'Applied Machine Learning Intern',
        type: 'Internship',
        description:
          'Build demand-forecasting and anomaly-detection models using PyTorch and Scikit-learn with automated MLOps evaluation.',
        requiredSkillIds: j3.ids,
        requiredSkillProficiencies: j3.map,
        stipend: '₹32,000/month',
        stipendAmount: 32000,
        duration: '5 Months',
        location: 'Hyderabad',
        workMode: 'Hybrid',
        deadline: '2026-12-22',
        status: 'Open',
      },
      {
        companyId: novaId,
        roleId: rid('Data Analyst'),
        title: 'Product & Business Data Analyst',
        type: 'Full-Time',
        description:
          'Own SQL metric modeling, executive Power BI dashboards, and statistical experimentation analysis.',
        requiredSkillIds: j4.ids,
        requiredSkillProficiencies: j4.map,
        stipend: '₹7,50,000/year',
        stipendAmount: 750000,
        duration: 'Full-Time',
        location: 'Hyderabad',
        workMode: 'Remote',
        deadline: '2027-01-15',
        status: 'Open',
      },
      {
        companyId: finId,
        roleId: rid('Full Stack Developer'),
        title: 'Merchant Dashboard Engineering Intern',
        type: 'Internship',
        description:
          'Build high-clarity merchant settlement analytics UIs in React/TypeScript alongside real-time Node.js webhook APIs.',
        requiredSkillIds: j5.ids,
        requiredSkillProficiencies: j5.map,
        stipend: '₹28,000/month',
        stipendAmount: 28000,
        duration: '6 Months',
        location: 'Mumbai',
        workMode: 'Hybrid',
        deadline: '2027-01-18',
        status: 'Open',
      },
      {
        companyId: finId,
        roleId: rid('Backend Developer'),
        title: 'Payments Core Backend Engineer',
        type: 'Full-Time',
        description:
          'Engineer idempotent ledger pipelines, distributed Redis locks, and low-latency Java Spring Boot settlement services.',
        requiredSkillIds: j6.ids,
        requiredSkillProficiencies: j6.map,
        stipend: '₹10,50,000/year',
        stipendAmount: 1050000,
        duration: 'Full-Time',
        location: 'Mumbai',
        workMode: 'On-site',
        deadline: '2027-02-05',
        status: 'Open',
      },
    ])
    .returning();

  await db
    .insert(applications)
    .values([
      {
        jobId: insertedJobs[0].id,
        studentProfileId: insertedProfiles[0].id,
        status: 'Shortlisted',
        coverNote: 'Built campus room scheduler in React, TypeScript, and PostgreSQL.',
      },
      {
        jobId: insertedJobs[0].id,
        studentProfileId: insertedProfiles[5].id,
        status: 'Applied',
        coverNote: 'Strong backend TypeScript fundamentals and eager to grow in React.',
      },
      {
        jobId: insertedJobs[1].id,
        studentProfileId: insertedProfiles[2].id,
        status: 'Shortlisted',
        coverNote: 'CKAD certified with hands-on Kubernetes canary controller project.',
      },
      {
        jobId: insertedJobs[1].id,
        studentProfileId: insertedProfiles[0].id,
        status: 'Applied',
        coverNote: 'Interested in broadening my infrastructure and container skills.',
      },
      {
        jobId: insertedJobs[2].id,
        studentProfileId: insertedProfiles[0].id,
        status: 'Applied',
        coverNote: 'Graduating CS senior with production REST & PostgreSQL experience.',
      },
      {
        jobId: insertedJobs[2].id,
        studentProfileId: insertedProfiles[5].id,
        status: 'Applied',
        coverNote: 'Built a token-bucket rate limiter service in Node.js and TypeScript.',
      },
      {
        jobId: insertedJobs[3].id,
        studentProfileId: insertedProfiles[1].id,
        status: 'Selected',
        coverNote: 'Published predictive sensor anomaly detector in PyTorch.',
      },
      {
        jobId: insertedJobs[4].id,
        studentProfileId: insertedProfiles[3].id,
        status: 'Applied',
        coverNote: 'Created retail cohort retention dashboards with SQL and Power BI.',
      },
    ])
    .onConflictDoNothing();
}
