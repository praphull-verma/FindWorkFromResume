# ResumePilot v2

**Fully automated job search and application assistant.**

Parse resumes, discover jobs from 15+ real sources, score & rank matches, generate tailored application materials, automate form submission via Playwright, and track everything from a premium dashboard.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Install Playwright browsers (first time only)
npx playwright install chromium

# 3. Start the server
npm start

# 4. Open the dashboard
# → http://localhost:3000
```

For development with auto-reload:
```bash
npm run dev
```

## Features

### Resume Intelligence
- **Multi-format parsing**: Paste text or upload PDF
- **150+ skill recognition**: With synonym matching (e.g., "k8s" → "Kubernetes")
- **Section detection**: Education, experience, projects, certificates, links
- **Seniority inference**: From title keywords or years of experience
- **Profile strength meter**: Shows what's missing for a strong application

### Job Discovery (15+ Real Sources)
| Source | Type | Jobs |
|--------|------|------|
| RemoteOK | JSON API | Remote tech jobs |
| We Work Remotely | RSS Feed | Remote jobs |
| Remotive | JSON API | Curated remote jobs |
| Jobicy | JSON API | Remote jobs worldwide |
| Himalayas | JSON API | Remote jobs with company data |
| Working Nomads | JSON API | Remote jobs by category |
| Findwork | JSON API | Developer jobs |
| Arbeitnow | JSON API | European tech jobs |
| HN Who's Hiring | JSON API | Hacker News job threads |
| Greenhouse ATS | Public API | 30+ company boards (Airbnb, Stripe, Figma...) |
| Lever ATS | Public API | 15+ company boards (Netflix, OpenAI, Vercel...) |
| Ashby ATS | GraphQL | Company job boards |
| Custom RSS | RSS/Atom | Any RSS feed URL |

### Scoring & Ranking
6-factor weighted scoring (100 points max):
- **Skill match** (35pts): Resume skills vs job requirements
- **Title match** (20pts): Target role vs job title
- **Location** (15pts): Work mode and location preferences
- **Seniority** (10pts): Experience level alignment
- **Recency** (10pts): Newer postings score higher
- **Preferences** (10pts): Salary, industry, technology match

Every score includes a human-readable explanation with reasons and warnings.

### Draft Generation
For each job, generates:
- Tailored resume summary
- Role-specific bullet point suggestions
- **3 cover letter styles**: Formal, conversational, technical
- Keyword gap analysis with suggestions
- Short-answer templates (why this role, salary, start date)
- Application readiness checklist

### Browser Automation (Playwright)
- **Portal adapters**: Greenhouse, Lever, generic (auto-detected)
- **Intelligent field mapper**: Discovers form fields via labels, placeholders, aria-labels
- **3 modes**: Dry-run (no browser), Preview (fill, don't submit), Submit
- **CAPTCHA/OTP detection**: Pauses and prompts user for manual steps
- **Screenshot capture**: On failures and confirmations
- **Login handling**: Detects login screens, fills credentials

### Scheduled Scanning
- Configurable scan intervals (default: 6 hours)
- Auto-scores discovered jobs against your profile
- Auto-drafts applications for top matches (score ≥ 70%)
- Browser + toast notifications for new matches

### Submission Queue
- FIFO queue with priorities
- Exponential backoff retries (3 attempts)
- Idempotency checks (no duplicate submissions)
- Status tracking: Queued → Submitting → Submitted/Failed/Paused

### Storage & Security
- **Structured JSON files**: Atomic writes with temp-file rename
- **Separate data collections**: Profile, jobs, drafts, applications, submissions, configs, logs
- **Sensitive data masking**: Passwords/tokens masked in logs and API responses
- **Export/import**: Full data backup as JSON

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check + scheduler status |
| POST | `/api/resume/analyze` | Parse resume and score against jobs |
| POST | `/api/jobs/search` | Search jobs across all sources |
| GET | `/api/jobs` | List cached jobs with filters |
| GET | `/api/jobs/:id` | Get job details with score |
| POST | `/api/drafts` | Generate application draft |
| GET | `/api/drafts` | List all drafts |
| POST | `/api/applications` | Create application record |
| GET | `/api/applications` | List applications |
| POST | `/api/applications/:id/submit` | Submit via automation |
| PATCH | `/api/applications/:id/status` | Update status |
| POST | `/api/scan` | Trigger manual scan |
| GET | `/api/scan/status` | Scheduler status |
| POST | `/api/scan/configure` | Configure scheduler |
| GET | `/api/queue` | Queue status |
| POST | `/api/queue/submit` | Add to queue |
| GET | `/api/logs` | Query audit logs |
| GET | `/api/runs` | Scan run summaries |
| GET | `/api/profile` | Get candidate profile |
| PATCH | `/api/profile` | Update profile |
| GET | `/api/settings` | Get settings |
| PATCH | `/api/settings` | Update settings |
| POST | `/api/export` | Export all data |
| POST | `/api/import` | Import data backup |

## Testing

```bash
# Run all tests
npm test

