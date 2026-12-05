export type UserRole = 'student' | 'admin' | 'recruiter';
export type SkillProficiency = 'Beginner' | 'Intermediate' | 'Advanced';
export type ApplicationStatus = 'Applied' | 'Shortlisted' | 'Selected' | 'Rejected';
export type PlacementStatus = 'Seeking' | 'Internship' | 'Placed';
export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';
export type JobStatus = 'Draft' | 'Open' | 'Closed';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  isDemoMode?: boolean;
  demoCompanyId?: number;
}

export interface SkillItem {
  id: number;
  name: string;
  category: string;
}

export interface RoleItem {
  id: number;
  title: string;
  description: string;
  avgSalary: string;
  requiredSkillIds: number[];
  requiredSkillProficiencies?: Record<string, SkillProficiency>;
}

export interface CatalogData {
  skills: SkillItem[];
  roles: RoleItem[];
}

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

export interface StudentProfileData {
  id: number;
  userId: number;
  college: string;
  branch: string;
  year: number;
  cgpa: string;
  targetRoleId: number | null;
  projects: StudentProject[];
  certifications: StudentCertification[];
  resumeName: string | null;
  resumeDataUrl: string | null;
  isVerified: boolean;
  placementStatus: PlacementStatus;
}

export interface StudentSkillRecord {
  id: number;
  skillId: number;
  proficiency: SkillProficiency;
  skillName: string;
  category: string;
}

export interface StudentJobPosting {
  id: number;
  companyId: number;
  roleId: number | null;
  title: string;
  type: 'Internship' | 'Full-Time';
  description: string;
  requiredSkillIds: number[];
  requiredSkillProficiencies?: Record<string, SkillProficiency>;
  stipend: string;
  stipendAmount?: number | null;
  duration: string;
  location: string;
  workMode: WorkMode;
  deadline: string;
  status: JobStatus;
  companyName: string;
  companyIndustry: string;
  companyLocation: string;
  matchPercentage: number;
  matchedSkillIds: number[];
  missingSkillIds: number[];
  applicationStatus: ApplicationStatus | null;
  appliedAt: string | null;
}

export interface StudentApplicationRecord {
  id: number;
  jobId: number;
  status: ApplicationStatus;
  coverNote: string;
  appliedAt: string;
  jobTitle: string;
  jobType: string;
  stipend: string;
  location: string;
  companyName: string;
  matchPercentage: number;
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

export interface SavedLearningPath {
  id?: number;
  roleId: number;
  roleTitle: string;
  totalEstimatedTime: string;
  totalSteps: number;
  steps: LearningPathStep[];
  updatedAt: string;
}

export interface StudentDashboardPayload {
  user: AuthUser;
  profile: StudentProfileData;
  skills: StudentSkillRecord[];
  jobs: StudentJobPosting[];
  applications: StudentApplicationRecord[];
  learningPaths: SavedLearningPath[];
}

export interface CompanyProfile {
  id: number;
  recruiterUserId: number;
  name: string;
  industry: string;
  website: string;
  location: string;
  description: string;
  size: string;
}

export interface RankedApplicantRecord {
  applicationId: number;
  status: ApplicationStatus;
  coverNote: string;
  appliedAt: string;
  studentProfileId: number;
  studentName: string;
  studentEmail: string;
  college: string;
  branch: string;
  year: number;
  cgpa: string;
  isVerified: boolean;
  resumeName: string | null;
  resumeDataUrl: string | null;
  matchPercentage: number;
  matchedSkillIds: number[];
  missingSkillIds: number[];
  skills: Array<{ id: number; name: string; proficiency: SkillProficiency }>;
}

export interface RecruiterPosting {
  id: number;
  companyId: number;
  roleId: number | null;
  title: string;
  type: 'Internship' | 'Full-Time';
  description: string;
  requiredSkillIds: number[];
  requiredSkillProficiencies: Record<string, SkillProficiency>;
  stipend: string;
  stipendAmount: number | null;
  duration: string;
  location: string;
  workMode: WorkMode;
  deadline: string;
  status: JobStatus;
  createdAt: string;
  applicants: RankedApplicantRecord[];
}

export interface RecruiterDashboardPayload {
  user: AuthUser;
  company: CompanyProfile;
  postings: RecruiterPosting[];
}

export interface AdminStats {
  totalStudents: number;
  verifiedStudents: number;
  placedCount: number;
  internshipCount: number;
  placementRate: number;
  internshipRate: number;
  openPostingsCount: number;
  totalApplications: number;
  avgReadiness: number;
}

export interface SkillGapHeatmapRow {
  skillId: number;
  skillName: string;
  category: string;
  missingCount: number;
  affectedPercentage: number;
}

export interface BranchBreakdownRow {
  branch: string;
  total: number;
  placed: number;
  internship: number;
  seeking: number;
}

export interface AdminStudentRow {
  profileId: number;
  userId: number;
  name: string;
  email: string;
  college: string;
  branch: string;
  year: number;
  cgpa: string;
  targetRoleId: number | null;
  targetRoleTitle: string;
  readinessScore: number;
  isVerified: boolean;
  placementStatus: PlacementStatus;
  resumeName: string | null;
  skills: Array<{ skillId: number; name: string; proficiency: SkillProficiency }>;
  projectsCount: number;
  certificationsCount: number;
  applicationsCount: number;
}

export interface AdminDashboardPayload {
  stats: AdminStats;
  skillGapHeatmap: SkillGapHeatmapRow[];
  branchBreakdown: BranchBreakdownRow[];
  students: AdminStudentRow[];
}
