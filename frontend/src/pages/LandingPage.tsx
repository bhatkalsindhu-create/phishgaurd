import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Blocks,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Database,
  FileSearch,
  KeyRound,
  Layers,
  LockKeyhole,
  Menu,
  Network,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandLogo, GlassCard, NetworkBackground, ThemeToggle } from '@/components';
import { useAuth } from '@/context/AuthContext';

const KEY_FEATURES = [
  {
    title: 'ML URL Threat Scanner',
    description:
      'Extracts 26+ lexical, host, and entropy signals and classifies URLs using Scikit-learn models trained on UCI PhiUSIIL.',
    icon: ScanSearch,
  },
  {
    title: 'Ethereum Blockchain Registry',
    description:
      'Anchors SHA-256 URL digests and canonical scan integrity hashes onto PhishGuardRegistry.sol via Web3.py.',
    icon: Blocks,
  },
  {
    title: 'Bulk, Email & QR Analysis',
    description:
      'Analyze CSV/TXT URL batches, inspect suspicious email text indicators alongside extracted URLs, and decode QR codes locally.',
    icon: Layers,
  },
  {
    title: 'Community Threat Intelligence',
    description:
      'Submit and moderate defanged domain threat reports with clear distinction between community alerts and ML verdicts.',
    icon: ShieldAlert,
  },
  {
    title: 'Client-Side Password Checker',
    description:
      'Evaluate password resilience and generate cryptographically random passphrases entirely in browser memory.',
    icon: KeyRound,
  },
  {
    title: 'Tamper Verification Lab',
    description:
      'Compare original vs. modified off-chain copies against immutable Ethereum hashes to observe real hash mismatches.',
    icon: LockKeyhole,
  },
];

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Safe Validation & Parsing',
    description:
      'Validates HTTP/HTTPS syntax, rejects embedded credentials, and hashes the URL via SHA-256 without ever visiting it.',
    icon: FileSearch,
  },
  {
    step: '02',
    title: 'Lexical Feature Extraction',
    description:
      'Computes domain length, subdomain depth, entropy, IP literals, percent encoding, punycode, and suspicious tokens.',
    icon: Cpu,
  },
  {
    step: '03',
    title: 'ML Classification & SQLite',
    description:
      'Runs the trained Scikit-learn model to estimate phishing probability and risk score, saving redacted records in SQLite.',
    icon: BrainCircuit,
  },
  {
    step: '04',
    title: 'Blockchain Hash Anchoring',
    description:
      'Records the canonical integrity hash onto Ethereum via Hardhat and Web3.py for verifiable auditability.',
    icon: Database,
  },
];

const FAQS = [
  {
    q: 'Does PhishGuard open or crawl the suspicious URLs I submit?',
    a: 'No. PhishGuard never fetches, executes, or renders submitted URLs. All inspection uses deterministic string parsing and lexical machine learning features.',
  },
  {
    q: 'Are raw URLs or personal credentials stored on the Ethereum blockchain?',
    a: 'Never. Only cryptographic SHA-256 hashes (scanIdHash, urlHash, recordHash), risk score, classification label, and timestamp are recorded on PhishGuardRegistry.sol.',
  },
  {
    q: 'Does a Legitimate prediction guarantee a website is completely safe?',
    a: 'No. Machine learning evaluates lexical URL characteristics and cannot inspect dynamic webpage payloads or compromised legitimate sites. Always verify context independently.',
  },
  {
    q: 'How does blockchain verification help cybersecurity auditing?',
    a: 'Anchoring a deterministic integrity hash onto an append-only smart contract ensures any unauthorized tampering with off-chain database scores or verdicts triggers an immediate hash mismatch.',
  },
];

