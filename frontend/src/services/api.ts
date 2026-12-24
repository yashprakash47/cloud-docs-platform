export interface User {
  id: string;
  email: string;
  displayName: string;
  status: string;
}

export interface AuthConfig {
  passwordAuthEnabled: boolean;
  googleOidcEnabled: boolean;
  googleClientId: string;
}

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: User;
}

export interface Tenant {
  id: string;
  name: string;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | 'TRASH';
  currentVersionId?: string;
  folderId?: string;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
  deletedAt?: string;
}

export interface DocumentVersion {
  id: string;
  tenantId: string;
  documentId: string;
  versionNumber: number;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  checksum: string;
  createdAt: string;
}

export interface DocumentIntelligence {
  versionId: string;
  versionNumber: number;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  checksum: string;
  summary?: string;
  pageCount?: number | null;
  wordCount?: number | null;
  extractedText?: string | null;
  extractedMetadata?: string | null;
  createdAt: string;
}

export interface ProcessingJob {
  id: string;
  tenantId: string;
  documentId: string;
  documentVersionId?: string;
  status: 'QUEUED' | 'RUNNING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  attemptCount: number;
  failureReason?: string;
  resultSummary?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  updatedAt?: string;
}

export interface DocumentShareLink {
  id: string;
  tenantId: string;
  documentId: string;
  createdBy: string;
  tokenHint: string;
  label?: string | null;
  allowDownload: boolean;
  maxDownloads?: number | null;
  downloadCount: number;
  expiresAt: string;
  revokedAt?: string | null;
  createdAt: string;
}

export interface CreatedShareLink {
  link: DocumentShareLink;
  token: string;
  sharePath: string;
}

export interface PublicShareMetadata {
  documentName: string;
  description?: string | null;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  summary?: string | null;
  pageCount?: number | null;
  wordCount?: number | null;
  allowDownload: boolean;
  maxDownloads?: number | null;
  downloadCount: number;
  remainingDownloads?: number | null;
  expiresAt: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Folder {
  id: string;
  tenantId: string;
  parentId?: string | null;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  tenantId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Membership {
  id: string;
  tenantId: string;
  userId: string;
  userEmail?: string;
  role: 'TENANT_ADMIN' | 'COLLABORATOR' | 'VIEWER';
  createdAt: string;
}

const TOKEN_KEY = 'clouddocs_access_token';
const USER_KEY = 'clouddocs_user';
const LEGACY_EMAIL_KEY = 'clouddocs_user_email';

export function getAccessToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(session: AuthSession): void {
  localStorage.setItem(TOKEN_KEY, session.accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify(session.user));
  localStorage.removeItem(LEGACY_EMAIL_KEY);
}

export function clearAuthSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LEGACY_EMAIL_KEY);
}

function getHeaders(customHeaders: Record<string, string> = {}) {
  const token = getAccessToken();
  const headers: Record<string, string> = { ...customHeaders };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, init);
  if (res.status === 401 && getAccessToken()) {
    clearAuthSession();
    window.dispatchEvent(new Event('clouddocs:unauthorized'));
  }
  return res;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  if (body?.validationErrors && typeof body.validationErrors === 'object') {
    const firstErr = Object.values(body.validationErrors)[0];
    if (typeof firstErr === 'string' && firstErr) return firstErr;
  }
  return body?.message || fallback;
}

export const ALLOWED_MIME_TYPES = ['text/plain', 'application/pdf', 'image/png'] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ALLOWED_FILE_EXTENSIONS = ['.txt', '.pdf', '.png'] as const;

export function getExactMimeType(file: File): string {
  const rawType = (file.type || '').toLowerCase().split(';')[0].trim();
  if (ALLOWED_MIME_TYPES.includes(rawType as AllowedMimeType)) {
    return rawType;
  }
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'txt') return 'text/plain';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  return rawType;
}

