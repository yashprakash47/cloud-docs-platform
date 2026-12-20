import React, { useEffect, useRef, useState } from 'react';
import { api, AuthConfig, AuthSession } from '../services/api';
import { Footer } from './Footer';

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

export function LandingPage({ healthStatus, onAuthenticated, theme, onToggleTheme }: LandingPageProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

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
    setInfoNote(null);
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

  function handleUnconfiguredGoogleClick() {
    setError(null);
    setInfoNote(
      'Google OIDC requires CLOUDDOCS_GOOGLE_CLIENT_ID to be configured on the server. Use your email and password below to sign in or create an account with signed JWT authentication.'
    );
  }

  return (
    <div className="landing-layout">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="landing-brand">
            <div className="brand-logo-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
              </svg>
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
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </div>
      </header>

      <section className="landing-hero-section">
        <div className="hero-glow-blob" />
        <div className="hero-container">
          <div className="hero-badge-pill">
            <span className="hero-badge-spark">✨</span>
            <span>JWT Auth · Presigned S3 · PDFBox Full-Text Search</span>
          </div>

          <h1 className="hero-title">
            Next-Generation Cloud <span className="hero-gradient-text">Document Management</span>
          </h1>

          <p className="hero-subtitle">
            Enterprise multi-tenant document repository engineered on AWS S3 presigned transfers, PDF text extraction &amp; search, expiring share links, and signed JWT security.
          </p>

          <div className="hero-cta-group">
            <a href="#auth-card" className="btn-hero-primary">
              Get Started Free
            </a>
            <a href="#features" className="btn-hero-secondary">
              Explore Platform Features ↓
            </a>
          </div>

          <div id="auth-card" className="auth-card-wrapper">
            <div className="auth-card">
              <div className="auth-card-glow" />

              <div className="auth-tabs">
                <button
                  type="button"
                  className={`auth-tab ${authTab === 'signin' ? 'active' : ''}`}
                  onClick={() => { setAuthTab('signin'); setError(null); setInfoNote(null); }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className={`auth-tab ${authTab === 'signup' ? 'active' : ''}`}
                  onClick={() => { setAuthTab('signup'); setError(null); setInfoNote(null); }}
                >
                  Sign Up
                </button>
              </div>

              <div className="auth-card-body">
                <p className="auth-card-desc">
                  {authTab === 'signin'
                    ? 'Sign in with your verified credentials to access your tenant workspaces.'
                    : 'Create an account with PBKDF2 security, signed JWT sessions, and automatic workspace provisioning.'}
                </p>

                {authConfig?.googleOidcEnabled ? (
                  <div ref={googleBtnRef} className="google-gsi-slot" />
                ) : (
                  <button
                    type="button"
                    className="google-sso-btn"
                    onClick={handleUnconfiguredGoogleClick}
                    aria-label="Continue with Google"
                  >
                    <svg className="google-icon" viewBox="0 0 24 24" width="20" height="20">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span className="google-btn-text">Continue with Google (OIDC)</span>
                  </button>
                )}

                <div className="auth-divider">
                  <span className="divider-line" />
                  <span className="divider-text">or continue with email &amp; password</span>
                  <span className="divider-line" />
                </div>

                <form onSubmit={handleSubmit} className="auth-email-form">
                  {authTab === 'signup' && (
                    <div className="auth-input-group">
                      <label htmlFor="user-name-input" className="auth-label">Full Name</label>
                      <div className="auth-input-wrap">
                        <input
                          id="user-name-input"
                          type="text"
                          placeholder="Alex Johnson"
                          value={displayName}
                          onChange={e => { setDisplayName(e.target.value); setError(null); }}
                          className="auth-input"
                          style={{ paddingLeft: '14px' }}
                          autoComplete="name"
                        />
                      </div>
                    </div>
                  )}

                  <div className="auth-input-group">
                    <label htmlFor="user-email-input" className="auth-label">Work Email</label>
                    <div className="auth-input-wrap">
                      <svg className="input-email-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                        <polyline points="22,6 12,13 2,6"></polyline>
                      </svg>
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
                      <input
                        id="user-password-input"
                        type="password"
                        placeholder={authTab === 'signup' ? 'Minimum 8 characters' : 'Enter your password'}
                        value={passwordInput}
                        onChange={e => { setPasswordInput(e.target.value); setError(null); }}
                        className="auth-input"
                        style={{ paddingLeft: '14px' }}
                        autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                        required
                      />
                    </div>
                  </div>

                  {infoNote && <div className="auth-info-banner">{infoNote}</div>}
                  {error && <div className="auth-error-banner">{error}</div>}

                  <button type="submit" className="auth-submit-btn" disabled={isSubmitting}>
                    {isSubmitting
                      ? 'Authenticating...'
                      : authTab === 'signin'
                      ? 'Sign In to Workspace'
                      : 'Create Free Account'}
                  </button>

                  <p className="auth-terms-hint">
                    Secured with PBKDF2-SHA256 credentials and HMAC-SHA256 signed JWT bearer tokens.
                  </p>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="landing-features-section">
        <div className="features-container">
          <div className="section-header-centered">
            <span className="section-sub-tag">CAPABILITIES</span>
            <h2 className="section-title">Built for Scalable Document Workflows</h2>
            <p className="section-description">
              Experience end-to-end enterprise lifecycle control from presigned S3 transfers to PDFBox text indexing and expiring external share links.
            </p>
          </div>

          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon-badge s3-accent">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="17 8 12 3 7 8"></polyline>
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                </svg>
              </div>
              <h3 className="feature-card-title">Presigned S3 Uploads &amp; Downloads</h3>
              <p className="feature-card-text">
                Bypass application servers with short-lived presigned S3 URLs and signed local transfer tokens for fast, verifiable binary transfers.
              </p>
              <div className="feature-card-meta">
                <span className="feature-pill">Presigned URLs</span>
                <span className="feature-pill">SHA-256 Verified</span>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon-badge sqs-accent">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                </svg>
              </div>
              <h3 className="feature-card-title">PDFBox Extraction &amp; Full-Text Search</h3>
              <p className="feature-card-text">
                Asynchronous workers extract full text, page counts, word counts, and summaries from PDFs and text documents for instant search.
              </p>
              <div className="feature-card-meta">
                <span className="feature-pill">Apache PDFBox</span>
                <span className="feature-pill">Full-Text Search</span>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon-badge folder-accent">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                </svg>
              </div>
              <h3 className="feature-card-title">Expiring External Share Links</h3>
              <p className="feature-card-text">
                Share active documents securely outside your tenant with SHA-256 hashed tokens, TTL expirations, download caps, and instant revocation.
              </p>
              <div className="feature-card-meta">
                <span className="feature-pill">Time-Limited</span>
                <span className="feature-pill">Revocable</span>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon-badge preview-accent">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
              </div>
              <h3 className="feature-card-title">Cryptographic JWT Multi-Tenancy</h3>
              <p className="feature-card-text">
                Signed bearer JWTs and optional Google OIDC verification enforce strict workspace boundaries and role-based access control.
              </p>
              <div className="feature-card-meta">
                <span className="feature-pill">Signed JWT</span>
                <span className="feature-pill">Google OIDC</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="architecture" className="landing-arch-section">
        <div className="features-container">
          <div className="section-header-centered">
            <span className="section-sub-tag">SYSTEM TOPOLOGY</span>
            <h2 className="section-title">Built on Robust AWS Infrastructure</h2>
            <p className="section-description">
              Production-tested architecture combining modern Java 21, Spring Boot, and cloud-native AWS services.
            </p>
          </div>

          <div className="arch-diagram-card">
            <div className="arch-step">
              <div className="arch-step-num">01</div>
              <h4>Direct Client Upload</h4>
              <p>React SPA requests pre-signed URL and streams file payload directly into Amazon S3.</p>
            </div>
            <div className="arch-arrow">→</div>
            <div className="arch-step">
              <div className="arch-step-num">02</div>
              <h4>Event Trigger</h4>
              <p>Amazon S3 triggers ObjectCreated notification published to Amazon SQS queue.</p>
            </div>
            <div className="arch-arrow">→</div>
            <div className="arch-step">
              <div className="arch-step-num">03</div>
              <h4>PDFBox Worker Pool</h4>
              <p>Spring Boot workers verify checksums, extract text &amp; metadata, and index PostgreSQL.</p>
            </div>
            <div className="arch-arrow">→</div>
            <div className="arch-step">
              <div className="arch-step-num">04</div>
              <h4>Live Dashboard</h4>
              <p>Search inside document contents, preview inline, or issue expiring external share links.</p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