# Run individual test suites
npm run test:parser
npm run test:scorer
npm run test:normalizer
npm run test:drafts
```

## Configuration

Copy `.env.example` to `.env` and customize:

```env
PORT=3000
SCAN_INTERVAL_HOURS=6
MAX_RETRIES=3
BROWSER_HEADLESS=true
SCREENSHOTS_DIR=data/screenshots
LOG_LEVEL=info
```

## Project Structure

```
copilot/
├── server.js                    # Entry point
├── src/
│   ├── router.js                # 25+ API endpoints
│   ├── middleware.js             # Body parsing, CORS, validation
│   ├── resume/
│   │   ├── parser.js            # Multi-format resume parsing
│   │   ├── profile-builder.js   # Candidate profile construction
│   │   └── tailoring.js         # Cover letters, bullets, Q&A
│   ├── jobs/
│   │   ├── discovery.js         # Search orchestrator
│   │   ├── adapters/            # RSS, ATS adapters
│   │   ├── normalizer.js        # Schema normalization
│   │   ├── deduplicator.js      # Cross-source dedup
│   │   └── cache.js             # TTL cache
│   ├── scoring/
│   │   ├── scorer.js            # 6-factor scoring
│   │   └── explainer.js         # Human-readable explanations
│   ├── drafts/
│   │   ├── generator.js         # Application draft generation
│   │   └── versioning.js        # Draft versions
│   ├── automation/
│   │   ├── engine.js            # Playwright orchestrator
│   │   ├── field-mapper.js      # Form field discovery
│   │   ├── captcha-handler.js   # CAPTCHA/OTP detection
│   │   └── portal-adapters/     # Greenhouse, Lever, generic
│   ├── queue/
│   │   ├── scheduler.js         # Scan scheduler
│   │   ├── submission-queue.js  # Retry queue
│   │   └── run-summary.js       # Batch summaries
│   ├── storage/
│   │   ├── store.js             # JSON file store
│   │   ├── schemas.js           # Validation
│   │   └── export-import.js     # Backup
│   ├── logging/
│   │   ├── audit-log.js         # Action logging
│   │   └── screenshots.js       # Failure captures
│   └── security/
│       ├── secrets.js           # Env config
│       └── masking.js           # Data masking
├── tests/                       # Unit tests
├── data/                        # Persistent storage
├── index.html                   # Dashboard
├── styles.css                   # Premium dark theme
└── app.js                       # Frontend SPA
```

## Important Constraints

- **No CAPTCHA bypassing**: Automation pauses at CAPTCHA/OTP and asks user to complete manually
- **Respects site terms**: Uses public APIs and feeds where permitted
- **No hardcoded credentials**: All secrets via environment variables
- **Data stays local**: Everything stored on your machine in `data/`

## Migration from v1

The v2 server automatically migrates your existing `data/applications.json` to the new format on first startup. No manual action needed.

## License

Private project — not for distribution.
