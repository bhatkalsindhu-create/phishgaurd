# PhishGuard — System Requirements, Architecture & Design Diagrams

**Project Title:** Intelligent Phishing Detection and Blockchain-Based Threat Verification System  
**Motto:** *Detect intelligently. Verify securely. Browse confidently.*

---

## 1. Abstract
PhishGuard is a full-stack academic cybersecurity application designed to analyze suspicious URLs without executing remote scripts or visiting attacker-controlled infrastructure, classify phishing likelihood via Scikit-learn pipelines trained on the UCI PhiUSIIL Phishing URL Dataset, and record canonical SHA-256 verification digests onto an Ethereum smart contract (`PhishGuardRegistry.sol`) for tamper-evident verification. Beyond single URL scanning, the platform integrates bulk batch processing, email snippet analysis, QR link decoding (`@zxing/browser`), client-side password strength estimation (`zxcvbn`), cybersecurity awareness training with a 15-question assessment, community threat reporting, printable security reports, notifications, and role-based administrative moderation.

---

## 2. System Requirements Specification (SRS)

### 2.1 Functional Requirements
- **FR1 Authentication & Session Security:** Registration, login, logout, password reset request/confirmation, refresh token rotation via HttpOnly cookies, and CSRF validation (`X-CSRF-Token`) for cookie-backed sessions.
- **FR2 Single & Bulk URL Detection:** URL syntax and SSRF validation (`http://` and `https://` only), extraction of deterministic lexical and domain characteristics without remote fetching, ML inference (`Legitimate` / `Phishing`, phishing probability, risk score 0–100, risk category), and persistent storage of redacted URLs (`hxxps://...`) + `urlHash`.
- **FR3 Multi-Vector Analysis:** Bulk file/multiline scanning with downloadable CSV export; email snippet URL extraction paired with rule-based impersonation indicators; local QR image & webcam decoding via ZXing into a non-clickable preview before ML scanning.
- **FR4 Ethereum Threat Anchoring & Integrity Verification:** Deterministic canonical serialization and SHA-256 digest (`recordHash`) anchored on `PhishGuardRegistry.sol` via Web3.py; Explorer lookup by transaction hash and Integrity Verification comparing live database values, recomputed hashes, and smart contract storage (`verifyRecordHash`), including an educational tamper-simulation tool.
- **FR5 User Governance, Reports & Analytics:** Searchable/filterable Scan History with off-chain delete; printable and JSON/CSV audit reports; persistent notifications; user profile/preferences management and account deletion; community threat reporting; Admin Console (`admin` role) for user activation, threat moderation, and audit logging; ML Research Lab displaying real training metrics and Experiments 1–10.

### 2.2 Non-Functional Requirements
- **Safety:** Zero automated HTTP requests or headless rendering against user-submitted URLs; every stored URL redacted to `hxxp://` / `hxxps://` and displayed as non-clickable text.
- **Honesty:** No synthetic ML accuracies, fabricated predictions, mock blockchain transaction hashes, or fake community statistics. When any service is offline, explicit error/offline states are displayed.
- **Security:** Argon2id password hashing, constant-time token comparisons, SHA-256 hashed refresh/reset tokens in SQLite, per-route rate limiting (`RateLimitMiddleware`), strict security headers, and RBAC route enforcement (`get_current_user`, `require_admin`).
- **Usability:** Dark `#060914` and light theme support, keyboard-accessible dialogs, skeleton loaders, responsive mobile sidebar, and print stylesheet (`@media print`).

---

## 3. System Architecture Diagram

```mermaid
flowchart LR
    U[Analyst / Student / Admin Browser] -->|HTTPS / Vite Proxy /api| API[FastAPI REST API & Auth Middleware]
    API -->|Argon2id + HttpOnly JWT + CSRF| AUTH[Auth & RBAC Layer]
    API -->|Non-fetching Feature Extraction| FE[ml/feature_extraction.py]
    FE --> ML[Scikit-learn Active Pipeline\nJoblib Artifacts]
    API -->|SQLAlchemy ORM| DB[(SQLite phishguard.db)]
    API -->|Web3.py Transaction & Call| BC[Hardhat Local Ethereum Node\nPhishGuardRegistry.sol]
    ML -->|Metrics & Charts| EXP[ml/metrics.json & ml/experiments/*.png]
```

---

## 4. Data Flow Diagrams (DFD)

