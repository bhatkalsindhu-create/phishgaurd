# PhishGuard Development Checklist

## Phase 1 — Foundation
- [x] Inspect existing workspace and preserve working architecture
- [x] Upgrade backend & frontend dependencies (SQLAlchemy, Argon2, PyJWT, TanStack Query, RHF, Zod, ZXing, zxcvbn, Vitest)
- [x] Implement SQLAlchemy relational schema & automatic Phase-1 legacy schema upgrade in `session.py`
- [x] Implement Argon2id + JWT + HttpOnly cookie + CSRF authentication & role-based access control
- [x] Create admin creation CLI command (`backend/app/cli.py`)
- [x] Establish Vite `/api` proxy & dark/light `#060914` design system

## Phase 2 — Genuine Machine Learning
- [x] Consolidate shared `ml/feature_extraction.py` module
- [x] Preprocess UCI PhiUSIIL Phishing URL Dataset with domain-grouped split (`0 = legitimate`, `1 = phishing`)
- [x] Train and compare Logistic Regression and Random Forest on validation F1-score & held-out test set
- [x] Export `ml/models/`, `ml/metrics.json`, and Matplotlib experiment charts in `ml/experiments/`

## Phase 3 — Core Cybersecurity Application
- [x] Implement `/scanner` with 16 observed URL characteristics, risk level categories, download report, and disclaimers
- [x] Implement `/history` with user ownership, filters, CSV export, and off-chain delete
- [x] Implement `/dashboard` with 8 KPI cards and live charts
- [x] Implement `/reports` with printable view and CSV/JSON export

## Phase 4 — Genuine Blockchain
- [x] Upgrade `PhishGuardRegistry.sol` with `scanIdHash`, `urlHash`, `recordHash`, authorized recorders, duplicate prevention, and pagination
- [x] Write comprehensive Hardhat smart contract tests (`2 passing`)
- [x] Deploy contract to local Hardhat node and integrate via Web3.py
- [x] Implement `/blockchain` Explorer & `/verification` Integrity Verification tamper demonstration

## Phase 5 — Additional Security Features
- [x] Implement `/bulk-scanner` (TXT/CSV upload, progress, cancel, CSV export, batch blockchain recording)
- [x] Implement `/email-analyzer` (URL extraction + ML scan + rule-based indicators)
- [x] Implement `/qr-scanner` (image upload + camera scan via ZXing, non-clickable decode)
- [x] Implement `/threat-intelligence` (community reports, categories, trends, admin moderation)
- [x] Implement `/password-checker` (client-side `zxcvbn` + CSPRNG generator)
- [x] Implement `/awareness` (educational portal + 15-question quiz + persistent quiz history)

## Phase 6 — Complete Platform
- [x] Implement `/admin` (aggregate stats, user management, threat moderation, audit logs, system health)
- [x] Implement `/notifications`, `/profile`, `/settings`
- [x] Implement `/ml-analytics` research lab & reproducible Experiments 1–10
- [x] Complete `/about` page, startup scripts (`scripts/setup.sh`, `start_local.sh`, `start_local.ps1`), and comprehensive Mermaid documentation in `docs/`

## Phase 7 — Final Quality Assurance
- [x] Run backend Pytest suite (`3 passed`)
- [x] Run Hardhat smart contract tests (`2 passing`)
- [x] Run frontend Vitest unit tests (`7 passed`)
- [x] Build frontend production bundle (`tsc --noEmit` & `tsc -b && vite build` clean)
- [x] Perform full E2E API + Blockchain proxy verification through `http://127.0.0.1:5173/api/*`
- [ ] Attempt live browser inspection via Chrome DevTools subagent *(blocked on host: missing `/Users/jeevithp/Library/Application Support/Google/Chrome/DevToolsActivePort`)*
