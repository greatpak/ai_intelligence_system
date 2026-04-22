# StuMan — Product Requirements Doc

## Problem Statement
Build an AI education chatbot using Claude and ChatGPT APIs, connected to Moodle (https://moodle-209278-0.cloudclusters.net) for context-aware tutoring — pulling courses, grades, strengths/weaknesses, deadlines, etc. Users sign in with their Moodle credentials.

## Architecture
- **Backend**: FastAPI + MongoDB (motor). JWT bearer auth. `emergentintegrations` for Claude Sonnet 4.5 + GPT-5.2 via Emergent Universal LLM Key. `httpx` client for Moodle Web Services (moodle_mobile_app service).
- **Frontend**: React 19 + Tailwind + shadcn/ui. Neo-brutalist pastel design with Outfit / Figtree fonts.
- **Auth**: Primary = Moodle credentials (`/login/token.php`); Fallback = local admin (`admin@example.com/admin123`).

## User Personas
- **Student** (Moodle-authenticated): wants a tutor that understands their courses, grades, and deadlines.
- **Admin / evaluator** (local login): evaluates the app without Moodle access.

## Core Requirements (static)
1. Sign in with Moodle username/password (service `moodle_mobile_app`).
2. AI tutor chat (Claude Sonnet 4.5 + GPT-5.2) with persisted history.
3. Moodle-grounded chat: course selector + "Ground in Moodle" toggle injects course, grade, and topic context into the system prompt.
4. Model comparison (Claude vs GPT, parallel).
5. Quiz generator (multiple-choice, auto-grade, explanations).
6. Strengths/weaknesses AI analysis from Moodle grades.
7. 7-day study plan from upcoming Moodle deadlines.
8. Dashboard aggregating courses + upcoming + per-course grade snapshot.

## Implemented (2026-02)
- Moodle service layer (`moodle_service.py`): token exchange, `ws_call`, helpers for user info, courses, course contents, grade items, calendar upcoming, assignments, quizzes.
- Backend routes:
  - `POST /api/auth/moodle-login`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
  - `GET /api/moodle/{courses, course/{id}/contents, course/{id}/grades, upcoming, dashboard, insights, study-plan}`
  - `POST /api/conversations`, `GET /api/conversations`, `GET /api/conversations/{id}`, `DELETE /api/conversations/{id}`
  - `POST /api/chat/send` (course_id + use_moodle_context), `POST /api/chat/compare`
  - `POST /api/quiz/generate`
- Frontend pages: Landing, Login (dual-mode), Dashboard, Chat (with course selector), Compare, Quiz, Insights, Study Plan.
- Design: Outfit/Figtree fonts, pastel neo-brutalist palette, thick 2px borders, solid 4px shadows, pressed-button interactions.
- Testing: 25/25 backend tests passing; frontend e2e (auth→dashboard→chat→compare→quiz→logout) verified.

## Backlog
- **P1** — Real Moodle e2e test pass with student credentials.
- **P1** — Per-course strengths/weaknesses drill-down page.
- **P2** — Streaming chat responses (SSE).
- **P2** — Markdown + LaTeX rendering for answers.
- **P2** — Forum discussion summarizer using `mod_forum_get_forum_discussions`.
- **P3** — Offline caching of Moodle data / sync indicator.
- **P3** — Teacher view: class-wide strengths heatmap.

## Next Tasks
1. Collect Moodle student test creds → run positive-path integration tests.
2. Add markdown rendering in chat bubbles (react-markdown).
3. Add per-course insight page (GET `/api/moodle/course/{id}/insights`).
