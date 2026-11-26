# PhishGuard — Testing Report, Academic Outline, Viva Guide & Demonstration

---

## 1. Automated & Integration Verification Summary

| Layer | Command | Latest Observed Result |
| :--- | :--- | :--- |
| **Smart Contract (Hardhat)** | `cd blockchain && npx hardhat test` | **2 passing** (`367ms`): authorized scan recording, retrieval, pagination, event emission; rejection of unauthorized callers, duplicates, modified hashes, invalid scores |
| **Backend REST + ML + RBAC (Pytest)** | `PYTHONPATH=. .venv/bin/pytest backend/tests/test_api.py -v` | **3 passed** (`3.15s`): auth lifecycle + password reset, URL validation + ML inference + ownership + reports, RBAC + threat moderation + notifications + ML health |
| **Frontend TypeScript + Unit Tests (Vitest)** | `cd frontend && npm run typecheck && npm run test` | `tsc --noEmit` **0 errors**; **7 passed (7)** (`171ms`): URL validation rules, LandingPage hero/motto, Login/Register Zod validation, client-side PasswordCheckerPage (`zxcvbn`), AwarenessPage quiz |
| **Frontend Production Bundle** | `cd frontend && npm run build` | `tsc -b && vite build` succeeded cleanly (`3.70s`, output under `frontend/dist/`) |
| **Research Benchmark Runner** | `PYTHONPATH=. .venv/bin/python -m ml.run_experiments` | **Experiments 1–10 completed** against UCI PhiUSIIL evaluation & live Hardhat RPC (`connected: true`, `unauthenticatedDashboardStatus: 401`, `nonAdminAccessStatus: 403`, `malformedUrlStatus: 400`) |
| **Live Proxy & E2E Flow** | Requests through `http://127.0.0.1:5173/api/*` -> `:8000` -> `:8545` | Verified `/api/health` (`200`), register/login + CSRF, URL scan (`Legitimate` `1/100` & `Phishing` `100/100`), bulk scan (`2`), email analyzer, threat report (`201`), Ethereum record (`confirmed`), tx lookup, verify (`True`), tamper demo (`False`, `mismatch`), CSV/JSON report export, dashboard KPIs, notifications, and Matplotlib PNG proxy (`200`) |

---

## 2. IEEE-Style Academic Paper Outline

1. **Title:** *PhishGuard: Tamper-Evident Phishing URL Classification Using Debiased Lexical Machine Learning and Ethereum Smart Contracts*
2. **Abstract:** Summarizes safe non-fetching URL classification using UCI PhiUSIIL, domain-grouped evaluation preventing dataset leakage, and SHA-256 verification anchoring on Solidity `PhishGuardRegistry.sol`.
3. **I. Introduction:** Motivation, phishing threat landscape (URL, email, SMS, QR/quishing), limits of static blocklists and unverified logs.
4. **II. Literature Survey & Problem Statement:** Review of signature blocklists, DOM-crawling classifiers, lexical feature engineering, and immutable blockchain audit logs.
5. **III. System Architecture & Methodology:** Four-tier architecture (React UI -> FastAPI + Argon2/JWT/CSRF -> Scikit-learn Pipeline -> SQLite + Ethereum Hardhat Registry).
6. **IV. Dataset Curation & Debiasing:** Domain-grouped split of 30,000 UCI PhiUSIIL URLs (`70/15/15`), exclusion of collection-bias features, 17 host/lexical signals + domain character n-grams.
7. **V. Experimental Results:** Held-out Logistic Regression vs. Random Forest benchmark (`0.8420` accuracy, `0.9051` ROC-AUC, `0.9110` precision), live API latency (`11.86 ms` avg), and Ethereum gas (`235k–252k` gas).
8. **VI. Security & Integrity Evaluation:** Non-fetching SSRF prevention, URL redaction, off-chain vs. on-chain canonical digest tamper detection (`verifyRecordHash`), RBAC tests.
9. **VII. Limitations & Conclusion:** Honest evaluation of lexical-only scope and future sandbox/L2 directions.

---

## 3. Step-by-Step Viva Demonstration Walkthrough

1. **Start Local Stack:** Run `./scripts/start_local.sh` (starts Hardhat `:8545`, deploys `PhishGuardRegistry.sol`, initializes SQLite, runs FastAPI `:8000`, serves Vite `:5173`).
2. **Landing Page & Auth:** Open `http://localhost:5173`, demonstrate theme toggle, register an analyst account, and observe HttpOnly cookie + CSRF authentication.
3. **URL Scanner (`/scanner`):** Scan a benign URL (`https://www.stanford.edu/`) and a phishing-like URL (`http://paypal-login-security-check.tk/verify/account.php`). Point out the 16 observed features, non-clickable redacted URLs, and risk gauge.
4. **Multi-Vector Tools:** Demonstrate **Bulk Scanner** (batch + CSV export), **Email Analyzer** (extracted link + Reply-To mismatch rule indicators), **QR Scanner** (non-clickable QR decode), and **Password Checker** (client-side `zxcvbn` with zero network traffic).
5. **Blockchain Anchoring & Tamper Simulation (`/blockchain`, `/verification`):** Record the scan on Hardhat Ethereum, copy the real `0x...` transaction hash into Blockchain Explorer, verify matching integrity (`confirmed`), then run the **Tamper Simulation** showing an instant cryptographic `mismatch` if off-chain prediction or risk score is altered.
6. **ML Research Lab (`/ml-analytics`):** Walk through UCI PhiUSIIL class balance, domain-grouped split rationale, Logistic Regression vs. Random Forest metrics, ROC curves, confusion matrices, and Matplotlib charts.
7. **Governance & Reports (`/reports`, `/admin`):** Download printable/CSV/JSON forensic reports, and log in with a CLI-provisioned admin account (`python -m backend.app.cli create-admin ...`) to moderate a community threat report and inspect the audit trail.

---

## 4. Common Viva Questions & Direct Answers

- **Q1: Does PhishGuard visit submitted phishing URLs to inspect page HTML?**  
  *No.* PhishGuard never opens outbound HTTP/DNS sockets or headless browsers to user-submitted URLs, eliminating SSRF risk and victim IP leakage. Classification operates purely on normalized lexical, structural, and character n-gram features.
- **Q2: Why did you use a domain-grouped split instead of a random row split?**  
  A random row split places pages from the same domain in both training and test sets, artificially inflating scores. `GroupShuffleSplit` on the registrable domain ensures unseen domains in testing.
- **Q3: Why anchor hashes on Ethereum instead of storing full URLs on-chain?**  
  Full URLs expose sensitive parameters/victim tokens permanently on an immutable ledger and inflate calldata gas costs. Storing canonical SHA-256 `urlHash`, `scanIdHash`, and `recordHash` proves data integrity privacy-preservingly.
- **Q4: If a blockchain transaction verifies `True`, does that prove the ML prediction is 100% accurate?**  
  No — it cryptographically proves that the scan metadata (`scanId`, `urlHash`, prediction, probability, risk score, model version, timestamp) stored in SQLite has **not been tampered with** since the Ethereum record was committed.
- **Q5: How do you protect authentication sessions against XSS and CSRF?**  
  JWT access and refresh tokens are stored in `HttpOnly`, `SameSite=Lax` cookies rather than `localStorage`, paired with rotating SHA-256 hashed refresh sessions in SQLite and double-submit `X-CSRF-Token` validation on state-mutating requests.
