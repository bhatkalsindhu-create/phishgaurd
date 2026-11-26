import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Blocks,
  BookMarked,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  Edit3,
  Globe,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { GlassCard, StatusBadge } from '@/components';
import { useToast } from '@/context/ToastContext';

interface TeamMember {
  id: string;
  name: string;
  role: string;
  academicId: string;
  focus: string;
}

const TEAM_STORAGE_KEY = 'phishguard_team_members_v2';

const DEFAULT_TEAM: TeamMember[] = [
  {
    id: 'member-1',
    name: 'Team Member 1',
    role: 'ML & Feature Engineering Lead',
    academicId: 'Roll No. / ID (Editable)',
    focus: 'UCI PhiUSIIL curation, debiased host features, Scikit-learn evaluation',
  },
  {
    id: 'member-2',
    name: 'Team Member 2',
    role: 'Backend & Security Architect',
    academicId: 'Roll No. / ID (Editable)',
    focus: 'FastAPI, SQLAlchemy SQLite, Argon2id, HttpOnly JWT + CSRF, RBAC',
  },
  {
    id: 'member-3',
    name: 'Team Member 3',
    role: 'Blockchain & Smart Contract Developer',
    academicId: 'Roll No. / ID (Editable)',
    focus: 'PhishGuardRegistry.sol, Hardhat node & Web3.py SHA-256 verification',
  },
  {
    id: 'member-4',
    name: 'Team Member 4',
    role: 'Frontend & Cybersecurity UX Lead',
    academicId: 'Roll No. / ID (Editable)',
    focus: 'React 18, TypeScript, Tailwind CSS, Recharts, Vitest & accessibility',
  },
];

const PIPELINE_NODES = [
  {
    step: '01',
    title: 'React + TypeScript UI',
    icon: Globe,
    detail:
      'Collects URLs, batches, email text, or decoded QR links in a non-executable UI with Zod syntax validation and zero raw HTML execution.',
  },
  {
    step: '02',
    title: 'FastAPI + JWT/CSRF Guard',
    icon: Lock,
    detail:
      'Authenticates sessions via HttpOnly cookies and X-CSRF-Token checks, enforces per-route rate limits, and rejects SSRF/unsafe schemes.',
  },
  {
    step: '03',
    title: 'Deterministic Extractor',
    icon: Cpu,
    detail:
      'Computes lexical structure, IP literals, Punycode/IDN hints, registrable domain signals, entropy, and brand impersonation heuristics without fetching the URL.',
  },
  {
    step: '04',
    title: 'Scikit-learn Classifier',
    icon: BrainCircuit,
    detail:
      'Executes real trained TF-IDF + feature pipelines (Logistic Regression / Random Forest selected on domain-grouped UCI PhiUSIIL validation F1).',
  },
  {
    step: '05',
    title: 'SQLite Audit Store',
    icon: Database,
    detail:
      'Persists redacted URLs (hxxps://...), SHA-256 urlHash, observed characteristics, prediction scores, and user notifications in SQLAlchemy SQLite.',
  },
  {
    step: '06',
    title: 'Ethereum Registry',
    icon: Blocks,
    detail:
      'Serializes canonical scan fields to SHA-256 recordHash and anchors proof via Web3.py onto PhishGuardRegistry.sol for tamper-evident verification.',
  },
];

const COMPARISON_ROWS = [
  {
    dimension: 'Detection Strategy',
    existing: 'Static blocklists or naive keyword rules that miss zero-day domains',
    proposed: 'Debiased Scikit-learn pipeline trained on 30,000 UCI PhiUSIIL URLs',
  },
  {
    dimension: 'Link Inspection Safety',
    existing: 'Automated crawlers that fetch attacker servers or leak IP telemetry',
    proposed: 'Zero live HTTP fetching — pure offline lexical & cryptographic inspection',
  },
  {
    dimension: 'Audit Integrity',
    existing: 'Mutable database logs vulnerable to silent post-incident tampering',
    proposed: 'Canonical SHA-256 record digests anchored to Ethereum PhishGuardRegistry.sol',
  },
  {
    dimension: 'Platform Scope',
    existing: 'Single input box with no user history, education, or community workflows',
    proposed: 'URL, bulk CSV/batch, email analyzer, QR scanner, reports, RBAC, and training',
  },
];