### 4.1 Level-0 Context DFD
```mermaid
flowchart TD
    USER[Authenticated Analyst] -->|Submits URL / Email / QR URL| PG((PhishGuard Platform))
    PG -->|ML Verdict + Risk Score + Features| USER
    ADMIN[Security Administrator] -->|Moderates Reports / Manages Users| PG
    PG -->|Audit Logs + Platform Health| ADMIN
    PG -->|recordScanTx / verifyRecordHash| ETH[(Ethereum Smart Contract)]
    ETH -->|Tx Hash + Block Number + Digest| PG
```

### 4.2 Level-1 Scanning & Verification DFD
```mermaid
flowchart TD
    S1[1. Validate URL Scheme & SSRF Rules] --> S2[2. Extract Lexical & Host Features]
    S2 --> S3[3. ML Inference Predict Proba]
    S3 --> S4[4. Redact URL & Compute SHA-256 urlHash]
    S4 --> D1[(SQLite: scans table)]
    D1 --> S5[5. Serialize Canonical JSON & Compute recordHash]
    S5 --> S6[6. Web3.py recordScan on PhishGuardRegistry.sol]
    S6 --> D2[(SQLite: blockchain_records table)]
    D1 --> S7[7. Integrity Verifier Recomputes Hash & Compares On-Chain]
    S6 --> S7
```

---

## 5. Use Case & Sequence Diagrams

### 5.1 Use Case Diagram
```mermaid
flowchart LR
    GUEST([Guest Visitor]) --> UC1[View Landing / ML Lab / Awareness Quiz / Password Checker]
    USER([Authenticated User]) --> UC2[Scan Single URL, Bulk Batch, Email, QR]
    USER --> UC3[Anchor Scan Digest on Ethereum & Verify Integrity]
    USER --> UC4[Export Audit Reports & Manage Notifications/Profile]
    USER --> UC5[Submit Community Threat Report]
    ADMIN([Administrator]) --> UC6[Manage Users Activate/Promote/Disable]
    ADMIN --> UC7[Moderate Threat Reports & Inspect Audit Trail]
```

### 5.2 Sequence Diagram — URL Scan + On-Chain Anchoring
```mermaid
sequenceDiagram
    actor Analyst
    participant UI as React ScannerPage
    participant API as FastAPI /api/scans/url & /blockchain
    participant ML as Scikit-learn Pipeline
    participant DB as SQLite
    participant EVM as PhishGuardRegistry.sol

    Analyst->>UI: Submit suspicious URL
    UI->>API: POST /api/scans/url (Cookie + X-CSRF-Token)
    API->>ML: Extract host/lexical features & predict_proba()
    ML-->>API: Prediction + probability + characteristics
    API->>DB: Save redacted Scan + Notification
    API-->>UI: 201 ScanResult (off-chain status)
    Analyst->>UI: Click "Save to Blockchain"
    UI->>API: POST /api/blockchain/record/{scanId}
    API->>API: Canonical JSON -> SHA-256 recordHash
    API->>EVM: recordScan(scanIdHash, urlHash, recordHash, pred, score)
    EVM-->>API: Receipt (txHash, blockNumber, gasUsed)
    API->>DB: Save BlockchainRecord (status=confirmed)
    API-->>UI: Confirmed on-chain transaction receipt
```

---

## 6. Entity-Relationship Diagram (SQLAlchemy Schema)

```mermaid
erDiagram
    USERS ||--o| USER_PREFERENCES : has
    USERS ||--o{ REFRESH_SESSIONS : holds
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    USERS ||--o{ SCANS : executes
    USERS ||--o{ THREAT_REPORTS : submits
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ QUIZ_RESULTS : completes
    USERS ||--o{ ADMIN_AUDIT_LOGS : writes
    SCANS ||--o| BLOCKCHAIN_RECORDS : anchored_by
    SCANS ||--o{ THREAT_REPORTS : linked_to

    USERS {
        string id PK
        string full_name
        string email UK
        string password_hash
        string role
        boolean is_active
        datetime created_at
    }
    SCANS {
        string id PK
        string user_id FK
        string scan_type
        string hostname
        text redacted_url
        string url_hash
        string prediction
        float phishing_probability
        int risk_score
        string risk_level
        string model_version
        datetime created_at
    }
    BLOCKCHAIN_RECORDS {
        string id PK
        string scan_id UK
        string scan_id_hash
        string url_hash
        string record_hash
        string transaction_hash UK
        int block_number
        int chain_id
        string status
    }
```
