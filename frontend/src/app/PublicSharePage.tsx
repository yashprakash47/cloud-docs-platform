import React, { useEffect, useState } from 'react';
import { api, PublicShareMetadata } from '../services/api';
import { Footer } from './Footer';

interface PublicSharePageProps {
  token: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function PublicSharePage({ token, theme, onToggleTheme }: PublicSharePageProps) {
  const [metadata, setMetadata] = useState<PublicShareMetadata | null>(null);
  const [preview, setPreview] = useState<{ url: string; contentType: string; textContent?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const meta = await api.getPublicShare(token);
        if (!active) return;
        setMetadata(meta);
        const blobData = await api.getPublicShareBlob(token);
        if (!active) {
          window.URL.revokeObjectURL(blobData.url);
          return;
        }
        objectUrl = blobData.url;
        setPreview(blobData);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to open shared link');
      } finally {
        if (active) setIsLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [token]);

  return (
    <div className="landing-layout">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <a href="/" className="landing-brand" style={{ textDecoration: 'none' }}>
            <div className="brand-logo-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <span className="brand-logo-name">CloudDocs</span>
            <span className="landing-tag">Shared Link</span>
          </a>

          <div className="landing-nav-actions">
            <a href="/" className="btn-secondary" style={{ textDecoration: 'none' }}>
              Sign In to CloudDocs
            </a>
            <button
              type="button"
              className="icon-action-btn"
              onClick={onToggleTheme}
              aria-label={`Toggle ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </div>
      </header>

      <main className="share-public-main">
        <div className="share-public-card">
          {isLoading ? (
            <div className="state-panel loading">
              <div className="loading-spinner" />
              <p>Verifying expiring share link...</p>
            </div>
          ) : error || !metadata ? (
            <div className="state-panel empty">
              <h3>Share Link Unavailable</h3>
              <p className="error-text">{error || 'This link may have expired or been revoked.'}</p>
              <a href="/" className="btn-primary" style={{ textDecoration: 'none', marginTop: 12 }}>
                Go to CloudDocs Home
              </a>
            </div>
          ) : (
            <>
              <div className="share-public-header">
                <div>
                  <h1 className="share-public-title">{metadata.documentName}</h1>
                  {metadata.description && <p className="share-public-desc">{metadata.description}</p>}
                  <div className="share-public-meta-pills">
                    <span className="feature-pill">{metadata.originalFilename}</span>
                    <span className="feature-pill">{(metadata.sizeBytes / 1024).toFixed(1)} KB</span>
                    {metadata.pageCount != null && <span className="feature-pill">{metadata.pageCount} pages</span>}
                    {metadata.wordCount != null && <span className="feature-pill">{metadata.wordCount} words</span>}
                    <span className="feature-pill">Expires {new Date(metadata.expiresAt).toLocaleString()}</span>
                    {metadata.remainingDownloads != null && (
                      <span className="feature-pill">{metadata.remainingDownloads} downloads left</span>
                    )}
                  </div>
                </div>

                {metadata.allowDownload && (
                  <a
                    href={api.getPublicShareDownloadUrl(token)}
                    className="btn-primary"
                    style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}
                  >
                    Download File
                  </a>
                )}
              </div>

              {metadata.summary && (
                <div className="intelligence-summary-box">
                  <span className="intelligence-label">Extracted Document Summary</span>
                  <p>{metadata.summary}</p>
                </div>
              )}

              <div className="viewer-content" style={{ minHeight: 460 }}>
                {preview ? (
                  preview.contentType.includes('pdf') ? (
                    <iframe src={preview.url} title={metadata.documentName} className="viewer-iframe" />
                  ) : preview.contentType.startsWith('image/') ? (
                    <div className="viewer-image-wrap">
                      <img src={preview.url} alt={metadata.documentName} className="viewer-image" />
                    </div>
                  ) : preview.textContent !== undefined ? (
                    <div className="viewer-text-wrap">
                      <pre className="viewer-pre"><code>{preview.textContent}</code></pre>
                    </div>
                  ) : (
                    <div className="state-panel empty">
                      <p>Preview unavailable for this content type.</p>
                    </div>
                  )
                ) : null}
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
