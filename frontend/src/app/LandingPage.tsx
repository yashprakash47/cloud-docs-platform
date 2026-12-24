import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  Eye,
  FileText,
  FolderTree,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
  UploadCloud,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { api, AuthConfig, AuthSession } from '../services/api';
import { Footer } from './Footer';
import {
  DURATION,
  EASE_OUT_EXPO,
  SCROLL_REVEAL_VIEWPORT,
  TRANSITION_BASE,
  TRANSITION_FAST,
} from './motion';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

interface LandingPageProps {
  healthStatus: string;
  onAuthenticated: (session: AuthSession) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const FEATURE_CARDS = [
  {
    accentClass: 's3-accent',
    icon: UploadCloud,
    title: 'Presigned S3 Uploads & Downloads',
    text: 'Bypass application servers with short-lived presigned S3 URLs and signed local transfer tokens for fast, verifiable binary transfers.',
    pills: ['Presigned URLs', 'SHA-256 Verified'],
  },
  {
    accentClass: 'sqs-accent',
    icon: Zap,
    title: 'PDFBox Extraction & Full-Text Search',
    text: 'Asynchronous workers extract full text, page counts, word counts, and summaries from PDFs and text documents for instant search.',
    pills: ['Apache PDFBox', 'Full-Text Search'],
  },
  {
    accentClass: 'folder-accent',
    icon: FolderTree,
    title: 'Expiring External Share Links',
    text: 'Share active documents securely outside your tenant with hashed tokens, TTL expirations, download caps, and instant revocation.',
    pills: ['Time-Limited', 'Revocable'],
  },
  {
    accentClass: 'preview-accent',
    icon: Eye,
    title: 'Cryptographic JWT Multi-Tenancy',
    text: 'Signed bearer JWTs and optional Google OIDC verification enforce strict workspace boundaries and role-based access control.',
    pills: ['Signed JWT', 'Role RBAC'],
  },
] as const;

const ARCH_STEPS = [
  {
    num: '01',
    title: 'Direct Client Upload',
    text: 'React SPA requests pre-signed URL and streams file payload directly into Amazon S3.',
  },
  {
    num: '02',
    title: 'Event Trigger',
    text: 'Amazon S3 triggers ObjectCreated notification published to Amazon SQS queue.',
  },
  {
    num: '03',
    title: 'PDFBox Worker Pool',
    text: 'Spring Boot workers verify checksums, extract text & metadata, and index PostgreSQL.',
  },
  {
    num: '04',
    title: 'Live Dashboard',
    text: 'Search inside document contents, preview inline, or issue expiring external share links.',
  },
] as const;

export function LandingPage({ healthStatus, onAuthenticated, theme, onToggleTheme }: LandingPageProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 320,
    damping: 36,
    restDelta: 0.001,
  });

  useMotionValueEvent(scrollY, 'change', latest => {
    const next = latest > 16;
    if (next !== isScrolled) setIsScrolled(next);
  });

  useEffect(() => {
    api.getAuthConfig()
      .then(cfg => setAuthConfig(cfg))
      .catch(() => setAuthConfig({ passwordAuthEnabled: true, googleOidcEnabled: false, googleClientId: '' }));
  }, []);

  useEffect(() => {
    if (!authConfig?.googleOidcEnabled || !authConfig.googleClientId) return;

    let cancelled = false;
    const initGsi = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: authConfig.googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response.credential) {
            setError('Google sign-in did not return an ID token');
            return;
          }
          setIsSubmitting(true);
          setError(null);
          try {
            const session = await api.loginWithGoogle(response.credential);
            onAuthenticated(session);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Google sign-in failed');
          } finally {
            setIsSubmitting(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        width: '100%',
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return () => { cancelled = true; };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [authConfig, theme, onAuthenticated]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError('Please enter a valid email address (e.g. user@example.com)');
      return;
    }
    if (authTab === 'signup' && passwordInput.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }
    if (!passwordInput) {
      setError('Please enter your password');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const session = authTab === 'signup'
        ? await api.register(cleanEmail, passwordInput, displayName.trim())
        : await api.login(cleanEmail, passwordInput);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFeatureMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  }

  return (
    <div className="landing-layout">
      <header className={`landing-nav ${isScrolled ? 'is-scrolled' : 'is-transparent'}`}>
        <div className="landing-nav-inner">
          <div className="landing-brand">
            <div className="brand-logo-icon">
              <FileText size={18} strokeWidth={1.75} />
            </div>
            <span className="brand-logo-name">CloudDocs</span>
            <span className="landing-tag">Enterprise Platform</span>
          </div>

          <div className="landing-nav-links">
            <a href="#features" className="landing-link">Features</a>
            <a href="#architecture" className="landing-link">Architecture</a>
            <a href="#about" className="landing-link">About</a>
            <a href="/actuator/health" target="_blank" rel="noopener noreferrer" className="landing-link">Health</a>
          </div>

          <div className="landing-nav-actions">
            <div className="landing-health-pill" title="Real-time AWS EC2 Backend Health">
              <span className={`health-dot ${healthStatus.toLowerCase()}`} />
              <span className="health-label">EC2 Backend: {healthStatus}</span>
            </div>

            <button
              type="button"
              className="icon-action-btn"
              onClick={onToggleTheme}
              aria-label={`Toggle ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon size={16} strokeWidth={1.75} /> : <Sun size={16} strokeWidth={1.75} />}
            </button>
          </div>
        </div>
        <motion.div
          className="landing-scroll-progress"
          style={{ scaleX: smoothProgress }}
          aria-hidden="true"
        />
      </header>

      <section className="landing-hero-section">
        <div className="hero-glow-blob" />
        <div className="hero-container">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={TRANSITION_BASE}
            className="hero-badge-pill"
          >
            <Sparkles size={14} strokeWidth={1.75} />
            <span>JWT Auth · Presigned S3 · PDFBox Full-Text Search</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.base, delay: 0.05, ease: EASE_OUT_EXPO }}
            className="hero-title"
          >
            Next-Generation Cloud <span className="hero-gradient-text">Document Management</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.base, delay: 0.1, ease: EASE_OUT_EXPO }}
            className="hero-subtitle"
          >
            Enterprise multi-tenant document repository engineered on AWS S3 presigned transfers, PDF text extraction &amp; search, expiring share links, and signed JWT security.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.base, delay: 0.15, ease: EASE_OUT_EXPO }}
            className="hero-cta-group"
          >
            <a href="#auth-card" className="btn-hero-primary">
              Get Started Free
            </a>
            <a href="#features" className="btn-hero-secondary">
              <span>Explore Platform Features</span>
              <ArrowDown size={15} strokeWidth={1.75} />
            </a>
          </motion.div>

          <motion.div
            id="auth-card"
            className="auth-card-wrapper"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.slow, delay: 0.2, ease: EASE_OUT_EXPO }}
          >
            <div className="auth-card">
              <div className="auth-card-glow" />

              <div className="auth-tabs">
                <button
                  type="button"
                  className={`auth-tab ${authTab === 'signin' ? 'active' : ''}`}
                  onClick={() => { setAuthTab('signin'); setError(null); }}
                >
                  {authTab === 'signin' && (
                    <motion.span
                      layoutId="auth-tab-pill"
                      className="auth-tab-indicator"
                      transition={TRANSITION_BASE}
                    />
                  )}
                  <span className="auth-tab-label">Sign In</span>
                </button>
                <button
                  type="button"
                  className={`auth-tab ${authTab === 'signup' ? 'active' : ''}`}
                  onClick={() => { setAuthTab('signup'); setError(null); }}
                >
                  {authTab === 'signup' && (
                    <motion.span
                      layoutId="auth-tab-pill"
                      className="auth-tab-indicator"
                      transition={TRANSITION_BASE}
                    />
                  )}
                  <span className="auth-tab-label">Sign Up</span>
                </button>
              </div>

              <div className="auth-card-body">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={authTab}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={TRANSITION_FAST}
                  >
                    <p className="auth-card-desc">
                      {authTab === 'signin'
                        ? 'Sign in with your credentials to access your team workspaces.'
                        : 'Create an account to provision your private document workspace.'}
                    </p>

                    {authConfig?.googleOidcEnabled ? (
                      <>
                        <div ref={googleBtnRef} className="google-gsi-slot" />
                        <div className="auth-divider">
                          <span className="divider-line" />
                          <span className="divider-text">or continue with email</span>
                          <span className="divider-line" />
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="google-sso-disabled-wrap" title="Google SSO is not enabled on this workspace">
                          <button
                            type="button"
                            className="google-sso-btn google-sso-disabled"
                            disabled
                            aria-label="Google SSO is not enabled on this workspace"
                          >
                            <svg className="google-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                            </svg>
                            <span className="google-btn-text">Continue with Google</span>
                          </button>
                          <span className="google-sso-note">Google SSO is not enabled on this workspace</span>
                        </div>

                        <div className="auth-divider">
                          <span className="divider-line" />
                          <span className="divider-text">continue with email</span>
                          <span className="divider-line" />
                        </div>
                      </>
                    )}

                    <form onSubmit={handleSubmit} className="auth-email-form">
                      {authTab === 'signup' && (
                        <div className="auth-input-group">
                          <label htmlFor="user-name-input" className="auth-label">Full Name</label>
                          <div className="auth-input-wrap">
                            <UserIcon className="input-email-icon" size={16} strokeWidth={1.75} />
                            <input
                              id="user-name-input"
                              type="text"
                              placeholder="Alex Johnson"
                              value={displayName}
                              onChange={e => { setDisplayName(e.target.value); setError(null); }}
                              className="auth-input"
                              autoComplete="name"
                            />
                          </div>
                        </div>
                      )}

                      <div className="auth-input-group">
                        <label htmlFor="user-email-input" className="auth-label">Work Email</label>
                        <div className="auth-input-wrap">
                          <Mail className="input-email-icon" size={16} strokeWidth={1.75} />
                          <input
                            id="user-email-input"
                            type="email"
                            placeholder="name@company.com"
                            value={emailInput}
                            onChange={e => { setEmailInput(e.target.value); setError(null); }}
                            className="auth-input"
                            autoComplete="email"
                            required
                          />
                        </div>
                      </div>

                      <div className="auth-input-group">
                        <label htmlFor="user-password-input" className="auth-label">Password</label>
                        <div className="auth-input-wrap">
                          <Lock className="input-email-icon" size={16} strokeWidth={1.75} />
                          <input
                            id="user-password-input"
                            type="password"
                            placeholder={authTab === 'signup' ? 'Minimum 8 characters' : 'Enter your password'}
                            value={passwordInput}
                            onChange={e => { setPasswordInput(e.target.value); setError(null); }}
                            className="auth-input"
                            autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                            required
                          />
                        </div>
                      </div>

                      {error && <div className="auth-error-banner">{error}</div>}

                      <button type="submit" className="auth-submit-btn" disabled={isSubmitting}>
                        {isSubmitting
                          ? 'Authenticating...'
                          : authTab === 'signin'
                          ? 'Sign In to Workspace'
                          : 'Create Free Account'}
                      </button>

                      <p className="auth-terms-hint">
                        Protected with PBKDF2-SHA256 credentials and signed JWT sessions.
                      </p>
                    </form>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="features" className="landing-features-section">
        <div className="features-container">
          <motion.div
            className="section-header-centered"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={SCROLL_REVEAL_VIEWPORT}
            transition={TRANSITION_BASE}
          >
            <span className="section-sub-tag">CAPABILITIES</span>
            <h2 className="section-title">Built for Scalable Document Workflows</h2>
            <p className="section-description">
              Experience end-to-end enterprise lifecycle control from presigned S3 transfers to PDFBox text indexing and expiring external share links.
            </p>
          </motion.div>

          <div className="features-grid">
            {FEATURE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.title}
                  className="feature-card"
                  onMouseMove={handleFeatureMouseMove}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={SCROLL_REVEAL_VIEWPORT}
                  transition={{
                    duration: DURATION.base,
                    delay: idx * 0.06,
                    ease: EASE_OUT_EXPO,
                  }}
                >
                  <div className={`feature-icon-badge ${card.accentClass}`}>
                    <Icon size={22} strokeWidth={1.75} />
                  </div>
                  <h3 className="feature-card-title">{card.title}</h3>
                  <p className="feature-card-text">{card.text}</p>
                  <div className="feature-card-meta">
                    {card.pills.map(pill => (
                      <span key={pill} className="feature-pill">{pill}</span>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="architecture" className="landing-arch-section">
        <div className="features-container">
          <motion.div
            className="section-header-centered"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={SCROLL_REVEAL_VIEWPORT}
            transition={TRANSITION_BASE}
          >
            <span className="section-sub-tag">SYSTEM TOPOLOGY</span>
            <h2 className="section-title">Built on Robust AWS Infrastructure</h2>
            <p className="section-description">
              Production-tested architecture combining modern Java 21, Spring Boot, and cloud-native AWS services.
            </p>
          </motion.div>

          <div className="arch-diagram-card">
            {ARCH_STEPS.map((step, idx) => (
              <React.Fragment key={step.num}>
                <motion.div
                  className="arch-step"
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={SCROLL_REVEAL_VIEWPORT}
                  transition={{
                    duration: DURATION.base,
                    delay: idx * 0.06,
                    ease: EASE_OUT_EXPO,
                  }}
                >
                  <div className="arch-step-num">{step.num}</div>
                  <h4>{step.title}</h4>
                  <p>{step.text}</p>
                </motion.div>
                {idx < ARCH_STEPS.length - 1 && (
                  <div className="arch-arrow"><ArrowRight size={18} strokeWidth={1.75} /></div>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
