# SkillBridge: Academia-Industry Collaboration Portal

A web platform that connects students, colleges and industry to map skills, match them against real job-role requirements, and streamline internships and placements.

**Live demo:** https://skillbridge-1925.ai.studio

## Problem
Graduates often lack the skills industry needs, colleges have little visibility into current skill demand, and internship and placement processes are scattered across emails, spreadsheets and separate portals.

## Features

### Student
- Skill profile with proficiency levels (Beginner / Intermediate / Advanced)
- Proficiency-aware skill-gap analysis against a target role
- AI-generated learning paths for missing or below-level skills
- Browse opportunities with a skill-match percentage and apply
- Application status tracking

### Recruiter
- Company profile and opportunity posting (internships and full-time roles, in INR)
- Required skills with minimum proficiency levels
- Applicants ranked by skill-match percentage, with matched and missing skills
- Shortlist, select or reject, with status synced to the student

### Placement Officer
- Campus analytics: students, placements, internships, average role readiness
- Campus skill-gap heatmap
- Student directory and profile verification

## Tech Stack
- Frontend: React, Vite, TypeScript
- Backend: Node.js server (`server.ts`)
- Database access: Drizzle ORM
- Auth: Google OAuth with role-based access
- AI: Google Gemini API (learning paths)
- Charts: Recharts

## Run Locally
Prerequisite: Node.js

1. Install dependencies: `npm install --legacy-peer-deps`
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` and `APP_URL=http://localhost:3000`
3. Start the app: `npm run dev`
4. Open `http://localhost:3000`

> Note: Google sign-in and saved data were configured for Google AI Studio, so some features may not work fully on a local run.

## Author
Kanishk N, VSB Engineering College, Karur
