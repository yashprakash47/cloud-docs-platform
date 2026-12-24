import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  FolderOpen,
  Inbox,
  LogOut,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Share2,
  Sparkles,
  Sun,
  Tag as TagIcon,
  Trash2,
  Upload,
  UploadCloud,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  api,
  User,
  AuthSession,
  Tenant,
  DocumentItem,
  DocumentIntelligence,
  DocumentShareLink,
  CreatedShareLink,
  ProcessingJob,
  Folder,
  Tag,
  Membership,
  getExactMimeType,
  ALLOWED_MIME_TYPES,
  AllowedMimeType,
  getAccessToken,
  getStoredUser,
  setAuthSession,
  clearAuthSession,
} from '../services/api';
import { LandingPage } from './LandingPage';
import { PublicSharePage } from './PublicSharePage';
import { Footer } from './Footer';
import { ConfirmDialogState, ConfirmModal, ToastContainer, ToastItem, ToastVariant } from './ToastAndConfirm';
import {
  BACKDROP_MOTION,
  DRAWER_MOTION,
  LIST_CROSSFADE_MOTION,
  MODAL_MOTION,
  TRANSITION_BASE,
  TRANSITION_FAST,
} from './motion';
import './app.css';

export function App() {
  const shareMatch = window.location.pathname.match(/^\/share\/([^/]+)\/?$/);
  const shareTokenFromUrl = shareMatch ? decodeURIComponent(shareMatch[1]) : null;

  const [currentUser, setCurrentUser] = useState<User | null>(() => (getAccessToken() ? getStoredUser() : null));
  const userEmail = currentUser?.email ?? null;
  const [healthStatus, setHealthStatus] = useState<string>('CHECKING');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState<boolean>(false);

  // Toasts & confirmation modal state
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState<boolean>(false);

  // Search and status filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED'>('ALL');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);

  // Folders state
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | 'ALL' | 'UNFILED' | 'TRASH'>('ALL');
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  // Preview viewer modal state
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [previewData, setPreviewData] = useState<{ url: string; contentType: string; textContent?: string } | null>(null);
  const [previewIntel, setPreviewIntel] = useState<DocumentIntelligence | null>(null);
  const [previewMode, setPreviewMode] = useState<'file' | 'extracted'>('file');
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Share link modal state
  const [activeDocForShare, setActiveDocForShare] = useState<DocumentItem | null>(null);
  const [shareLinks, setShareLinks] = useState<DocumentShareLink[]>([]);
  const [isLoadingShares, setIsLoadingShares] = useState<boolean>(false);
  const [shareLabel, setShareLabel] = useState<string>('');
  const [shareExpiryHours, setShareExpiryHours] = useState<number>(24);
  const [shareMaxDownloads, setShareMaxDownloads] = useState<string>('');
  const [shareAllowDownload, setShareAllowDownload] = useState<boolean>(true);
  const [isCreatingShare, setIsCreatingShare] = useState<boolean>(false);
  const [createdShare, setCreatedShare] = useState<CreatedShareLink | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = useState<boolean>(false);

  // Upload modal & drag-and-drop inline upload state
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [docName, setDocName] = useState<string>('');
  const [docDescription, setDocDescription] = useState<string>('');
  const [uploadFolderId, setUploadFolderId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const dragCounterRef = useRef<number>(0);
  const [inlineUpload, setInlineUpload] = useState<{
    filename: string;
    stage: string;
    percent: number;
  } | null>(null);

  // Tags state
  const [docTags, setDocTags] = useState<Record<string, Tag[]>>({});
  const [knownTags, setKnownTags] = useState<Tag[]>([]);
  const [activeDocForTag, setActiveDocForTag] = useState<DocumentItem | null>(null);
  const [newTagName, setNewTagName] = useState<string>('');
  const [isSubmittingTag, setIsSubmittingTag] = useState<boolean>(false);
  const [tagError, setTagError] = useState<string | null>(null);

  // Processing jobs drawer state
  const [activeDocForJobs, setActiveDocForJobs] = useState<DocumentItem | null>(null);
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState<boolean>(false);

  // Members modal state
  const [isMembersOpen, setIsMembersOpen] = useState<boolean>(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState<boolean>(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [newMemberEmail, setNewMemberEmail] = useState<string>('');
  const [newMemberRole, setNewMemberRole] = useState<'COLLABORATOR' | 'VIEWER' | 'TENANT_ADMIN'>('COLLABORATOR');
  const [isAddingMember, setIsAddingMember] = useState<boolean>(false);

  // Theme state
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('clouddocs_theme');
      if (saved === 'light' || saved === 'dark') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  function pushToast(variant: ToastVariant, title: string, message?: string) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts(prev => [...prev, { id, variant, title, message }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
  }

  function dismissToast(id: string) {
    setToasts(prev => prev.filter(t => t.id !== id));
  }

  async function executeConfirm() {
    if (!confirmDialog) return;
    setIsConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setIsConfirmBusy(false);
    }
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('clouddocs_theme', theme);
    } catch (e) {
      console.warn('Failed to save theme preference', e);
    }
  }, [theme]);

  function toggleTheme() {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  }

  function handleSignOut() {
    clearAuthSession();
    setCurrentUser(null);
    setTenants([]);
    setDocuments([]);
    setFolders([]);
    setSelectedTenant(null);
  }

  useEffect(() => {
    const onUnauthorized = () => {
      setCurrentUser(null);
      setTenants([]);
      setDocuments([]);
      setFolders([]);
      setSelectedTenant(null);
      pushToast('info', 'Session expired', 'Please sign in again.');
    };
    window.addEventListener('clouddocs:unauthorized', onUnauthorized);
    return () => window.removeEventListener('clouddocs:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    api.getHealth()
      .then(res => setHealthStatus(res.status))
      .catch(() => setHealthStatus('DOWN'));

    if (shareTokenFromUrl) return;

    if (currentUser && getAccessToken()) {
      api.getCurrentUser()
        .then(user => {
          setCurrentUser(user);
          return api.getTenants();
        })
        .then(data => {
          setTenants(data);
          if (data.length > 0) setSelectedTenant(data[0]);
        })
        .catch(err => console.error('Failed to load workspaces:', err));
    }
  }, [currentUser?.id, shareTokenFromUrl]);

  useEffect(() => {
    if (!selectedTenant) return;
    loadFolders(selectedTenant.id);
  }, [selectedTenant]);

  useEffect(() => {
    if (!selectedTenant) return;
    const timer = window.setTimeout(() => {
      loadDocuments(selectedTenant.id, searchQuery);
    }, searchQuery ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [selectedTenant, searchQuery]);

  async function loadFolders(tenantId: string) {
    try {
      const folderList = await api.getFolders(tenantId);
      setFolders(folderList);
    } catch (err) {
      console.error('Failed to load folders:', err);
    }
  }

  async function loadDocuments(tenantId: string, query?: string) {
    setIsLoadingDocs(true);
    try {
      const page = await api.getDocuments(tenantId, query);
      const docs = page.content || [];
      setDocuments(docs);

      const tagsMap: Record<string, Tag[]> = {};
      const allFoundTags: Tag[] = [];
      await Promise.all(
        docs.map(async (doc) => {
          try {
            const tags = await api.getTags(tenantId, doc.id);
            tagsMap[doc.id] = tags;
            allFoundTags.push(...tags);
          } catch {
            tagsMap[doc.id] = [];
          }
        })
      );
      setDocTags(tagsMap);

      setKnownTags(prev => {
        const unique = new Map<string, Tag>();
        [...prev, ...allFoundTags].forEach(t => unique.set(t.id, t));
        return Array.from(unique.values());
      });
    } catch (err) {
      console.error('Failed to load documents:', err);
      pushToast('error', 'Failed to load documents', err instanceof Error ? err.message : undefined);
    } finally {
      setIsLoadingDocs(false);
    }
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTenant || !newFolderName.trim()) return;
    setIsCreatingFolder(true);
    setFolderError(null);
    try {
      const created = await api.createFolder(selectedTenant.id, newFolderName.trim());
      setFolders(prev => [...prev, created]);
      setSelectedFolderId(created.id);
      setIsCreateFolderOpen(false);
      setNewFolderName('');
      pushToast('success', 'Folder created', created.name);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'Failed to create folder');
    } finally {
      setIsCreatingFolder(false);
    }
  }

  function openUploadModal() {
    setDocName('');
    setDocDescription('');
    setUploadFolderId(selectedFolderId !== 'ALL' && selectedFolderId !== 'UNFILED' && selectedFolderId !== 'TRASH' ? selectedFolderId : '');
    setSelectedFile(null);
    setUploadStatus(null);
    setUploadPercent(0);
    setIsUploadOpen(true);
  }

  function validateCandidateFile(file: File): string | null {
    if (file.size > 10 * 1024 * 1024) {
      return 'File exceeds maximum size limit of 10 MB.';
    }
    const mime = getExactMimeType(file);
    if (!mime || !ALLOWED_MIME_TYPES.includes(mime as AllowedMimeType)) {
      return 'Only .txt, .pdf, and .png files are supported.';
    }
    return null;
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const validationError = validateCandidateFile(file);
      if (validationError) {
        pushToast('error', 'Unsupported file', validationError);
        e.target.value = '';
        setSelectedFile(null);
        return;
      }
      setSelectedFile(file);
      if (!docName.trim()) {
        const base = file.name.replace(/\.[^/.]+$/, '');
        setDocName(base);
      }
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTenant || !selectedFile || !docName.trim()) return;

    const validationError = validateCandidateFile(selectedFile);
    if (validationError) {
      pushToast('error', 'Invalid file', validationError);
      return;
    }

    setIsUploading(true);
    setUploadStatus('Creating document record...');
    setUploadPercent(4);

    try {
      const doc = await api.createDocument(
        selectedTenant.id,
        docName.trim(),
        docDescription.trim() || undefined,
        uploadFolderId ? uploadFolderId : null
      );

      setUploadStatus('Initiating presigned upload...');
      await api.uploadDocumentFile(
        selectedTenant.id,
        doc.id,
        selectedFile,
        stage => setUploadStatus(stage),
        pct => setUploadPercent(pct)
      );

      setUploadStatus('Upload complete! Refreshing catalog...');
      setUploadPercent(100);
      await loadDocuments(selectedTenant.id, searchQuery);
      pushToast('success', 'Document uploaded', selectedFile.name);

      setTimeout(() => {
        setIsUploadOpen(false);
        setIsUploading(false);
        setUploadStatus(null);
        setUploadPercent(0);
      }, 350);
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setUploadStatus(msg);
      setIsUploading(false);
      pushToast('error', 'Upload failed', msg);
    }
  }

  async function handleDroppedFiles(fileList: FileList) {
    if (!selectedTenant || selectedFolderId === 'TRASH') return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const targetFolder = selectedFolderId !== 'ALL' && selectedFolderId !== 'UNFILED' ? selectedFolderId : null;
    let uploadedCount = 0;

    for (const file of files) {
      const validationError = validateCandidateFile(file);
      if (validationError) {
        pushToast('error', `Skipped ${file.name}`, validationError);
        continue;
      }

      const title = file.name.replace(/\.[^/.]+$/, '') || file.name;
      setInlineUpload({ filename: file.name, stage: 'Preparing presigned transfer...', percent: 5 });
      try {
        const doc = await api.createDocument(selectedTenant.id, title, undefined, targetFolder);
        await api.uploadDocumentFile(
          selectedTenant.id,
          doc.id,
          file,
          stage => setInlineUpload(prev => (prev ? { ...prev, stage } : prev)),
          percent => setInlineUpload(prev => (prev ? { ...prev, percent } : prev))
        );
        uploadedCount++;
      } catch (err) {
        pushToast('error', `Failed to upload ${file.name}`, err instanceof Error ? err.message : undefined);
      }
    }

    setInlineUpload(null);
    if (uploadedCount > 0) {
      await loadDocuments(selectedTenant.id, searchQuery);
      pushToast(
        'success',
        uploadedCount === 1 ? 'Upload complete' : `${uploadedCount} files uploaded`,
        uploadedCount === 1 ? files[0].name : undefined
      );
    }
  }

  function handleWorkspaceDragEnter(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes('Files') || selectedFolderId === 'TRASH' || !selectedTenant) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDragOver(true);
  }

  function handleWorkspaceDragOver(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes('Files') || selectedFolderId === 'TRASH' || !selectedTenant) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function handleWorkspaceDragLeave(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragOver(false);
    }
  }

  function handleWorkspaceDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragOver(false);
    if (selectedFolderId === 'TRASH') {
      pushToast('info', 'Cannot upload to Trash', 'Switch to All Documents or a folder to upload.');
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleDroppedFiles(e.dataTransfer.files);
    }
  }

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTenant || !activeDocForTag || !newTagName.trim()) return;
    setIsSubmittingTag(true);
    setTagError(null);
    try {
      const trimmed = newTagName.trim();
      let tag = knownTags.find(t => t.name.toLowerCase() === trimmed.toLowerCase());
      if (!tag) {
        tag = await api.createTag(selectedTenant.id, trimmed);
        setKnownTags(prev => [...prev, tag!]);
      }

      const currentDocTags = docTags[activeDocForTag.id] || [];
      if (!currentDocTags.some(t => t.id === tag!.id)) {
        await api.attachTag(selectedTenant.id, activeDocForTag.id, tag.id);
        setDocTags(prev => ({
          ...prev,
          [activeDocForTag.id]: [...(prev[activeDocForTag.id] || []), tag!],
        }));
      }

      pushToast('success', 'Tag attached', `#${tag.name}`);
      setNewTagName('');
      setActiveDocForTag(null);
    } catch (err) {
      setTagError(err instanceof Error ? err.message : 'Failed to add tag');
    } finally {
      setIsSubmittingTag(false);
    }
  }

  async function handleAttachExistingTag(docId: string, tag: Tag) {
    if (!selectedTenant) return;
    try {
      await api.attachTag(selectedTenant.id, docId, tag.id);
      setDocTags(prev => ({
        ...prev,
        [docId]: [...(prev[docId] || []), tag],
      }));
      setActiveDocForTag(null);
      pushToast('success', 'Tag attached', `#${tag.name}`);
    } catch (err) {
      setTagError(err instanceof Error ? err.message : 'Failed to attach tag');
    }
  }

  async function handleRemoveTag(docId: string, tagId: string) {
    if (!selectedTenant) return;
    try {
      await api.removeTag(selectedTenant.id, docId, tagId);
      setDocTags(prev => ({
        ...prev,
        [docId]: (prev[docId] || []).filter(t => t.id !== tagId),
      }));
      pushToast('info', 'Tag removed');
    } catch (err) {
      pushToast('error', 'Failed to remove tag', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleDownload(doc: DocumentItem) {
    if (!selectedTenant || !doc.currentVersionId) return;
    try {
      await api.downloadDocument(selectedTenant.id, doc.id, doc.currentVersionId, doc.name);
    } catch (err) {
      pushToast('error', 'Download failed', err instanceof Error ? err.message : undefined);
    }
  }

  function getDaysRemaining(deletedAt?: string): number {
    if (!deletedAt) return 30;
    const deletedTime = new Date(deletedAt).getTime();
    const now = Date.now();
    const elapsedDays = (now - deletedTime) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.ceil(30 - elapsedDays));
  }

  async function openPreview(doc: DocumentItem) {
    if (!selectedTenant || !doc.currentVersionId) return;
    setPreviewDoc(doc);
    setPreviewData(null);
    setPreviewIntel(null);
    setPreviewMode('file');
    setIsLoadingPreview(true);
    setPreviewError(null);
    try {
      const [data, intel] = await Promise.all([
        api.viewDocumentBlob(selectedTenant.id, doc.id, doc.currentVersionId),
        api.getDocumentIntelligence(selectedTenant.id, doc.id).catch(() => null),
      ]);
      setPreviewData(data);
      setPreviewIntel(intel);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Failed to load preview');
    } finally {
      setIsLoadingPreview(false);
    }
  }

  function closePreview() {
    if (previewData?.url) {
      window.URL.revokeObjectURL(previewData.url);
    }
    setPreviewDoc(null);
    setPreviewData(null);
    setPreviewIntel(null);
    setPreviewMode('file');
    setIsLoadingPreview(false);
    setPreviewError(null);
  }

  async function openShareModal(doc: DocumentItem) {
    if (!selectedTenant) return;
    setActiveDocForShare(doc);
    setCreatedShare(null);
    setShareError(null);
    setCopiedShareUrl(false);
    setShareLabel('');
    setShareExpiryHours(24);
    setShareMaxDownloads('');
    setShareAllowDownload(true);
    setIsLoadingShares(true);
    try {
      const list = await api.getShareLinks(selectedTenant.id, doc.id);
      setShareLinks(list);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Failed to load share links');
    } finally {
      setIsLoadingShares(false);
    }
  }

  async function handleCreateShare(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTenant || !activeDocForShare) return;
    setIsCreatingShare(true);
    setShareError(null);
    setCopiedShareUrl(false);
    try {
      const parsedMax = shareMaxDownloads.trim() ? parseInt(shareMaxDownloads.trim(), 10) : null;
      const created = await api.createShareLink(selectedTenant.id, activeDocForShare.id, {
        label: shareLabel.trim() || undefined,
        expiresInHours: shareExpiryHours,
        allowDownload: shareAllowDownload,
        maxDownloads: parsedMax && !Number.isNaN(parsedMax) ? parsedMax : null,
      });
      setCreatedShare(created);
      setShareLinks(prev => [created.link, ...prev]);
      setShareLabel('');
      pushToast('success', 'Share link created', 'Ready to copy and share externally.');
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Failed to create share link');
    } finally {
      setIsCreatingShare(false);
    }
  }

  async function handleRevokeShare(shareId: string) {
    if (!selectedTenant || !activeDocForShare) return;
    try {
      const updated = await api.revokeShareLink(selectedTenant.id, activeDocForShare.id, shareId);
      setShareLinks(prev => prev.map(l => (l.id === shareId ? updated : l)));
      pushToast('info', 'Share link revoked');
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Failed to revoke share link');
    }
  }

  async function copyShareUrl(sharePath: string) {
    const fullUrl = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShareUrl(true);
      pushToast('success', 'Link copied to clipboard');
      setTimeout(() => setCopiedShareUrl(false), 2500);
    } catch {
      pushToast('info', 'Copy manually', fullUrl);
    }
  }

  async function handleArchive(doc: DocumentItem) {
    if (!selectedTenant) return;
    try {
      await api.archiveDocument(selectedTenant.id, doc.id);
      await loadDocuments(selectedTenant.id, searchQuery);
      pushToast('success', 'Document archived', doc.name);
    } catch (err) {
      pushToast('error', 'Failed to archive document', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleUnarchive(doc: DocumentItem) {
    if (!selectedTenant) return;
    try {
      await api.unarchiveDocument(selectedTenant.id, doc.id);
      await loadDocuments(selectedTenant.id, searchQuery);
      pushToast('success', 'Document unarchived', doc.name);
    } catch (err) {
      pushToast('error', 'Failed to unarchive document', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleTrash(doc: DocumentItem) {
    if (!selectedTenant) return;
    try {
      await api.moveToTrash(selectedTenant.id, doc.id);
      await loadDocuments(selectedTenant.id, searchQuery);
      pushToast('info', 'Moved to Trash', `${doc.name} will be retained for 30 days.`);
    } catch (err) {
      pushToast('error', 'Failed to move document to trash', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleRestore(doc: DocumentItem) {
    if (!selectedTenant) return;
    try {
      await api.restoreDocument(selectedTenant.id, doc.id);
      await loadDocuments(selectedTenant.id, searchQuery);
      pushToast('success', 'Document restored', doc.name);
    } catch (err) {
      pushToast('error', 'Failed to restore document', err instanceof Error ? err.message : undefined);
    }
  }

  function requestPermanentDelete(doc: DocumentItem) {
    if (!selectedTenant) return;
    const tenantId = selectedTenant.id;
    setConfirmDialog({
      title: 'Permanently delete document?',
      message: `"${doc.name}" and all stored versions in S3 will be permanently purged. This action cannot be undone.`,
      confirmLabel: 'Delete Forever',
      danger: true,
      onConfirm: async () => {
        try {
          await api.permanentlyDeleteDocument(tenantId, doc.id);
          await loadDocuments(tenantId, searchQuery);
          pushToast('success', 'Document permanently deleted', doc.name);
        } catch (err) {
          pushToast('error', 'Failed to permanently delete document', err instanceof Error ? err.message : undefined);
        }
      },
    });
  }

  async function openJobsDrawer(doc: DocumentItem) {
    if (!selectedTenant) return;
    setActiveDocForJobs(doc);
    setIsLoadingJobs(true);
    try {
      const jobList = await api.getProcessingJobs(selectedTenant.id, doc.id);
      setJobs(jobList);
    } catch (err) {
      console.error('Failed to load jobs:', err);
      pushToast('error', 'Failed to load processing jobs');
    } finally {
      setIsLoadingJobs(false);
    }
  }

  async function handleRetryJob(jobId: string) {
    if (!selectedTenant || !activeDocForJobs) return;
    try {
      await api.retryProcessingJob(selectedTenant.id, jobId);
      const jobList = await api.getProcessingJobs(selectedTenant.id, activeDocForJobs.id);
      setJobs(jobList);
      pushToast('success', 'Processing job re-queued');
    } catch (err) {
      pushToast('error', 'Failed to retry job', err instanceof Error ? err.message : undefined);
    }
  }

  async function loadMemberships(tenantId: string) {
    setIsLoadingMembers(true);
    setMemberError(null);
    try {
      const list = await api.getMemberships(tenantId);
      setMemberships(list);
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Failed to load team members');
    } finally {
      setIsLoadingMembers(false);
    }
  }

  function openMembersModal() {
    if (!selectedTenant) return;
    setIsMembersOpen(true);
    setNewMemberEmail('');
    setNewMemberRole('COLLABORATOR');
    setMemberError(null);
    loadMemberships(selectedTenant.id);
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTenant || !newMemberEmail.trim()) return;
    setIsAddingMember(true);
    setMemberError(null);
    try {
      const addedEmail = newMemberEmail.trim();
      const created = await api.addMembership(selectedTenant.id, addedEmail, newMemberRole);
      setMemberships(prev => [...prev, created]);
      setNewMemberEmail('');
      pushToast('success', 'Team member added', addedEmail);
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setIsAddingMember(false);
    }
  }

  function requestRemoveMember(membership: Membership) {
    if (!selectedTenant) return;
    const tenantId = selectedTenant.id;
    const label = membership.userEmail || membership.userId;
    setConfirmDialog({
      title: 'Remove team member?',
      message: `${label} will immediately lose access to ${selectedTenant.name}.`,
      confirmLabel: 'Remove Member',
      danger: true,
      onConfirm: async () => {
        try {
          await api.removeMembership(tenantId, membership.id);
          setMemberships(prev => prev.filter(m => m.id !== membership.id));
          pushToast('info', 'Member removed', label);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to remove member';
          setMemberError(msg);
          pushToast('error', 'Failed to remove member', msg);
        }
      },
    });
  }

  const filteredDocuments = documents.filter(doc => {
    if (selectedFolderId === 'TRASH') {
      if (doc.status !== 'TRASH') return false;
    } else {
      if (doc.status === 'TRASH') return false;

      if (selectedFolderId === 'UNFILED') {
        if (doc.folderId) return false;
      } else if (selectedFolderId !== 'ALL') {
        if (doc.folderId !== selectedFolderId) return false;
      }

      if (statusFilter !== 'ALL') {
        if (doc.status !== statusFilter) return false;
      }
    }

    return true;
  });

  function getFileIcon(filename: string) {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf') {
      return <span className="file-badge file-badge-pdf" title="Adobe PDF">PDF</span>;
    }
    if (ext === 'png') {
      return <span className="file-badge file-badge-png" title="PNG Image">PNG</span>;
    }
    if (ext === 'txt') {
      return <span className="file-badge file-badge-txt" title="Plain Text">TXT</span>;
    }
    return <span className="file-badge file-badge-generic" title="Document">DOC</span>;
  }

  if (shareTokenFromUrl) {
    return (
      <PublicSharePage
        token={shareTokenFromUrl}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (!currentUser || !getAccessToken()) {
    return (
      <LandingPage
        healthStatus={healthStatus}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={(session: AuthSession) => {
          setAuthSession(session);
          setCurrentUser(session.user);
        }}
      />
    );
  }

  const activeFolderObj = folders.find(f => f.id === selectedFolderId);

  return (
    <div className="app-layout">
      {/* Mobile Top Bar */}
      <header className="mobile-header">
        <button
          type="button"
          className="mobile-toggle-btn"
          onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
          aria-label="Toggle navigation menu"
        >
          <Menu size={20} strokeWidth={1.75} />
        </button>
        <div className="mobile-brand">
          <div className="brand-logo-icon">CD</div>
          <span className="brand-logo-name">CloudDocs</span>
        </div>
        <button
          type="button"
          className="icon-action-btn"
          onClick={toggleTheme}
          aria-label={`Toggle to ${theme === 'light' ? 'dark' : 'light'} mode`}
          title={`Toggle to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={16} strokeWidth={1.75} /> : <Sun size={16} strokeWidth={1.75} />}
        </button>
      </header>

      {/* Main Sidebar */}
      <aside className={`app-sidebar ${isMobileNavOpen ? 'mobile-expanded' : ''}`}>
        <div className="sidebar-top">
          <div className="brand-header">
            <div className="brand-logo-icon">
              <FileText size={18} strokeWidth={1.75} />
            </div>
            <div className="brand-text">
              <span className="brand-logo-name">CloudDocs</span>
              <span className="brand-subtext">DOCUMENT CLOUD</span>
            </div>
            <button
              type="button"
              className="sidebar-close-btn"
              onClick={() => setIsMobileNavOpen(false)}
              aria-label="Close menu"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>

          {/* Workspace Switcher */}
          <div className="workspace-card">
            <label htmlFor="sidebar-tenant-select" className="workspace-label">
              CURRENT WORKSPACE
            </label>
            <div className="workspace-select-box">
              <select
                id="sidebar-tenant-select"
                className="workspace-select"
                value={selectedTenant?.id || ''}
                onChange={(e) => {
                  const found = tenants.find(t => t.id === e.target.value);
                  if (found) setSelectedTenant(found);
                }}
              >
                {tenants.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Sidebar Nav Items */}
          <nav className="sidebar-nav">
            <div className="nav-group">
              <span className="nav-group-title">DOCUMENTS</span>

              <button
                type="button"
                className={`sidebar-link ${selectedFolderId === 'ALL' ? 'active' : ''}`}
                onClick={() => { setSelectedFolderId('ALL'); setIsMobileNavOpen(false); }}
              >
                {selectedFolderId === 'ALL' && (
                  <motion.span layoutId="sidebar-active-pill" className="sidebar-active-pill" transition={TRANSITION_BASE} />
                )}
                <span className="link-icon"><FileText size={16} strokeWidth={1.75} /></span>
                <span className="link-title">All Documents</span>
                <span className="link-pill mono-num">{documents.filter(d => d.status !== 'TRASH').length}</span>
              </button>

              <button
                type="button"
                className={`sidebar-link ${selectedFolderId === 'UNFILED' ? 'active' : ''}`}
                onClick={() => { setSelectedFolderId('UNFILED'); setIsMobileNavOpen(false); }}
              >
                {selectedFolderId === 'UNFILED' && (
                  <motion.span layoutId="sidebar-active-pill" className="sidebar-active-pill" transition={TRANSITION_BASE} />
                )}
                <span className="link-icon"><Inbox size={16} strokeWidth={1.75} /></span>
                <span className="link-title">Unfiled</span>
                <span className="link-pill mono-num">{documents.filter(d => d.status !== 'TRASH' && !d.folderId).length}</span>
              </button>

              <button
                type="button"
                className={`sidebar-link ${selectedFolderId === 'TRASH' ? 'active' : ''}`}
                onClick={() => { setSelectedFolderId('TRASH'); setIsMobileNavOpen(false); }}
              >
                {selectedFolderId === 'TRASH' && (
                  <motion.span layoutId="sidebar-active-pill" className="sidebar-active-pill" transition={TRANSITION_BASE} />
                )}
                <span className="link-icon"><Trash2 size={16} strokeWidth={1.75} /></span>
                <span className="link-title">Recently Deleted</span>
                <span className="link-pill mono-num">{documents.filter(d => d.status === 'TRASH').length}</span>
              </button>
            </div>

            {/* Folders Section */}
            <div className="nav-group">
              <div className="nav-group-header">
                <span className="nav-group-title">FOLDERS</span>
                <button
                  type="button"
                  className="add-folder-mini-btn"
                  onClick={() => {
                    setIsCreateFolderOpen(true);
                    setNewFolderName('');
                    setFolderError(null);
                  }}
                  title="Create new folder"
                >
                  <Plus size={12} strokeWidth={2} />
                  <span>Add</span>
                </button>
              </div>

              <div className="folders-container">
                {folders.length === 0 ? (
                  <span className="nav-empty-hint">No folders yet</span>
                ) : (
                  folders.map(folder => (
                    <button
                      key={folder.id}
                      type="button"
                      className={`sidebar-link ${selectedFolderId === folder.id ? 'active' : ''}`}
                      onClick={() => { setSelectedFolderId(folder.id); setIsMobileNavOpen(false); }}
                    >
                      {selectedFolderId === folder.id && (
                        <motion.span layoutId="sidebar-active-pill" className="sidebar-active-pill" transition={TRANSITION_BASE} />
                      )}
                      <span className="link-icon"><FolderIcon size={16} strokeWidth={1.75} /></span>
                      <span className="link-title" title={folder.name}>{folder.name}</span>
                      <span className="link-pill mono-num">
                        {documents.filter(d => d.status !== 'TRASH' && d.folderId === folder.id).length}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Team Section */}
            <div className="nav-group">
              <span className="nav-group-title">ORGANIZATION</span>
              <button
                type="button"
                className="sidebar-link"
                onClick={() => { openMembersModal(); setIsMobileNavOpen(false); }}
              >
                <span className="link-icon"><Users size={16} strokeWidth={1.75} /></span>
                <span className="link-title">Team Members</span>
                <span className="link-pill mono-num">{memberships.length || '•'}</span>
              </button>
            </div>
          </nav>
        </div>

        {/* User Card at bottom of sidebar */}
        <div className="sidebar-bottom">
          <div className="user-profile-badge">
            <div className="user-avatar-circle">{(currentUser?.displayName || userEmail || 'U').charAt(0).toUpperCase()}</div>
            <div className="user-info-text">
              <span className="user-name">{currentUser?.displayName || userEmail?.split('@')[0] || 'User'}</span>
              <span className="user-email-text" title={userEmail || ''}>{userEmail || ''}</span>
            </div>
            <button
              type="button"
              className="user-signout-mini-btn"
              onClick={handleSignOut}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={15} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className="app-body"
        onDragEnter={handleWorkspaceDragEnter}
        onDragOver={handleWorkspaceDragOver}
        onDragLeave={handleWorkspaceDragLeave}
        onDrop={handleWorkspaceDrop}
      >
        <AnimatePresence>
          {isDragOver && (
            <motion.div
              className="dropzone-overlay"
              role="region"
              aria-label="Drop files to upload"
              {...BACKDROP_MOTION}
            >
              <motion.div
                className="dropzone-overlay-card"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={TRANSITION_FAST}
              >
                <UploadCloud size={36} strokeWidth={1.75} />
                <h3>Drop files to upload</h3>
                <p>PDF, PNG, or TXT files (up to 10 MB) will be uploaded directly to {activeFolderObj ? activeFolderObj.name : 'your workspace'}.</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Header / Bar */}
        <header className="top-header">
          <div className="header-left">
            <div className="search-bar">
              <Search className="search-icon" size={15} strokeWidth={1.75} />
              <input
                type="text"
                placeholder="Full-text search across names, tags, descriptions, and PDF/TXT content..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearchQuery('')}
                  title="Clear search query"
                  aria-label="Clear search query"
                >
                  <X size={14} strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>

          <div className="header-right">
            <div className="system-health-pill" title="AWS EC2 Spring Boot Server Status">
              <span className={`health-dot ${healthStatus.toLowerCase()}`} />
              <span className="health-label">EC2: {healthStatus}</span>
            </div>

            <div className="header-user-chip">
              <div className="user-avatar-circle small">{userEmail ? userEmail.charAt(0).toUpperCase() : 'U'}</div>
              <span className="header-user-email" title={userEmail || ''}>{userEmail}</span>
              <button
                type="button"
                className="btn-signout"
                onClick={handleSignOut}
                title="Sign out of CloudDocs"
              >
                Sign Out
              </button>
            </div>

            <button
              type="button"
              className="theme-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon size={15} strokeWidth={1.75} /> : <Sun size={15} strokeWidth={1.75} />}
              <span className="theme-btn-text">{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>
        </header>

        {/* Dashboard Main View */}
        <main className="dashboard-scroll">
          <div className="dashboard-container">
            {/* Page Header */}
            <div className="page-title-banner">
              <div className="title-left">
                <div className="breadcrumb-path">
                  <span>{selectedTenant?.name || 'Workspace'}</span>
                  <span className="breadcrumb-slash">/</span>
                  <span className="breadcrumb-target">
                    {selectedFolderId === 'ALL'
                      ? 'All Documents'
                      : selectedFolderId === 'UNFILED'
                      ? 'Unfiled'
                      : selectedFolderId === 'TRASH'
                      ? 'Recently Deleted'
                      : activeFolderObj?.name || 'Folder'}
                  </span>
                </div>
                <h1 className="page-heading">
                  {selectedFolderId === 'TRASH' ? 'Recently Deleted' : 'Document Repository'}
                </h1>
                <p className="page-subheading">
                  {selectedFolderId === 'TRASH'
                    ? 'Documents in the trash bin are retained for 30 days before permanent deletion from storage.'
                    : 'Drop files anywhere or upload to organize, index, and share documents securely.'}
                </p>
              </div>

              {selectedFolderId !== 'TRASH' && (
                <div className="title-right">
                  <button
                    type="button"
                    className="btn-upload"
                    onClick={openUploadModal}
                  >
                    <Upload size={16} strokeWidth={1.75} />
                    <span>Upload Document</span>
                  </button>
                </div>
              )}
            </div>

            {/* Inline Drag-and-Drop Progress Bar */}
            <AnimatePresence>
              {inlineUpload && (
                <motion.div
                  className="inline-upload-progress-card"
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: -6, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={TRANSITION_FAST}
                >
                  <div className="inline-upload-meta">
                    <span className="inline-upload-name">
                      <UploadCloud size={15} strokeWidth={1.75} />
                      <strong>{inlineUpload.filename}</strong>
                      <span className="inline-upload-stage">— {inlineUpload.stage}</span>
                    </span>
                    <span className="inline-upload-pct mono-num">{inlineUpload.percent}%</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${inlineUpload.percent}%` }} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Filter Tabs Bar */}
            {selectedFolderId === 'TRASH' ? (
              <div className="status-tabs-row">
                <div className="status-tabs-list">
                  <div className="trash-banner-info">
                    <Trash2 size={15} strokeWidth={1.75} className="trash-banner-icon" />
                    <span><strong>Retention Policy:</strong> Items here are permanently purged after 30 days. You can restore them anytime or purge immediately.</span>
                  </div>
                </div>
                {searchQuery && (
                  <div className="search-match-pill">
                    Filtering for "<strong>{searchQuery}</strong>" (<span className="mono-num">{filteredDocuments.length}</span> results)
                  </div>
                )}
              </div>
            ) : (
              <div className="status-tabs-row">
                <div className="status-tabs-list">
                  <button
                    type="button"
                    className={`status-tab ${statusFilter === 'ALL' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('ALL')}
                  >
                    {statusFilter === 'ALL' && (
                      <motion.span layoutId="status-tab-pill" className="status-tab-pill" transition={TRANSITION_BASE} />
                    )}
                    <span className="status-tab-content">
                      All Documents <span className="tab-pill mono-num">{documents.filter(d => d.status !== 'TRASH').length}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`status-tab ${statusFilter === 'ACTIVE' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('ACTIVE')}
                  >
                    {statusFilter === 'ACTIVE' && (
                      <motion.span layoutId="status-tab-pill" className="status-tab-pill" transition={TRANSITION_BASE} />
                    )}
                    <span className="status-tab-content">
                      <span className="status-indicator-dot dot-active" />
                      Active <span className="tab-pill mono-num">{documents.filter(d => d.status === 'ACTIVE').length}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`status-tab ${statusFilter === 'DRAFT' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('DRAFT')}
                  >
                    {statusFilter === 'DRAFT' && (
                      <motion.span layoutId="status-tab-pill" className="status-tab-pill" transition={TRANSITION_BASE} />
                    )}
                    <span className="status-tab-content">
                      <span className="status-indicator-dot dot-draft" />
                      Draft <span className="tab-pill mono-num">{documents.filter(d => d.status === 'DRAFT').length}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`status-tab ${statusFilter === 'ARCHIVED' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('ARCHIVED')}
                  >
                    {statusFilter === 'ARCHIVED' && (
                      <motion.span layoutId="status-tab-pill" className="status-tab-pill" transition={TRANSITION_BASE} />
                    )}
                    <span className="status-tab-content">
                      <span className="status-indicator-dot dot-archived" />
                      Archived <span className="tab-pill mono-num">{documents.filter(d => d.status === 'ARCHIVED').length}</span>
                    </span>
                  </button>
                </div>

                {searchQuery && (
                  <div className="search-match-pill">
                    Filtering for "<strong>{searchQuery}</strong>" (<span className="mono-num">{filteredDocuments.length}</span> results)
                  </div>
                )}
              </div>
            )}

            {/* Documents Table Card */}
            <div className="dashboard-card">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${selectedFolderId}:${statusFilter}:${searchQuery.trim()}:${isLoadingDocs ? 'loading' : 'ready'}`}
                  {...LIST_CROSSFADE_MOTION}
                >
                  {isLoadingDocs ? (
                <div className="table-wrapper" aria-label="Loading documents">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '33%' }}>Document</th>
                        <th style={{ width: '13%' }}>Folder</th>
                        <th style={{ width: '12%' }}>Status</th>
                        <th style={{ width: '18%' }}>Tags</th>
                        <th style={{ width: '10%' }}>Created</th>
                        <th style={{ width: '14%', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[0, 1, 2, 3, 4].map(idx => (
                        <tr key={idx} className="skeleton-row">
                          <td>
                            <div className="doc-item-group">
                              <div className="skeleton-box skeleton-badge" />
                              <div className="skeleton-col">
                                <div className="skeleton-line skeleton-md" />
                                <div className="skeleton-line skeleton-sm" />
                              </div>
                            </div>
                          </td>
                          <td><div className="skeleton-line skeleton-pill" /></td>
                          <td><div className="skeleton-line skeleton-pill" /></td>
                          <td><div className="skeleton-line skeleton-pill" /></td>
                          <td><div className="skeleton-line skeleton-xs" /></td>
                          <td><div className="skeleton-line skeleton-actions" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : filteredDocuments.length === 0 ? (
                <div className="state-panel empty">
                  <div className="empty-icon-circle">
                    {searchQuery ? (
                      <SearchX size={28} strokeWidth={1.5} />
                    ) : selectedFolderId === 'TRASH' ? (
                      <Trash2 size={28} strokeWidth={1.5} />
                    ) : activeFolderObj ? (
                      <FolderOpen size={28} strokeWidth={1.5} />
                    ) : (
                      <FilePlus2 size={28} strokeWidth={1.5} />
                    )}
                  </div>
                  <h3>
                    {searchQuery
                      ? 'No matching documents'
                      : selectedFolderId === 'TRASH'
                      ? 'Trash is empty'
                      : activeFolderObj
                      ? `"${activeFolderObj.name}" is empty`
                      : 'No documents yet'}
                  </h3>
                  <p>
                    {searchQuery
                      ? `No documents or extracted contents match "${searchQuery}".`
                      : selectedFolderId === 'TRASH'
                      ? 'Deleted documents stay in Trash for 30 days before permanent removal.'
                      : statusFilter !== 'ALL'
                      ? `No documents with status "${statusFilter}" in this view.`
                      : 'Upload or drag and drop a .txt, .pdf, or .png file to get started.'}
                  </p>
                  {searchQuery ? (
                    <button
                      type="button"
                      className="btn-clear-search"
                      onClick={() => setSearchQuery('')}
                    >
                      Clear search
                    </button>
                  ) : selectedFolderId !== 'TRASH' ? (
                    <button
                      type="button"
                      className="btn-upload"
                      onClick={openUploadModal}
                    >
                      <Upload size={15} strokeWidth={1.75} />
                      <span>Upload Document</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '33%' }}>Document</th>
                        <th style={{ width: '13%' }}>Folder</th>
                        <th style={{ width: selectedFolderId === 'TRASH' ? '18%' : '12%' }}>
                          {selectedFolderId === 'TRASH' ? 'Retention Policy' : 'Status'}
                        </th>
                        <th style={{ width: selectedFolderId === 'TRASH' ? '14%' : '18%' }}>Tags</th>
                        <th style={{ width: '10%' }}>{selectedFolderId === 'TRASH' ? 'Deleted' : 'Created'}</th>
                        <th style={{ width: selectedFolderId === 'TRASH' ? '12%' : '14%', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocuments.map(doc => {
                        const folder = folders.find(f => f.id === doc.folderId);
                        return (
                          <tr key={doc.id} className="data-row">
                            <td className="cell-doc">
                              <div className="doc-item-group">
                                {getFileIcon(doc.name)}
                                <div className="doc-text-block">
                                  <span className="doc-primary-name">{doc.name}</span>
                                  {doc.description && (
                                    <span className="doc-secondary-desc">{doc.description}</span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td>
                              {folder ? (
                                <span className="folder-chip">
                                  <FolderIcon size={12} strokeWidth={1.75} />
                                  <span>{folder.name}</span>
                                </span>
                              ) : (
                                <span className="folder-none">—</span>
                              )}
                            </td>

                            <td>
                              {doc.status === 'TRASH' ? (
                                <span className="retention-badge" title={`Trashed: ${doc.deletedAt ? new Date(doc.deletedAt).toLocaleString() : 'N/A'}`}>
                                  <Clock size={12} strokeWidth={1.75} className="retention-icon" />
                                  <span>Deletes in <span className="mono-num">{getDaysRemaining(doc.deletedAt)}</span> {getDaysRemaining(doc.deletedAt) === 1 ? 'day' : 'days'}</span>
                                </span>
                              ) : (
                                <span className={`status-badge status-${doc.status.toLowerCase()}`}>
                                  <span className="status-dot-mini" />
                                  {doc.status}
                                </span>
                              )}
                            </td>

                            <td>
                              <div className="tags-flex">
                                {(docTags[doc.id] || []).map(tag => (
                                  <span key={tag.id} className="tag-token">
                                    #{tag.name}
                                    {doc.status !== 'TRASH' && (
                                      <button
                                        type="button"
                                        className="tag-close-btn"
                                        onClick={() => handleRemoveTag(doc.id, tag.id)}
                                        title={`Remove #${tag.name}`}
                                        aria-label={`Remove #${tag.name}`}
                                      >
                                        <X size={11} strokeWidth={2} />
                                      </button>
                                    )}
                                  </span>
                                ))}
                                {doc.status !== 'TRASH' && (
                                  <button
                                    type="button"
                                    className="tag-add-btn"
                                    onClick={() => {
                                      setActiveDocForTag(doc);
                                      setNewTagName('');
                                      setTagError(null);
                                    }}
                                    title="Add tag to document"
                                  >
                                    <TagIcon size={11} strokeWidth={1.75} />
                                    <span>+ Tag</span>
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="cell-date">
                              {new Date(selectedFolderId === 'TRASH' && doc.deletedAt ? doc.deletedAt : doc.createdAt).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </td>

                            <td className="cell-actions">
                              {doc.status === 'TRASH' ? (
                                <div className="action-buttons-group">
                                  {doc.currentVersionId && (
                                    <button
                                      type="button"
                                      className="action-pill-btn view-btn"
                                      onClick={() => openPreview(doc)}
                                      title="Preview document in-app"
                                    >
                                      <Eye size={13} strokeWidth={1.75} />
                                      <span>View</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="action-pill-btn restore-btn"
                                    onClick={() => handleRestore(doc)}
                                    title="Restore document to active status"
                                  >
                                    <RotateCcw size={13} strokeWidth={1.75} />
                                    <span>Restore</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="action-pill-btn delete-forever-btn"
                                    onClick={() => requestPermanentDelete(doc)}
                                    title="Permanently purge document and S3 binaries"
                                  >
                                    <Trash2 size={13} strokeWidth={1.75} />
                                    <span>Delete Forever</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="action-buttons-group">
                                  {doc.currentVersionId && (
                                    <button
                                      type="button"
                                      className="action-pill-btn view-btn"
                                      onClick={() => openPreview(doc)}
                                      title="Preview document in-app"
                                    >
                                      <Eye size={13} strokeWidth={1.75} />
                                      <span>View</span>
                                    </button>
                                  )}

                                  {doc.currentVersionId && (
                                    <button
                                      type="button"
                                      className="action-pill-btn download-btn"
                                      onClick={() => handleDownload(doc)}
                                      title="Download document payload"
                                    >
                                      <Download size={13} strokeWidth={1.75} />
                                      <span>Download</span>
                                    </button>
                                  )}

                                  {doc.currentVersionId && doc.status === 'ACTIVE' && (
                                    <button
                                      type="button"
                                      className="action-pill-btn share-btn"
                                      onClick={() => openShareModal(doc)}
                                      title="Create expiring external share link"
                                    >
                                      <Share2 size={13} strokeWidth={1.75} />
                                      <span>Share</span>
                                    </button>
                                  )}

                                  {doc.status === 'ARCHIVED' && (
                                    <button
                                      type="button"
                                      className="action-pill-btn unarchive-btn"
                                      onClick={() => handleUnarchive(doc)}
                                      title="Restore document to active status"
                                    >
                                      <RotateCcw size={13} strokeWidth={1.75} />
                                      <span>Unarchive</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    className="action-pill-btn pipeline-btn"
                                    onClick={() => openJobsDrawer(doc)}
                                    title="Inspect async SQS processing pipeline"
                                  >
                                    <Zap size={13} strokeWidth={1.75} />
                                    <span>Jobs</span>
                                  </button>

                                  {doc.status !== 'ARCHIVED' && (
                                    <button
                                      type="button"
                                      className="action-pill-btn archive-btn"
                                      onClick={() => handleArchive(doc)}
                                      title="Archive document"
                                    >
                                      <Archive size={13} strokeWidth={1.75} />
                                      <span>Archive</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    className="action-pill-btn delete-btn"
                                    onClick={() => handleTrash(doc)}
                                    title="Move to Recently Deleted"
                                  >
                                    <Trash2 size={13} strokeWidth={1.75} />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          <Footer />
        </main>
      </div>

      {/* ======================================================================
          MODALS & DRAWERS
          ====================================================================== */}

      {/* New Folder Modal */}
      <AnimatePresence>
        {isCreateFolderOpen && (
          <motion.div className="modal-backdrop" {...BACKDROP_MOTION} onClick={() => setIsCreateFolderOpen(false)}>
            <motion.div className="modal-card modal-compact" {...MODAL_MOTION} onClick={e => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Create New Folder</h3>
              <button className="modal-dismiss" onClick={() => setIsCreateFolderOpen(false)} aria-label="Close modal">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <p className="modal-caption">Organize workspace documents under a dedicated category.</p>

            <form onSubmit={handleCreateFolder}>
              <div className="form-field">
                <label htmlFor="new-folder-name">Folder Name</label>
                <input
                  id="new-folder-name"
                  type="text"
                  placeholder="e.g. Legal, Invoices, Marketing"
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              {folderError && <div className="error-alert">{folderError}</div>}

              <div className="modal-button-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsCreateFolderOpen(false)}
                  disabled={isCreatingFolder}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isCreatingFolder || !newFolderName.trim()}
                >
                  {isCreatingFolder ? 'Creating...' : 'Create Folder'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add / Attach Tag Modal */}
      <AnimatePresence>
        {activeDocForTag && (
          <motion.div className="modal-backdrop" {...BACKDROP_MOTION} onClick={() => setActiveDocForTag(null)}>
            <motion.div className="modal-card modal-compact" {...MODAL_MOTION} onClick={e => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Attach Tag: {activeDocForTag.name}</h3>
              <button className="modal-dismiss" onClick={() => setActiveDocForTag(null)} aria-label="Close modal">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <p className="modal-caption">Add classification tags to filter and search this document.</p>

            <form onSubmit={handleAddTag}>
              <div className="form-field">
                <label htmlFor="new-tag-name">Tag Name</label>
                <input
                  id="new-tag-name"
                  type="text"
                  placeholder="e.g. Q4-Report, Confidential, Review"
                  value={newTagName}
                  onChange={e => setNewTagName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              {tagError && <div className="error-alert">{tagError}</div>}

              {knownTags.length > 0 && (
                <div className="tag-suggestions-box">
                  <span className="suggestions-label">EXISTING WORKSPACE TAGS</span>
                  <div className="suggestions-list">
                    {knownTags
                      .filter(t => !(docTags[activeDocForTag.id] || []).some(dt => dt.id === t.id))
                      .map(t => (
                        <button
                          key={t.id}
                          type="button"
                          className="suggestion-token"
                          onClick={() => handleAttachExistingTag(activeDocForTag.id, t)}
                        >
                          + #{t.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="modal-button-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setActiveDocForTag(null)}
                  disabled={isSubmittingTag}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isSubmittingTag || !newTagName.trim()}
                >
                  {isSubmittingTag ? 'Attaching...' : 'Add Tag'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload Document Modal */}
      <AnimatePresence>
        {isUploadOpen && (
          <motion.div className="modal-backdrop" {...BACKDROP_MOTION} onClick={() => !isUploading && setIsUploadOpen(false)}>
            <motion.div className="modal-card modal-medium" {...MODAL_MOTION} onClick={e => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Upload Document</h3>
              <button
                className="modal-dismiss"
                onClick={() => !isUploading && setIsUploadOpen(false)}
                disabled={isUploading}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <p className="modal-caption">
              Upload files directly into CloudDocs with presigned storage validation and async processing.
            </p>

            <form onSubmit={handleUpload}>
              <div className="form-field">
                <label htmlFor="upload-doc-name">Document Title *</label>
                <input
                  id="upload-doc-name"
                  type="text"
                  placeholder="e.g. Annual Financial Statement"
                  value={docName}
                  onChange={e => setDocName(e.target.value)}
                  required
                  disabled={isUploading}
                />
              </div>

              <div className="form-field">
                <label htmlFor="upload-doc-desc">Description (Optional)</label>
                <input
                  id="upload-doc-desc"
                  type="text"
                  placeholder="Summary of document purpose and contents"
                  value={docDescription}
                  onChange={e => setDocDescription(e.target.value)}
                  disabled={isUploading}
                />
              </div>

              <div className="form-field">
                <label htmlFor="upload-folder-select">Assign to Folder</label>
                <select
                  id="upload-folder-select"
                  value={uploadFolderId}
                  onChange={e => setUploadFolderId(e.target.value)}
                  disabled={isUploading}
                >
                  <option value="">(No folder — Unfiled)</option>
                  {folders.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label>File Payload *</label>
                <div className={`dropzone-box ${selectedFile ? 'has-file' : ''}`}>
                  <input
                    type="file"
                    id="file-input"
                    className="file-hidden-input"
                    accept=".txt,.pdf,.png"
                    onChange={handleFileSelect}
                    disabled={isUploading}
                  />
                  <label htmlFor="file-input" className="dropzone-label">
                    <div className="dropzone-icon">
                      <UploadCloud size={28} strokeWidth={1.75} />
                    </div>
                    {selectedFile ? (
                      <div className="selected-file-details">
                        <span className="file-name">{selectedFile.name}</span>
                        <span className="file-size">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                        <span className="file-change-hint">Click to replace file</span>
                      </div>
                    ) : (
                      <div className="dropzone-text-group">
                        <span className="dropzone-main-text">Click to browse file from device</span>
                        <span className="dropzone-sub-text">Supported formats: .txt, .pdf, .png (Max 10 MB)</span>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              {uploadStatus && (
                <div className="modal-upload-progress">
                  <div className="upload-status-indicator">
                    <div className="mini-spin" />
                    <span>{uploadStatus}</span>
                    <span className="mono-num" style={{ marginLeft: 'auto' }}>{uploadPercent}%</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${uploadPercent}%` }} />
                  </div>
                </div>
              )}

              <div className="modal-button-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsUploadOpen(false)}
                  disabled={isUploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isUploading || !selectedFile || !docName.trim()}
                >
                  {isUploading ? 'Uploading...' : 'Start Upload'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Team Members Modal */}
      <AnimatePresence>
        {isMembersOpen && selectedTenant && (
          <motion.div className="modal-backdrop" {...BACKDROP_MOTION} onClick={() => setIsMembersOpen(false)}>
            <motion.div className="modal-card modal-wide" {...MODAL_MOTION} onClick={e => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Workspace Team: {selectedTenant.name}</h3>
              <button className="modal-dismiss" onClick={() => setIsMembersOpen(false)} aria-label="Close modal">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <p className="modal-caption">
              Control member permissions and multi-tenant access boundaries for this workspace.
            </p>

            {memberError && <div className="error-alert">{memberError}</div>}

            {isLoadingMembers ? (
              <div className="skeleton-stack">
                <div className="skeleton-line skeleton-lg" />
                <div className="skeleton-line skeleton-md" />
              </div>
            ) : memberships.length === 0 ? (
              <div className="empty-state-mini">No members found in this workspace.</div>
            ) : (
              <div className="members-scroll-list">
                {memberships.map(m => {
                  const email = m.userEmail || `User (${m.userId.substring(0, 8)}...)`;
                  const isCurrentUser = email === userEmail;
                  return (
                    <div key={m.id} className="member-row-item">
                      <div className="member-avatar-box">
                        {email.charAt(0).toUpperCase()}
                      </div>
                      <div className="member-meta-block">
                        <span className="member-email-title">{email}</span>
                        <span className="member-id-subtitle mono-num">ID: {m.id.substring(0, 8)}...</span>
                      </div>
                      <div className="member-role-group">
                        <span className={`role-pill role-${m.role.toLowerCase().replace('tenant_', '')}`}>
                          {m.role === 'TENANT_ADMIN' ? 'Admin' : m.role === 'COLLABORATOR' ? 'Collaborator' : 'Viewer'}
                        </span>
                        <button
                          type="button"
                          className="btn-member-remove"
                          disabled={isCurrentUser}
                          onClick={() => requestRemoveMember(m)}
                          title={isCurrentUser ? 'Cannot remove yourself' : 'Remove member'}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="add-member-footer-panel">
              <h4>Add New Team Member</h4>
              <form onSubmit={handleAddMember} className="add-member-grid">
                <input
                  type="email"
                  placeholder="member@company.com"
                  value={newMemberEmail}
                  onChange={e => setNewMemberEmail(e.target.value)}
                  required
                  disabled={isAddingMember}
                  className="add-member-input"
                />
                <select
                  value={newMemberRole}
                  onChange={e => setNewMemberRole(e.target.value as any)}
                  disabled={isAddingMember}
                  className="add-member-select"
                >
                  <option value="COLLABORATOR">COLLABORATOR</option>
                  <option value="VIEWER">VIEWER</option>
                  <option value="TENANT_ADMIN">TENANT_ADMIN</option>
                </select>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isAddingMember || !newMemberEmail.trim()}
                >
                  {isAddingMember ? 'Adding...' : 'Add'}
                </button>
              </form>
            </div>

            <div className="modal-button-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsMembersOpen(false)}
              >
                Close
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Processing Pipeline Jobs Drawer */}
      <AnimatePresence>
        {activeDocForJobs && (
          <motion.div className="drawer-backdrop" {...BACKDROP_MOTION} onClick={() => setActiveDocForJobs(null)}>
            <motion.div className="drawer-surface" {...DRAWER_MOTION} onClick={e => e.stopPropagation()}>
            <div className="drawer-top-bar">
              <div className="drawer-heading-group">
                <h3>Pipeline Execution Jobs</h3>
                <span className="drawer-target-doc">Document: <strong>{activeDocForJobs.name}</strong></span>
              </div>
              <button className="drawer-dismiss-btn" onClick={() => setActiveDocForJobs(null)} aria-label="Close drawer">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="drawer-scroll-body">
              {isLoadingJobs ? (
                <div className="skeleton-stack">
                  <div className="skeleton-line skeleton-lg" />
                  <div className="skeleton-line skeleton-md" />
                </div>
              ) : jobs.length === 0 ? (
                <div className="drawer-empty">
                  <Zap size={28} strokeWidth={1.5} />
                  <h4>No asynchronous jobs</h4>
                  <p>No processing jobs registered for this document yet.</p>
                </div>
              ) : (
                <div className="jobs-stack">
                  {jobs.map(job => (
                    <div key={job.id} className="job-record-card">
                      <div className="job-record-header">
                        <span className={`status-pill status-${job.status.toLowerCase()}`}>
                          <span className="pill-dot" />
                          {job.status}
                        </span>
                        <span className="job-attempts-pill mono-num">Attempts: {job.attemptCount ?? 0}</span>
                      </div>
                      <div className="job-meta-row">
                        <span className="job-id-code">ID: {job.id}</span>
                        <span className="job-date">
                          {new Date(job.completedAt || job.startedAt || job.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      {job.resultSummary && (
                        <div className="intelligence-summary-box" style={{ marginTop: 8 }}>
                          <span className="intelligence-label">
                            <Sparkles size={11} strokeWidth={1.75} />
                            <span>Extracted Summary</span>
                          </span>
                          <p>{job.resultSummary}</p>
                        </div>
                      )}
                      {job.failureReason && (
                        <div className="job-error-box">{job.failureReason}</div>
                      )}
                      {job.status === 'FAILED' && (
                        <button
                          type="button"
                          className="btn-retry-job"
                          onClick={() => handleRetryJob(job.id)}
                        >
                          Retry SQS Task
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expiring Share Link Modal */}
      <AnimatePresence>
        {activeDocForShare && (
          <motion.div className="modal-backdrop" {...BACKDROP_MOTION} onClick={() => setActiveDocForShare(null)}>
            <motion.div className="modal-card modal-wide" {...MODAL_MOTION} onClick={e => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Share Document: {activeDocForShare.name}</h3>
              <button className="modal-dismiss" onClick={() => setActiveDocForShare(null)} aria-label="Close modal">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <p className="modal-caption">
              Create time-limited external share links with optional download limits and instant revocation.
            </p>

            {shareError && <div className="error-alert">{shareError}</div>}

            {createdShare && (
              <div className="share-created-banner">
                <span className="intelligence-label">Share Link Ready</span>
                <div className="share-copy-row">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}${createdShare.sharePath}`}
                    className="share-url-readonly"
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => copyShareUrl(createdShare.sharePath)}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={copiedShareUrl ? 'check' : 'copy'}
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        transition={TRANSITION_FAST}
                        style={{ display: 'inline-flex', alignItems: 'center' }}
                      >
                        {copiedShareUrl ? <Check size={14} strokeWidth={1.75} /> : <Copy size={14} strokeWidth={1.75} />}
                      </motion.span>
                    </AnimatePresence>
                    <span>{copiedShareUrl ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateShare} className="share-form-grid">
              <div className="form-field">
                <label htmlFor="share-label">Label (Optional)</label>
                <input
                  id="share-label"
                  type="text"
                  placeholder="e.g. Client Review, Board Packet"
                  value={shareLabel}
                  onChange={e => setShareLabel(e.target.value)}
                  disabled={isCreatingShare}
                />
              </div>
              <div className="form-field">
                <label htmlFor="share-expiry">Expires In</label>
                <select
                  id="share-expiry"
                  value={shareExpiryHours}
                  onChange={e => setShareExpiryHours(Number(e.target.value))}
                  disabled={isCreatingShare}
                >
                  <option value={1}>1 Hour</option>
                  <option value={24}>24 Hours</option>
                  <option value={168}>7 Days</option>
                  <option value={720}>30 Days</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="share-max-dl">Max Downloads (Optional)</label>
                <input
                  id="share-max-dl"
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={shareMaxDownloads}
                  onChange={e => setShareMaxDownloads(e.target.value)}
                  disabled={isCreatingShare}
                />
              </div>
              <div className="share-checkbox-row">
                <label className="share-checkbox-label">
                  <input
                    type="checkbox"
                    checked={shareAllowDownload}
                    onChange={e => setShareAllowDownload(e.target.checked)}
                    disabled={isCreatingShare}
                  />
                  <span>Allow file downloads (uncheck for inline view only)</span>
                </label>
                <button type="submit" className="btn-primary" disabled={isCreatingShare}>
                  {isCreatingShare ? 'Creating...' : 'Generate Share Link'}
                </button>
              </div>
            </form>

            <div className="share-links-section">
              <h4>Existing Share Links</h4>
              {isLoadingShares ? (
                <div className="skeleton-stack">
                  <div className="skeleton-line skeleton-md" />
                  <div className="skeleton-line skeleton-sm" />
                </div>
              ) : shareLinks.length === 0 ? (
                <div className="empty-state-mini">No share links created for this document yet.</div>
              ) : (
                <div className="members-scroll-list">
                  {shareLinks.map(link => {
                    const isRevoked = Boolean(link.revokedAt);
                    const isExpired = !isRevoked && new Date(link.expiresAt).getTime() <= Date.now();
                    const statusLabel = isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active';
                    return (
                      <div key={link.id} className="member-row-item">
                        <div className="member-meta-block">
                          <span className="member-email-title">
                            {link.label || link.tokenHint}
                          </span>
                          <span className="member-id-subtitle mono-num">
                            {link.tokenHint} · Downloads: {link.downloadCount}
                            {link.maxDownloads ? `/${link.maxDownloads}` : ''} · Expires {new Date(link.expiresAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="member-role-group">
                          <span className={`role-pill ${statusLabel === 'Active' ? 'role-admin' : 'role-viewer'}`}>
                            {statusLabel}
                          </span>
                          {!isRevoked && (
                            <button
                              type="button"
                              className="btn-member-remove"
                              onClick={() => handleRevokeShare(link.id)}
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="modal-button-row">
              <button type="button" className="btn-secondary" onClick={() => setActiveDocForShare(null)}>
                Close
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* In-App Document Viewer Modal */}
      <AnimatePresence>
        {previewDoc && (
          <motion.div className="modal-backdrop" {...BACKDROP_MOTION} onClick={closePreview}>
            <motion.div
              className="modal-box modal-viewer-box"
              {...MODAL_MOTION}
              onClick={e => e.stopPropagation()}
            >
            <div className="viewer-header">
              <div className="viewer-title-block">
                <span className="viewer-file-icon">{getFileIcon(previewDoc.name)}</span>
                <div className="viewer-headings">
                  <h3 className="viewer-title">{previewDoc.name}</h3>
                  <span className="viewer-filename mono-num">
                    {previewData ? previewData.contentType : 'Loading preview...'}
                    {previewIntel ? ` · v${previewIntel.versionNumber}` : ''}
                    {previewIntel?.sizeBytes != null ? ` · ${(previewIntel.sizeBytes / 1024).toFixed(1)} KB` : ''}
                    {previewIntel?.pageCount != null ? ` · ${previewIntel.pageCount} pages` : ''}
                    {previewIntel?.wordCount != null ? ` · ${previewIntel.wordCount} words` : ''}
                    {previewIntel?.checksum ? ` · sha256:${previewIntel.checksum.slice(0, 12)}` : ''}
                  </span>
                </div>
              </div>
              <div className="viewer-actions">
                {previewIntel?.extractedText && (
                  <div className="viewer-mode-tabs">
                    <button
                      type="button"
                      className={`viewer-mode-tab ${previewMode === 'file' ? 'active' : ''}`}
                      onClick={() => setPreviewMode('file')}
                    >
                      File Preview
                    </button>
                    <button
                      type="button"
                      className={`viewer-mode-tab ${previewMode === 'extracted' ? 'active' : ''}`}
                      onClick={() => setPreviewMode('extracted')}
                    >
                      Extracted Text
                    </button>
                  </div>
                )}
                {previewDoc.currentVersionId && (
                  <button
                    type="button"
                    className="action-pill-btn download-btn"
                    onClick={() => handleDownload(previewDoc)}
                    title="Download document payload"
                  >
                    <Download size={13} strokeWidth={1.75} />
                    <span>Download</span>
                  </button>
                )}
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={closePreview}
                  aria-label="Close document preview"
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {previewIntel?.summary && (
              <div className="intelligence-summary-box" style={{ margin: '10px 20px 0' }}>
                <span className="intelligence-label">
                  <Sparkles size={11} strokeWidth={1.75} />
                  <span>Document Intelligence Summary</span>
                </span>
                <p>{previewIntel.summary}</p>
              </div>
            )}

            <div className="viewer-content">
              {isLoadingPreview ? (
                <div className="skeleton-stack" style={{ padding: 24, width: '100%' }}>
                  <div className="skeleton-line skeleton-lg" />
                  <div className="skeleton-block" />
                </div>
              ) : previewError ? (
                <div className="state-panel empty">
                  <p className="error-text">{previewError}</p>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => openPreview(previewDoc)}
                  >
                    Retry
                  </button>
                </div>
              ) : previewMode === 'extracted' && previewIntel?.extractedText ? (
                <div className="viewer-text-wrap">
                  <pre className="viewer-pre">
                    <code>{previewIntel.extractedText}</code>
                  </pre>
                </div>
              ) : previewData ? (
                <>
                  {previewData.contentType.includes('pdf') || previewDoc.name.toLowerCase().endsWith('.pdf') ? (
                    <iframe
                      src={previewData.url}
                      title={previewDoc.name}
                      className="viewer-iframe"
                    />
                  ) : previewData.contentType.startsWith('image/') || previewDoc.name.toLowerCase().endsWith('.png') ? (
                    <div className="viewer-image-wrap">
                      <img
                        src={previewData.url}
                        alt={previewDoc.name}
                        className="viewer-image"
                      />
                    </div>
                  ) : previewData.textContent !== undefined || previewData.contentType.includes('text') || previewDoc.name.toLowerCase().endsWith('.txt') ? (
                    <div className="viewer-text-wrap">
                      <pre className="viewer-pre">
                        <code>{previewData.textContent || ''}</code>
                      </pre>
                    </div>
                  ) : (
                    <div className="state-panel empty">
                      <p>Inline preview is not supported for this file type.</p>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => handleDownload(previewDoc)}
                      >
                        Download File
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Confirmation Modal */}
      <ConfirmModal
        dialog={confirmDialog}
        isBusy={isConfirmBusy}
        onClose={() => setConfirmDialog(null)}
        onConfirm={executeConfirm}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
