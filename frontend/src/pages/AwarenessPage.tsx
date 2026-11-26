import { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  GlobeLock,
  KeyRound,
  MailWarning,
  QrCode,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { GlassCard, StatusBadge } from '@/components';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { profileApi } from '@/services/phishguardApi';

const EDUCATIONAL_TOPICS = [
  { title: 'Introduction to Cybersecurity', text: 'Cybersecurity protects systems, networks, and human identities from unauthorized access, disruption, or deception across digital channels.', icon: ShieldCheck },
  { title: 'What Is Phishing?', text: 'Phishing uses forged communications and deceptive websites to trick users into revealing credentials, MFA codes, or financial data.', icon: ShieldAlert },
  { title: 'Email Phishing', text: 'Spoofed sender display names, mismatched Reply-To headers, and urgent account-suspension pretexts pressure victims into clicking links.', icon: MailWarning },
  { title: 'SMS Phishing (Smishing)', text: 'Short mobile text messages impersonating couriers, banks, or campus alerts often hide shortened or lookalike URLs on small screens.', icon: Smartphone },
  { title: 'QR Phishing (Quishing)', text: 'Malicious QR codes on posters, parking meters, or emails obscure destination URLs until decoded—always inspect decoded text before visiting.', icon: QrCode },
  { title: 'Social Engineering', text: 'Attackers exploit authority, urgency, curiosity, or fear rather than technical software flaws to bypass rational verification.', icon: UserCheck },
  { title: 'Fake Websites & Lookalikes', text: 'Homograph IDN domains (xn--), brand subdomains, and cloned CSS login portals mimic legitimate sites right down to browser padlocks.', icon: GlobeLock },
  { title: 'Password Security & MFA', text: 'Unique passphrases in a password manager refuse auto-fill on lookalike domains, while FIDO2 hardware/passkey MFA blocks proxy phishing.', icon: KeyRound },
  { title: 'Identity Theft & Safe Shopping', text: 'Verify merchant domains independently, avoid wire/gift-card demands, and monitor credit or institutional login logs for anomalies.', icon: ShoppingBag },
  { title: 'Safe Browsing & Reporting', text: 'Never click unverified links; scan suspicious URLs safely, report incidents to your IT security team or national CERT, and rotate credentials from a clean device if exposed.', icon: BookOpen },
];

const URL_ANATOMY = [
  { id: 'scheme', seg: 'hxxps://', name: 'Protocol Misdirection', detail: 'TLS encryption protects traffic in transit, not website trustworthiness—phishing sites frequently obtain free HTTPS certificates.' },
  { id: 'sub', seg: 'login.microsoft-verify', name: 'Spoofed Subdomain', detail: 'Attackers control everything left of the registrable domain and prepend trusted brand names.' },
  { id: 'root', seg: '.session-check[.]example[.]com', name: 'Registrable Domain', detail: 'Inspect the domain immediately before the first single slash (`/`): here it is `session-check.example.com`, not Microsoft.' },
  { id: 'path', seg: '/oauth2/confirm?token=912a', name: 'Deceptive Path', detail: 'OAuth or SSO-styled paths make phishing pages resemble authentic enterprise login prompts.' },
];

interface QuizItem {
  id: number;
  question: string;
  example: string;
  options: string[];
  correct: number;
  explanation: string;
}

const QUIZ_BANK: QuizItem[] = [
  {
    id: 1,
    question: 'Which part of this defanged address reveals the true owner of the website?',
    example: 'hxxps://sso[.]university-portal[.]account-verify[.]example[.]org/login',
    options: ['sso.university-portal', 'account-verify[.]example[.]org', '/login'],
    correct: 1,
    explanation: 'The registrable domain immediately before the first single slash controls the entire hostname.',
  },
  {
    id: 2,
    question: 'What does a green padlock / `https://` prefix guarantee about a website?',
    example: 'hxxps://paypa1-resolution-desk[.]example[.]net/restore',
    options: ['The site is operated by the official brand', 'Traffic is encrypted to whichever host owns that domain', 'Phishing sites cannot use TLS'],
    correct: 1,
    explanation: 'TLS only guarantees encrypted transit; attackers regularly obtain certificates for lookalike domains.',
  },
  {
    id: 3,
    question: 'Why is this billing link suspicious even before visiting it?',
    example: 'hxxp://198[.]51[.]100[.]24/billing/update-card.php',
    options: ['Raw IPv4 host over plaintext HTTP requesting billing updates', 'Because it contains `.php`', 'Because IPv4 addresses expire daily'],
    correct: 0,
    explanation: 'Legitimate financial portals use verified domain names over HTTPS rather than raw IP addresses.',
  },
  {
    id: 4,
    question: 'What is "Quishing"?',
    example: 'Printed flyer: "Scan QR to claim campus parking refund -> hxxps://refund-claim[.]example[.]com"',
    options: ['Encrypting QR codes with SHA-256', 'Phishing delivered via deceptive QR codes that obscure the URL', 'A type of Wi-Fi password attack'],
    correct: 1,
    explanation: 'Quishing hides malicious URLs inside QR matrices; always preview decoded URLs as text first.',
  },
  {
    id: 5,
    question: 'An email displays "IT Helpdesk <alerts@example.com>" but Reply-To points elsewhere. What does that signal?',
    example: 'From: IT Support <notice@campus[.]example[.]edu> | Reply-To: desk@external-mail[.]example[.]net',
    options: ['Standard automated routing', 'Potential Reply-To interception / spoofing indicator', 'Verified digital signature'],
    correct: 1,
    explanation: 'Mismatched Reply-To domains often redirect victim responses to attacker-controlled mailboxes.',
  },
  {
    id: 6,
    question: 'Why do password managers help defend against lookalike phishing domains?',
    example: 'hxxps://g00gle-drive-share[.]example[.]com/signin',
    options: ['They automatically patch browser bugs', 'They refuse to auto-fill stored credentials on mismatched domains', 'They encrypt your ISP router'],
    correct: 1,
    explanation: 'Password managers match exact origin domains and will not auto-fill on lookalikes like `g00gle-drive-share`.',
  },
  {
    id: 7,
    question: 'What does an Internationalized Domain Name prefix (`xn--`) indicate?',
    example: 'hxxps://xn--pple-43d[.]example[.]com/account',
    options: ['Punycode encoding that can hide Unicode homoglyph lookalike letters', 'An official enterprise security gateway', 'A compressed binary download'],
    correct: 0,
    explanation: 'Punycode translates non-ASCII scripts that attackers sometimes use for visual homograph spoofing.',
  },
  {
    id: 8,
    question: 'What makes Adversary-in-the-Middle (AiTM) phishing dangerous even with SMS 2FA?',
    example: 'Reverse-proxy relays login prompt and captures session cookie after OTP entry',
    options: ['It guesses passwords offline', 'It intercepts the authenticated session cookie in real time', 'It disables HTTPS'],
    correct: 1,
    explanation: 'AiTM proxies relay OTP codes and capture valid session cookies; FIDO2 passkeys prevent this via origin binding.',
  },
  {
    id: 9,
    question: 'Which MFA method provides the strongest protection against phishing domains?',
    example: 'Origin-bound authentication prompt',
    options: ['SMS text message codes', 'FIDO2 hardware key or passkey', 'Security questions'],
    correct: 1,
    explanation: 'FIDO2/WebAuthn cryptographically binds authentication to the real domain origin.',
  },
  {
    id: 10,
    question: 'You clicked a link and typed your password into a suspicious page. What should you do FIRST?',
    example: 'Accidental submission on hxxps://cloud-verify[.]example[.]net/auth',
    options: ['Clear browser history and hope for the best', 'Change your password from a clean session, revoke active sessions, and notify security', 'Reply to the sender asking to delete your password'],
    correct: 1,
    explanation: 'Immediate password rotation and session revocation limit attacker access window.',
  },
  {
    id: 11,
    question: 'Why is embedded credential syntax in a URL (`user@host`) treated as a high-risk signal?',
    example: 'hxxps://bank[.]com@malicious-host[.]example[.]org/login',
    options: ['Browsers authenticate to `malicious-host.example.org`, treating `bank.com` as username', 'It doubles encryption speed', 'It automatically resets cookies'],
    correct: 0,
    explanation: 'In RFC 3986 URI authority syntax, text before `@` is userinfo while the actual target host follows `@`.',
  },
  {
    id: 12,
    question: 'What is the safest way to inspect a suspicious SMS bank alert link?',
    example: 'SMS: "Card locked! Confirm at hxxps://bit[.]ly/3fake99"',
    options: ['Click it in private/incognito browsing mode', 'Ignore the link and open your bank official app or typed domain directly', 'Forward it to colleagues to test'],
    correct: 1,
    explanation: 'Incognito mode does not stop credential theft on fake pages; verify independently via official channels.',
  },
  {
    id: 13,
    question: 'Why should security teams check URL shorteners carefully?',
    example: 'hxxps://tinyurl[.]com/demo-masked-target',
    options: ['Shorteners hide the final destination hostname until redirected', 'Shorteners cannot point to HTTPS pages', 'Shorteners bypass DNS'],
    correct: 0,
    explanation: 'Shortened URLs mask the true registrable domain before resolution.',
  },
  {
    id: 14,
    question: 'What does PhishGuard guarantee when an ML scan predicts "Legitimate"?',
    example: 'Risk score 12/100 (Low risk)',
    options: ['Absolute proof the site has zero malware', 'No strong lexical phishing indicators were observed in the URL string alone', 'That the site passed a manual penetration test'],
    correct: 1,
    explanation: 'Lexical ML evaluates URL structure only and does not guarantee webpage safety.',
  },
  {
    id: 15,
    question: 'Why does PhishGuard store SHA-256 hashes instead of plaintext URLs on Ethereum?',
    example: '0x4a7b...9c2e anchored on PhishGuardRegistry.sol',
    options: ['To preserve privacy of sensitive query paths while proving record integrity', 'Because Solidity cannot store strings', 'To make transactions run without gas'],
    correct: 0,
    explanation: 'Hashing avoids publishing sensitive URL parameters on an immutable ledger while enabling integrity checks.',
  },
];

export function AwarenessPage() {
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [activeSeg, setActiveSeg] = useState(URL_ANATOMY[1]);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [completed, setCompleted] = useState(false);

  const currentQ = QUIZ_BANK[qIdx];
  const selectedAns = answers[currentQ.id];
  const score = QUIZ_BANK.filter((q) => answers[q.id] === q.correct).length;

  const handleFinish = async (finalAnswers: Record<number, number>) => {
    const finalScore = QUIZ_BANK.filter((q) => finalAnswers[q.id] === q.correct).length;
    setCompleted(true);
    if (isAuthenticated) {
      try {
        await profileApi.saveQuizResult({ score: finalScore, total_questions: QUIZ_BANK.length });
        showToast({ variant: 'success', title: 'Quiz score saved to your profile' });
      } catch {
        // Non-blocking save
      }
    }
  };

  return (
    <div className="space-y-6">
      <GlassCard accent="cyan" padding="lg">
        <StatusBadge variant="info" label="Cybersecurity Education Portal" />
        <h2 className="mt-3 text-2xl font-bold text-text-primary">
          Cybersecurity Awareness &amp; Phishing Defense
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-text-secondary">
          Learn how phishing, smishing, quishing, social engineering, and lookalike websites operate,
          how to protect your passwords and identity, and test yourself on 15 safe scenarios.
        </p>
      </GlassCard>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {EDUCATIONAL_TOPICS.map((t) => {
          const Icon = t.icon;
          return (
            <GlassCard key={t.title} hover padding="sm">
              <Icon className="h-5 w-5 text-accent-primary" />
              <h3 className="mt-3 text-xs font-bold text-text-primary">{t.title}</h3>
              <p className="mt-1.5 text-[11px] leading-relaxed text-text-muted">{t.text}</p>
            </GlassCard>
          );
        })}
      </div>

      <GlassCard accent="violet" padding="lg">
        <h3 className="text-lg font-bold text-text-primary">Interactive Deceptive URL Breakdown</h3>
        <p className="text-xs text-text-muted">Click any non-clickable segment below to inspect how attackers craft misleading links.</p>
        <div className="mt-4 flex flex-wrap gap-1.5 rounded-2xl border border-border-subtle bg-bg-secondary/70 p-4 font-mono text-xs">
          {URL_ANATOMY.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSeg(item)}
              className={`rounded-lg px-2.5 py-1.5 ${
                activeSeg.id === item.id
                  ? 'border border-accent-primary bg-accent-primary/15 text-accent-primary'
                  : 'bg-bg-elevated text-text-secondary'
              }`}
            >
              {item.seg}
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-xl border border-border-subtle bg-bg-secondary/40 p-3.5 text-xs">
          <p className="font-bold text-text-primary">{activeSeg.name}</p>
          <p className="mt-1 text-text-secondary">{activeSeg.detail}</p>
        </div>
      </GlassCard>

      {/* 15-Question Quiz */}
      <GlassCard accent="cyan" padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase text-accent-primary">
              15-Question Interactive Assessment
            </span>
            <h3 className="mt-0.5 text-lg font-bold text-text-primary">Cybersecurity Awareness Quiz</h3>
          </div>
          <span className="font-mono text-xs text-text-muted">
            Question {qIdx + 1} / {QUIZ_BANK.length}
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-bg-secondary">
          <div
            className="h-full bg-accent-primary transition-all"
            style={{ width: `${Math.round(((qIdx + (completed ? 1 : 0)) / QUIZ_BANK.length) * 100)}%` }}
          />
        </div>

        {completed ? (
          <div className="py-8 text-center">
            <Award className="mx-auto h-12 w-12 text-accent-primary" />
            <h4 className="mt-3 text-xl font-bold text-text-primary">
              Final Score: {score} / {QUIZ_BANK.length} ({Math.round((score / QUIZ_BANK.length) * 100)}%)
            </h4>
            <p className="mt-1 text-xs text-text-muted">
              {isAuthenticated
                ? 'Your attempt was saved to your Profile quiz history.'
                : 'Sign in to persist quiz history on your profile.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setQIdx(0);
                setCompleted(false);
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-xs font-bold text-white dark:text-slate-950"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry Quiz</span>
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-sm font-semibold text-text-primary">{currentQ.question}</p>
            <div className="rounded-xl border border-border-subtle bg-bg-secondary/65 p-3 font-mono text-xs text-accent-primary">
              {currentQ.example}
            </div>
            <div className="space-y-2">
              {currentQ.options.map((opt, idx) => {
                const answered = selectedAns !== undefined;
                const isSelected = selectedAns === idx;
                const isCorrect = idx === currentQ.correct;
                let cls = 'border-border-subtle bg-bg-elevated text-text-secondary hover:border-accent-primary/40';
                if (answered) {
                  if (isCorrect) cls = 'border-status-success/50 bg-status-success/10 text-text-primary';
                  else if (isSelected) cls = 'border-status-danger/50 bg-status-danger/10 text-text-primary';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={answered}
                    onClick={() => setAnswers((p) => ({ ...p, [currentQ.id]: idx }))}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-xs font-medium ${cls}`}
                  >
                    <span>{opt}</span>
                    {answered && isCorrect && <CheckCircle2 className="h-4 w-4 text-status-success" />}
                    {answered && isSelected && !isCorrect && <XCircle className="h-4 w-4 text-status-danger" />}
                  </button>
                );
              })}
            </div>

            {selectedAns !== undefined && (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-accent-primary/30 bg-accent-primary/5 p-3.5 text-xs sm:flex-row sm:items-center">
                <p className="text-text-secondary">
                  <strong className="text-text-primary">Explanation: </strong>
                  {currentQ.explanation}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (qIdx < QUIZ_BANK.length - 1) setQIdx((p) => p + 1);
                    else void handleFinish(answers);
                  }}
                  className="shrink-0 rounded-xl bg-accent-primary px-4 py-2 font-bold text-white dark:text-slate-950"
                >
                  {qIdx < QUIZ_BANK.length - 1 ? 'Next Question' : 'Finish Quiz'}
                </button>
              </div>
            )}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