export function extractFilenameFromContentDisposition(disposition: string | null, fallback: string = 'document'): string {
  if (!disposition) return fallback;

  const filenameStarMatch = disposition.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\n]+)/i);
  if (filenameStarMatch && filenameStarMatch[1]) {
    try {
      return decodeURIComponent(filenameStarMatch[1].trim().replace(/^['"]|['"]$/g, ''));
    } catch {
      return filenameStarMatch[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }

  const filenameMatch = disposition.match(/filename\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\n]+))/i);
  if (filenameMatch) {
    const val = filenameMatch[1] || filenameMatch[2] || filenameMatch[3];
    if (val) {
      return val.trim();
    }
  }

  return fallback;
}

const API_BASE = '';

export const api = {
  async getHealth(): Promise<{ status: string }> {
    const res = await fetch(`${API_BASE}/actuator/health`);
    if (!res.ok) throw new Error('Health check failed');
    return res.json();
  },

  async getAuthConfig(): Promise<AuthConfig> {
    const res = await fetch(`${API_BASE}/api/v1/auth/config`);
    if (!res.ok) throw new Error('Failed to load authentication configuration');
    return res.json();
  },

  async register(email: string, password: string, displayName: string): Promise<AuthSession> {
    const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Registration failed'));
    return res.json();
  },

  async login(email: string, password: string): Promise<AuthSession> {
    const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Invalid email or password'));
    return res.json();
  },

  async loginWithGoogle(idToken: string): Promise<AuthSession> {
    const res = await fetch(`${API_BASE}/api/v1/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Google sign-in failed'));
    return res.json();
  },

  async getCurrentUser(): Promise<User> {
    const res = await apiFetch(`${API_BASE}/api/v1/me`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch user');
    return res.json();
  },

  async getTenants(): Promise<Tenant[]> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch workspaces');
    return res.json();
  },

  async createTenant(name: string): Promise<Tenant> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error('Failed to create workspace');
    return res.json();
  },

  async getDocuments(tenantId: string, query?: string): Promise<PageResponse<DocumentItem>> {
    const qs = query && query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch documents');
    return res.json();
  },

  async getDocumentIntelligence(tenantId: string, documentId: string): Promise<DocumentIntelligence | null> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/intelligence`, {
      headers: getHeaders(),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Failed to fetch document intelligence');
    return res.json();
  },

  async createDocument(tenantId: string, name: string, description?: string, folderId?: string | null): Promise<DocumentItem> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, description, folderId: folderId ?? null }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to create document'));
    return res.json();
  },

  async archiveDocument(tenantId: string, documentId: string): Promise<DocumentItem> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/archive`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to archive document');
    return res.json();
  },

  async moveToTrash(tenantId: string, documentId: string): Promise<DocumentItem> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/trash`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to move document to trash');
    return res.json();
  },

  async restoreDocument(tenantId: string, documentId: string): Promise<DocumentItem> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/restore`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to restore document');
    return res.json();
  },

  async unarchiveDocument(tenantId: string, documentId: string): Promise<DocumentItem> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/unarchive`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to unarchive document');
    return res.json();
  },

  async permanentlyDeleteDocument(tenantId: string, documentId: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/permanent`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to permanently delete document');
  },

  async viewDocumentBlob(tenantId: string, documentId: string, versionId: string): Promise<{ url: string; contentType: string; textContent?: string }> {
    let res: Response | null = null;
    try {
      const presignRes = await apiFetch(
        `${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/versions/${versionId}/download-url?disposition=inline`,
        { headers: getHeaders() }
      );
      if (presignRes.ok) {
        const info = await presignRes.json();
        const isProxy = info.provider === 'proxy';
        res = await fetch(info.url, isProxy ? { headers: getHeaders() } : undefined);
        if (!res.ok) res = null;
      }
    } catch {
      res = null;
    }

    if (!res) {
      res = await apiFetch(
        `${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/versions/${versionId}/content?disposition=inline`,
        { headers: getHeaders() }
      );
    }

    if (!res.ok) throw new Error(`Failed to load document content (${res.status})`);
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    let textContent: string | undefined = undefined;
    if (contentType.includes('text/plain')) {
      try {
        textContent = await blob.text();
      } catch (err) {
        console.error('Failed to read blob text', err);
      }
    }
    return { url, contentType, textContent };
  },

  async uploadDocumentFile(
    tenantId: string,
    documentId: string,
    file: File,
    onProgress?: (stage: string) => void,
    onPercent?: (percent: number) => void
  ): Promise<DocumentVersion> {
    const exactContentType = getExactMimeType(file);
    if (!ALLOWED_MIME_TYPES.includes(exactContentType as AllowedMimeType)) {
      throw new Error('File type is not allowed. Allowed types: text/plain (.txt), application/pdf (.pdf), and image/png (.png)');
    }

    onPercent?.(5);
    const intentRes = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/uploads/intents`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        originalFilename: file.name,
        contentType: exactContentType,
        sizeBytes: file.size,
      }),
    });
    if (!intentRes.ok) {
      throw new Error(await parseErrorMessage(intentRes, 'Failed to initiate upload'));
    }
    const intent = await intentRes.json();

    const filePayload = file.type === exactContentType
      ? file
      : new File([file], file.name, { type: exactContentType });

    let uploadedDirectly = false;
    if (intent.uploadUrl) {
      onProgress?.(intent.uploadMode === 's3' ? 'Uploading directly to S3...' : 'Uploading via signed transfer URL...');
      try {
        await uploadViaXhr({
          url: intent.uploadUrl,
          method: intent.uploadMethod || 'PUT',
          headers: intent.uploadHeaders || { 'Content-Type': exactContentType },
          body: filePayload,
          onPercent: pct => onPercent?.(Math.min(92, Math.max(8, Math.round(8 + pct * 0.84)))),
        });
        uploadedDirectly = true;
      } catch (err) {
        if (intent.uploadMode !== 's3') {
          throw err;
        }
        // Fallback to server-proxied upload if S3 bucket CORS is unavailable.
      }
    }

    if (!uploadedDirectly) {
      onProgress?.('Uploading file payload via backend...');
      const formData = new FormData();
      formData.append('file', filePayload);
      await uploadViaXhr({
        url: `${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/uploads/intents/${intent.id}/content`,
        method: 'POST',
        headers: getHeaders(),
        body: formData,
        onPercent: pct => onPercent?.(Math.min(92, Math.max(8, Math.round(8 + pct * 0.84)))),
        onUnauthorized: () => {
          clearAuthSession();
          window.dispatchEvent(new Event('clouddocs:unauthorized'));
        },
      });
    }

    onPercent?.(95);
    onProgress?.('Finalizing upload & queuing processing...');
    const completeRes = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/uploads/intents/${intent.id}/complete`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!completeRes.ok) {
      throw new Error(await parseErrorMessage(completeRes, 'Failed to finalize file upload'));
    }
    onPercent?.(100);
    return completeRes.json();
  },

  async downloadDocument(tenantId: string, documentId: string, versionId: string, fallbackName?: string): Promise<void> {
    const presignRes = await apiFetch(
      `${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/versions/${versionId}/download-url?disposition=attachment`,
      { headers: getHeaders() }
    );
    if (presignRes.ok) {
      const info = await presignRes.json();
      if (info.provider === 's3') {
        const a = document.createElement('a');
        a.href = info.url;
        a.download = info.filename || fallbackName || 'document';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
      const res = await fetch(info.url, info.provider === 'proxy' ? { headers: getHeaders() } : undefined);
      if (res.ok) {
        const blob = await res.blob();
        const disposition = res.headers.get('content-disposition');
        const filename = extractFilenameFromContentDisposition(disposition, info.filename || fallbackName || 'document');
        triggerBlobDownload(blob, filename);
        return;
      }
    }

    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/versions/${versionId}/content`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(`Download failed with status ${res.status}`);
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    const filename = extractFilenameFromContentDisposition(disposition, fallbackName || 'document');
    triggerBlobDownload(blob, filename);
  },

  async getProcessingJobs(tenantId: string, documentId: string): Promise<ProcessingJob[]> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/processing-jobs`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch processing jobs');
    return res.json();
  },

  async retryProcessingJob(tenantId: string, jobId: string): Promise<ProcessingJob> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/processing-jobs/${jobId}/retry`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to retry processing job');
    return res.json();
  },

  async createShareLink(
    tenantId: string,
    documentId: string,
    payload: { label?: string; expiresInHours: number; allowDownload: boolean; maxDownloads?: number | null }
  ): Promise<CreatedShareLink> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/shares`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to create share link'));
    return res.json();
  },

  async getShareLinks(tenantId: string, documentId: string): Promise<DocumentShareLink[]> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/shares`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load share links');
    return res.json();
  },

  async revokeShareLink(tenantId: string, documentId: string, shareId: string): Promise<DocumentShareLink> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/shares/${shareId}/revoke`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to revoke share link'));
    return res.json();
  },

  async getPublicShare(token: string): Promise<PublicShareMetadata> {
    const res = await fetch(`${API_BASE}/api/v1/shares/${encodeURIComponent(token)}`);
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Share link is invalid or expired'));
    return res.json();
  },

  async getPublicShareBlob(token: string): Promise<{ url: string; contentType: string; textContent?: string }> {
    const res = await fetch(`${API_BASE}/api/v1/shares/${encodeURIComponent(token)}/content?disposition=inline`);
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Unable to load shared document preview'));
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    let textContent: string | undefined = undefined;
    if (contentType.includes('text/plain')) {
      textContent = await blob.text().catch(() => undefined);
    }
    return { url, contentType, textContent };
  },

  getPublicShareDownloadUrl(token: string): string {
    return `${API_BASE}/api/v1/shares/${encodeURIComponent(token)}/content?disposition=attachment`;
  },

  async getFolders(tenantId: string, parentId?: string | null): Promise<Folder[]> {
    const query = parentId ? `?parentId=${encodeURIComponent(parentId)}` : '';
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/folders${query}`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch folders');
    return res.json();
  },

  async createFolder(tenantId: string, name: string, parentId?: string | null): Promise<Folder> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/folders`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, parentId: parentId ?? null }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to create folder'));
    return res.json();
  },

  async getTags(tenantId: string, documentId: string): Promise<Tag[]> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/tags`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch tags');
    return res.json();
  },

  async createTag(tenantId: string, name: string): Promise<Tag> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/tags`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to create tag'));
    return res.json();
  },

  async attachTag(tenantId: string, documentId: string, tagId: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/tags/${tagId}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to attach tag'));
  },

  async removeTag(tenantId: string, documentId: string, tagId: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/documents/${documentId}/tags/${tagId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to remove tag'));
  },

  async getMemberships(tenantId: string): Promise<Membership[]> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/memberships`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch memberships');
    const data = await res.json();
    return data.map((m: any) => ({
      ...m,
      role: m.role === 'MEMBER' ? 'COLLABORATOR' : m.role,
    }));
  },

  async addMembership(tenantId: string, email: string, role: string): Promise<Membership> {
    const backendRole = role === 'COLLABORATOR' ? 'MEMBER' : role;
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/memberships`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ email, role: backendRole }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to add member'));
    const data = await res.json();
    return {
      ...data,
      role: data.role === 'MEMBER' ? 'COLLABORATOR' : data.role,
    };
  },

  async removeMembership(tenantId: string, membershipId: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/api/v1/tenants/${tenantId}/memberships/${membershipId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to remove member'));
  },
};

function uploadViaXhr(options: {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: XMLHttpRequestBodyInit;
  onPercent?: (percent: number) => void;
  onUnauthorized?: () => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(options.method, options.url, true);
    Object.entries(options.headers || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        xhr.setRequestHeader(k, v);
      }
    });
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onPercent?.(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onPercent?.(100);
        resolve();
        return;
      }
      if (xhr.status === 401) {
        options.onUnauthorized?.();
      }
      let message = `Upload failed (${xhr.status})`;
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (parsed?.message) message = parsed.message;
      } catch {
        // Ignore non-JSON error responses (e.g., S3 XML errors).
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error('Network error during file upload'));
    xhr.onabort = () => reject(new Error('Upload aborted'));
    xhr.send(options.body);
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 100);
}