const OBJECTIVES = [
  'Analyze suspicious HTTP/HTTPS URLs safely without visiting or executing untrusted remote web pages.',
  'Train and benchmark Logistic Regression and Random Forest classifiers reproducibly on the UCI PhiUSIIL dataset.',
  'Preserve tamper-evident scan integrity records on an Ethereum smart contract without leaking raw sensitive URLs.',
  'Empower students and teams with email, QR, bulk scanning, password hygiene, and an interactive cybersecurity quiz.',
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="relative min-h-screen text-text-primary">
      <NetworkBackground />

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-bg-main/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo showTagline />

          <nav className="hidden items-center gap-5 text-xs font-semibold text-text-secondary lg:flex">
            <a href="#top" className="hover:text-accent-primary">
              Home
            </a>
            <a href="#features" className="hover:text-accent-primary">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-accent-primary">
              How It Works
            </a>
            <a href="#technology" className="hover:text-accent-primary">
              Technology
            </a>
            <Link to="/awareness" className="hover:text-accent-primary">
              Security Awareness
            </Link>
            <Link to="/about" className="hover:text-accent-primary">
              About
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="hidden rounded-xl bg-accent-primary px-4 py-2 text-xs font-bold text-white dark:text-slate-950 sm:inline-flex"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-text-primary hover:border-accent-primary/40 sm:inline-flex"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="hidden rounded-xl bg-accent-primary px-4 py-2 text-xs font-bold text-white shadow-glow dark:text-slate-950 sm:inline-flex"
                >
                  Get Started
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen((p) => !p)}
              aria-label="Toggle mobile menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-bg-elevated lg:hidden"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="border-t border-border-subtle bg-bg-elevated px-4 py-4 lg:hidden">
            <div className="flex flex-col space-y-2.5 text-sm font-medium">
              <a href="#features" onClick={() => setMobileNavOpen(false)} className="text-text-secondary">
                Features
              </a>
              <a href="#how-it-works" onClick={() => setMobileNavOpen(false)} className="text-text-secondary">
                How It Works
              </a>
              <a href="#technology" onClick={() => setMobileNavOpen(false)} className="text-text-secondary">
                Technology
              </a>
              <Link to="/awareness" onClick={() => setMobileNavOpen(false)} className="text-text-secondary">
                Security Awareness
              </Link>
              <Link to="/about" onClick={() => setMobileNavOpen(false)} className="text-text-secondary">
                About
              </Link>
              <div className="flex gap-2 pt-2">
                <Link
                  to={isAuthenticated ? '/dashboard' : '/login'}
                  onClick={() => setMobileNavOpen(false)}
                  className="flex-1 rounded-xl border border-border-subtle py-2 text-center text-xs font-semibold"
                >
                  {isAuthenticated ? 'Dashboard' : 'Login'}
                </Link>
                <Link
                  to={isAuthenticated ? '/scanner' : '/register'}
                  onClick={() => setMobileNavOpen(false)}
                  className="flex-1 rounded-xl bg-accent-primary py-2 text-center text-xs font-bold text-white dark:text-slate-950"
                >
                  {isAuthenticated ? 'Scan a URL' : 'Get Started'}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="top" className="py-16 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-3.5 py-1.5 text-xs font-semibold text-accent-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Detect intelligently. Verify securely. Browse confidently.</span>
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-text-primary sm:text-5xl lg:text-6xl">
              Think Before You Click.
            </h1>

            <p className="mt-3 text-lg font-bold text-accent-primary sm:text-xl">
              AI-Powered Protection Against Phishing Threats.
            </p>

            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-text-secondary sm:text-base">
              PhishGuard uses machine learning to analyze suspicious links and blockchain technology
              to preserve verifiable security records. Built as a full-stack academic cybersecurity
              system combining Scikit-learn classification, SQLAlchemy persistence, and Ethereum smart
              contracts.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={isAuthenticated ? '/scanner' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-3.5 text-sm font-bold text-white shadow-glow transition-opacity hover:opacity-95 dark:text-slate-950"
              >
                <ScanSearch className="h-4 w-4" />
                <span>Scan a URL</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={isAuthenticated ? '/dashboard' : '/ml-analytics'}
                className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-6 py-3.5 text-sm font-semibold text-text-primary hover:border-accent-primary/40 hover:text-accent-primary"
              >
                <span>Explore Platform</span>
              </Link>
            </div>

            <p className="mt-6 font-mono text-xs text-text-muted">
              Your intelligent defense against digital deception.
            </p>
          </motion.div>

          {/* Animated Shield & Connected Blockchain Nodes SVG */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <GlassCard accent="cyan" padding="lg">
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Network className="h-4 w-4 text-accent-primary" />
                  <span className="font-mono text-xs font-semibold text-text-secondary">
                    ML + BLOCKCHAIN VERIFICATION
                  </span>
                </div>
                <span className="rounded-full border border-accent-secondary/35 bg-accent-secondary/10 px-2.5 py-0.5 font-mono text-[11px] text-accent-secondary">
                  SHA-256
                </span>
              </div>

              <div className="my-4 flex items-center justify-center py-2">
                <svg
                  viewBox="0 0 320 260"
                  className="h-60 w-full max-w-[320px]"
                  role="img"
                  aria-label="Animated PhishGuard shield and Ethereum node lattice"
                >
                  <motion.circle
                    cx="160"
                    cy="130"
                    r="102"
                    fill="none"
                    stroke="currentColor"
                    className="text-accent-primary/25"
                    strokeWidth="1"
                    strokeDasharray="6 6"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
                    style={{ transformOrigin: '160px 130px' }}
                  />
                  <motion.circle
                    cx="160"
                    cy="130"
                    r="76"
                    fill="none"
                    stroke="currentColor"
                    className="text-accent-secondary/30"
                    strokeWidth="1.2"
                    strokeDasharray="4 5"
                    animate={{ rotate: -360 }}
                    transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                    style={{ transformOrigin: '160px 130px' }}
                  />

                  <line x1="46" y1="56" x2="160" y2="130" className="stroke-accent-primary/35" strokeWidth="1.2" />
                  <line x1="274" y1="56" x2="160" y2="130" className="stroke-accent-secondary/35" strokeWidth="1.2" />
                  <line x1="46" y1="204" x2="160" y2="130" className="stroke-accent-secondary/35" strokeWidth="1.2" />
                  <line x1="274" y1="204" x2="160" y2="130" className="stroke-accent-primary/35" strokeWidth="1.2" />

                  {[
                    { x: 46, y: 56, label: 'URL' },
                    { x: 274, y: 56, label: 'ML' },
                    { x: 46, y: 204, label: 'DB' },
                    { x: 274, y: 204, label: 'ETH' },
                  ].map((node) => (
                    <g key={node.label}>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="18"
                        className="fill-bg-elevated stroke-accent-primary/50"
                        strokeWidth="1.5"
                      />
                      <text
                        x={node.x}
                        y={node.y + 4}
                        textAnchor="middle"
                        className="fill-text-primary font-mono text-[10px] font-semibold"
                      >
                        {node.label}
                      </text>
                    </g>
                  ))}

                  <motion.g
                    animate={{ y: [0, -3, 0] }}
                    transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                  >
                    <path
                      d="M160 72L116 91V126.5C116 156.5 135 182.2 160 190C185 182.2 204 156.5 204 126.5V91L160 72Z"
                      className="fill-bg-secondary stroke-accent-primary"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M160 98L180 109.5V132.5L160 144L140 132.5V109.5L160 98Z"
                      className="fill-accent-secondary/15 stroke-accent-secondary"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M152 121L157.5 126.5L169 115"
                      fill="none"
                      className="stroke-accent-primary"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </motion.g>
                </svg>
              </div>
            </GlassCard>
          </motion.div>
        </div>
      </section>

      {/* What is Phishing & Why Detection Matters */}
      <section className="border-t border-border-subtle py-14">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <GlassCard padding="lg">
            <h2 className="text-xl font-bold text-text-primary">What Is Phishing?</h2>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary">
              Phishing is a social engineering attack in which deceptive links, emails, or QR codes
              impersonate trusted platforms to steal user credentials, financial information, or
              session tokens. Modern campaigns constantly register short-lived lookalike domains to
              evade static blocklists.
            </p>
          </GlassCard>
          <GlassCard padding="lg">
            <h2 className="text-xl font-bold text-text-primary">Why Phishing Detection Matters</h2>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary">
              Traditional reputation lists react slowly to freshly minted phishing infrastructure.
              Automated lexical ML classification spots suspicious structural patterns immediately,
              while blockchain hash anchoring guarantees security audit logs remain tamper-evident.
            </p>
          </GlassCard>
        </div>
      </section>

      {/* Key Platform Features */}
      <section id="features" className="border-t border-border-subtle py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Key Platform Features
          </h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {KEY_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <GlassCard key={feat.title} hover>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-primary/30 bg-accent-primary/10 text-accent-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-text-primary">{feat.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-text-muted sm:text-sm">
                    {feat.description}
                  </p>
                </GlassCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-border-subtle py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            How PhishGuard Works
          </h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <GlassCard key={item.step} hover>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-primary/30 bg-accent-primary/10 text-accent-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-text-muted">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-text-primary">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-text-muted sm:text-sm">
                    {item.description}
                  </p>
                </GlassCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* ML & Blockchain Technology */}
      <section id="technology" className="border-t border-border-subtle py-16">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <GlassCard accent="cyan" padding="lg">
            <div className="flex items-center gap-3">
              <BrainCircuit className="h-6 w-6 text-accent-primary" />
              <h3 className="text-xl font-bold text-text-primary">Machine Learning Technology</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary">
              Logistic Regression and Random Forest classifiers are trained reproducibly on the
              official UCI PhiUSIIL Phishing URL Dataset using domain-grouped splits to prevent data
              leakage. Real precision, recall, F1-score, ROC-AUC, and confusion matrices are
              published in the ML Analytics Laboratory.
            </p>
            <Link
              to="/ml-analytics"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-primary hover:underline"
            >
              <span>Inspect Real ML Evaluation Metrics</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </GlassCard>

          <GlassCard accent="violet" padding="lg">
            <div className="flex items-center gap-3">
              <Blocks className="h-6 w-6 text-accent-secondary" />
              <h3 className="text-xl font-bold text-text-primary">Ethereum Blockchain Verification</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary">
              The Solidity contract PhishGuardRegistry.sol stores append-only SHA-256 hashes of
              normalized URLs and canonical scan records via Hardhat and Web3.py. Tampering with an
              off-chain record causes verifiable hash mismatches without exposing private URLs on-chain.
            </p>
            <Link
              to={isAuthenticated ? '/verification' : '/about'}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-secondary hover:underline"
            >
              <span>Explore Integrity Verification</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </GlassCard>
        </div>
      </section>

      {/* Security Awareness & Objectives */}
      <section className="border-t border-border-subtle py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <GlassCard className="lg:col-span-6" padding="lg">
            <div className="flex items-center gap-2 text-accent-primary">
              <BookOpen className="h-5 w-5" />
              <h3 className="text-lg font-bold text-text-primary">Cybersecurity Awareness &amp; Tools</h3>
            </div>
            <p className="mt-2 text-sm text-text-secondary">
              Explore phishing education, a 15-question interactive quiz, email phishing checks,
              QR code decoding, and client-side password strength estimation.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                to="/awareness"
                className="inline-flex items-center gap-1.5 rounded-xl border border-accent-primary/35 bg-accent-primary/10 px-4 py-2 text-xs font-semibold text-accent-primary"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Awareness &amp; Quiz</span>
              </Link>
              <Link
                to="/password-checker"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-2 text-xs font-semibold text-text-primary"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Password Checker</span>
              </Link>
            </div>
          </GlassCard>

          <GlassCard className="lg:col-span-6" padding="lg">
            <h3 className="text-lg font-bold text-text-primary">Project Objectives</h3>
            <ul className="mt-3 space-y-2.5">
              {OBJECTIVES.map((obj) => (
                <li key={obj} className="flex items-start gap-2 text-xs leading-relaxed text-text-secondary sm:text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-border-subtle py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-text-primary">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <GlassCard key={item.q} padding="none">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-text-primary"
                  >
                    <span>{item.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <p className="border-t border-border-subtle px-5 py-3.5 text-xs leading-relaxed text-text-secondary sm:text-sm">
                      {item.a}
                    </p>
                  )}
                </GlassCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-border-subtle py-14">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <GlassCard accent="cyan" padding="lg">
            <h2 className="text-2xl font-bold text-text-primary">
              Ready to Inspect Suspicious Links Safely?
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-text-secondary">
              Create an account to save scan history, analyze emails and QR codes, generate
              downloadable reports, and anchor verification hashes on Ethereum.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to={isAuthenticated ? '/scanner' : '/register'}
                className="rounded-xl bg-accent-primary px-6 py-3 text-xs font-bold text-white dark:text-slate-950"
              >
                {isAuthenticated ? 'Launch URL Scanner' : 'Create Free Account'}
              </Link>
              <Link
                to="/about"
                className="rounded-xl border border-border-subtle bg-bg-elevated px-6 py-3 text-xs font-semibold text-text-primary"
              >
                Read System Architecture
              </Link>
            </div>
          </GlassCard>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-subtle bg-bg-elevated/80 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <BrandLogo showTagline />
              <p className="mt-3 text-xs font-semibold text-text-primary">
                Intelligent Phishing Detection and Blockchain-Based Threat Verification System
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Detect intelligently. Verify securely. Browse confidently.
              </p>
            </div>
            <div className="flex flex-wrap gap-5 text-xs font-medium text-text-secondary">
              <Link to="/ml-analytics" className="hover:text-accent-primary">
                ML Analytics
              </Link>
              <Link to="/awareness" className="hover:text-accent-primary">
                Security Awareness
              </Link>
              <Link to="/password-checker" className="hover:text-accent-primary">
                Password Checker
              </Link>
              <Link to="/about" className="hover:text-accent-primary">
                About Project
              </Link>
              <Link to="/login" className="hover:text-accent-primary">
                Login
              </Link>
            </div>
          </div>
          <div className="mt-8 border-t border-border-subtle pt-5 flex flex-col justify-between gap-2 text-[11px] text-text-muted sm:flex-row">
            <span>PhishGuard Cybersecurity Platform</span>
            <span className="font-mono">React • TypeScript • FastAPI • Scikit-learn • Solidity • SQLite</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