const REFERENCES = [
  {
    title: 'PhiUSIIL Phishing URL Dataset — UCI Machine Learning Repository',
    meta: 'Prasad, A., & Chandra, S. (2024). DOI: 10.24432/C55D0Q (CC BY 4.0)',
    url: 'https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset',
  },
  {
    title: 'Solidity & Hardhat Smart Contract Verification Architecture',
    meta: 'Ethereum Foundation & Nomic Foundation Hardhat Documentation',
    url: 'https://docs.soliditylang.org/',
  },
  {
    title: 'OWASP Authentication & Anti-Phishing Security Guidelines',
    meta: 'OWASP Cheat Sheet Series (JWT, CSRF, Input Validation, Password Storage)',
    url: 'https://cheatsheetseries.owasp.org/',
  },
  {
    title: 'NIST SP 800-63B Digital Identity & Password Composition Guidance',
    meta: 'National Institute of Standards and Technology',
    url: 'https://pages.nist.gov/800-63-3/sp800-63b.html',
  },
];

export function AboutPage() {
  const { showToast } = useToast();
  const [selectedNode, setSelectedNode] = useState(0);
  const [editingTeam, setEditingTeam] = useState(false);
  const [team, setTeam] = useState<TeamMember[]>(() => {
    try {
      const saved = window.localStorage.getItem(TEAM_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_TEAM;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(team));
    } catch {
      // ignore storage errors
    }
  }, [team]);

  const activeNode = PIPELINE_NODES[selectedNode];

  return (
    <div className="space-y-6">
      <GlassCard accent="cyan" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant="info" label="Academic Cybersecurity Capstone Platform" />
          <StatusBadge variant="success" label="Full-Stack ML + Ethereum" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          PhishGuard: Intelligent Phishing Detection and Blockchain-Based Threat Verification System
        </h1>
        <p className="text-sm font-medium text-accent-primary">
          Motto: Detect intelligently. Verify securely. Browse confidently. — Your intelligent defense
          against digital deception.
        </p>
        <p className="text-sm leading-relaxed text-text-secondary">
          <strong>Abstract:</strong> Phishing attacks remain one of the most pervasive vectors for
          credential theft and financial fraud. PhishGuard combines supervised machine learning on
          lexical and host-structural features with an Ethereum smart-contract registry (`PhishGuardRegistry.sol`)
          to classify suspicious URLs safely without visiting remote hosts and to guarantee tamper-evident
          verification of forensic scan records.
        </p>
      </GlassCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <h2 className="text-lg font-semibold text-text-primary">Problem Statement & Motivation</h2>
          <p className="text-sm leading-relaxed text-text-secondary">
            Conventional signature blocklists lag behind newly registered disposable phishing domains
            and obfuscated redirects. Meanwhile, naive ML models trained on raw datasets often inherit
            label biases (such as path depth or protocol presence), misclassifying deep legitimate
            documentation URLs. Furthermore, centralized scan logs provide no cryptographic proof that
            recorded verdicts have not been modified after an audit.
          </p>
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="text-lg font-semibold text-text-primary">Core Project Objectives</h2>
          <ul className="space-y-2 text-sm text-text-secondary">
            {[
              'Classify suspicious URLs purely from safe lexical, structural, and character n-gram properties — zero network fetches to user-submitted targets.',
              'Train and benchmark Logistic Regression and Random Forest pipelines on domain-grouped UCI PhiUSIIL splits.',
              'Compute canonical SHA-256 hashes of scan records and anchor proofs to an append-only Ethereum smart contract.',
              'Provide full user workspaces: bulk scanning, email snippet analysis, QR decoding, password entropy checking, awareness training, and RBAC moderation.',
            ].map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      </div>

      <GlassCard className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-text-primary">
              Interactive 6-Stage System Architecture Pipeline
            </h2>
            <p className="text-xs text-text-muted">
              Select any node below to inspect how URL data flows from client validation to Ethereum
              verification.
            </p>
          </div>
          <Link
            to="/ml-analytics"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-primary hover:underline"
          >
            Inspect Live ML Metrics <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PIPELINE_NODES.map((node, idx) => {
            const Icon = node.icon;
            const isSelected = selectedNode === idx;
            return (
              <button
                key={node.step}
                type="button"
                onClick={() => setSelectedNode(idx)}
                className={`rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? 'border-accent-primary bg-accent-primary/10 shadow-glow-cyan'
                    : 'border-border-subtle bg-bg-secondary/60 hover:border-accent-primary/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-accent-primary">STAGE {node.step}</span>
                  <Icon className="h-4 w-4 text-accent-primary" />
                </div>
                <h3 className="mt-2 text-sm font-semibold text-text-primary">{node.title}</h3>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-accent-primary/30 bg-bg-secondary/70 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-primary">
            <ShieldCheck className="h-4 w-4" />
            Stage {activeNode.step}: {activeNode.title}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{activeNode.detail}</p>
        </div>
      </GlassCard>

      <GlassCard className="space-y-4">
        <h2 className="text-lg font-semibold text-text-primary">
          Existing Systems vs. PhishGuard Architecture
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border-subtle text-xs uppercase tracking-wider text-text-muted">
              <tr>
                <th className="py-2.5 pr-4">Capability</th>
                <th className="py-2.5 pr-4">Conventional Systems</th>
                <th className="py-2.5">PhishGuard Proposed Approach</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/60">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.dimension}>
                  <td className="py-3 pr-4 font-medium text-text-primary">{row.dimension}</td>
                  <td className="py-3 pr-4 text-xs text-text-muted sm:text-sm">{row.existing}</td>
                  <td className="py-3 text-xs text-accent-primary sm:text-sm">{row.proposed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <h2 className="text-lg font-semibold text-text-primary">Technology Stack Summary</h2>
          <div className="space-y-2.5 text-xs sm:text-sm">
            {[
              ['Frontend', 'React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, TanStack Query, React Hook Form + Zod, zxcvbn, ZXing'],
              ['Backend & Auth', 'Python FastAPI, Uvicorn, SQLAlchemy, SQLite, Pydantic, Argon2id, PyJWT (HttpOnly cookies + CSRF token)'],
              ['Machine Learning', 'Scikit-learn (TF-IDF + Logistic Regression & Random Forest), Pandas, NumPy, Joblib, Matplotlib'],
              ['Blockchain & Testing', 'Solidity ^0.8.24, Hardhat, Web3.py, SHA-256 Canonical Hashing, Pytest, Vitest, Hardhat Mocha/Chai'],
            ].map(([group, list]) => (
              <div key={group} className="rounded-xl border border-border-subtle bg-bg-secondary/50 p-3">
                <span className="font-semibold text-accent-primary">{group}: </span>
                <span className="text-text-secondary">{list}</span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="text-lg font-semibold text-text-primary">
            Honest Boundaries & Future Scope
          </h2>
          <p className="text-xs leading-relaxed text-text-secondary sm:text-sm">
            <strong>Current Boundaries:</strong> Lexical ML analysis evaluates URL strings rather
            than live DOM HTML, DNS WHOIS age, or TLS certificates, so compromised benign domains with
            clean URLs can exhibit reduced signal. Blockchain anchoring proves record integrity rather
            than guaranteeing model infallibility.
          </p>
          <p className="text-xs leading-relaxed text-text-secondary sm:text-sm">
            <strong>Future Enhancements:</strong> Asynchronous isolated sandbox screenshots, optional
            multi-chain Layer-2 testnets (Sepolia / Polygon Amoy), browser extension real-time link
            interception, and privacy-preserving federated threat intelligence feeds.
          </p>
        </GlassCard>
      </div>

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent-primary" />
            <div>
              <h2 className="text-lg font-semibold text-text-primary">
                Project Team & Academic Attribution
              </h2>
              <p className="text-xs text-text-muted">
                Placeholder team fields below are locally editable for viva demonstrations and
                capstone presentations.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {editingTeam && (
              <button
                type="button"
                onClick={() =>
                  setTeam((prev) => [
                    ...prev,
                    {
                      id: `member-${Date.now()}`,
                      name: 'New Team Member',
                      role: 'Contributor Role',
                      academicId: 'Roll No. / ID',
                      focus: 'Project contribution focus',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1.5 text-xs font-medium text-text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTeam(DEFAULT_TEAM);
                showToast({ variant: 'info', title: 'Reset team placeholders' });
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1.5 text-xs font-medium text-text-muted hover:text-text-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                if (editingTeam) {
                  showToast({ variant: 'success', title: 'Team details saved locally' });
                }
                setEditingTeam((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              {editingTeam ? <Save className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
              {editingTeam ? 'Done Editing' : 'Edit Team Info'}
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((member) => (
            <div
              key={member.id}
              className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-4 space-y-2"
            >
              {editingTeam ? (
                <>
                  <input
                    value={member.name}
                    onChange={(e) =>
                      setTeam((prev) =>
                        prev.map((m) => (m.id === member.id ? { ...m, name: e.target.value } : m)),
                      )
                    }
                    className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2 py-1 text-sm font-semibold text-text-primary"
                  />
                  <input
                    value={member.role}
                    onChange={(e) =>
                      setTeam((prev) =>
                        prev.map((m) => (m.id === member.id ? { ...m, role: e.target.value } : m)),
                      )
                    }
                    className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2 py-1 text-xs text-accent-primary"
                  />
                  <input
                    value={member.academicId}
                    onChange={(e) =>
                      setTeam((prev) =>
                        prev.map((m) =>
                          m.id === member.id ? { ...m, academicId: e.target.value } : m,
                        ),
                      )
                    }
                    className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2 py-1 text-xs text-text-muted"
                  />
                  <textarea
                    rows={2}
                    value={member.focus}
                    onChange={(e) =>
                      setTeam((prev) =>
                        prev.map((m) => (m.id === member.id ? { ...m, focus: e.target.value } : m)),
                      )
                    }
                    className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2 py-1 text-xs text-text-secondary"
                  />
                  {team.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTeam((prev) => prev.filter((m) => m.id !== member.id))}
                      className="inline-flex items-center gap-1 text-xs text-status-danger"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-text-primary">{member.name}</h3>
                  <p className="text-xs font-medium text-accent-primary">{member.role}</p>
                  <p className="font-mono text-[11px] text-text-muted">{member.academicId}</p>
                  <p className="text-xs leading-relaxed text-text-secondary">{member.focus}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="space-y-3">
        <div className="flex items-center gap-2">
          <BookMarked className="h-5 w-5 text-accent-primary" />
          <h2 className="text-lg font-semibold text-text-primary">Academic & Technical References</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {REFERENCES.map((ref) => (
            <a
              key={ref.url}
              href={ref.url}
              target="_blank"
              rel="noreferrer noopener"
              className="rounded-xl border border-border-subtle bg-bg-secondary/50 p-3.5 transition hover:border-accent-primary/40"
            >
              <p className="text-sm font-semibold text-text-primary">{ref.title}</p>
              <p className="mt-1 text-xs text-text-muted">{ref.meta}</p>
            </a>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
