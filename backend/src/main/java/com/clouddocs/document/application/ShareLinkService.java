package com.clouddocs.document.application;

import com.clouddocs.audit.application.AuditService;
import com.clouddocs.audit.domain.AuditAction;
import com.clouddocs.document.domain.*;
import com.clouddocs.document.infrastructure.JdbcDocumentRepository;
import com.clouddocs.document.infrastructure.JdbcShareLinkRepository;
import com.clouddocs.identity.domain.User;
import com.clouddocs.operations.api.ForbiddenOperationException;
import com.clouddocs.operations.api.InvalidRequestException;
import com.clouddocs.operations.api.ResourceNotFoundException;
import com.clouddocs.tenancy.application.TenantAuthorizationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class ShareLinkService {
    private static final int MAX_EXPIRY_HOURS = 24 * 30;
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();

    private final JdbcShareLinkRepository shareRepository;
    private final JdbcDocumentRepository documentRepository;
    private final DocumentService documentService;
    private final TenantAuthorizationService authorization;
    private final AuditService audit;
    private final SecureRandom secureRandom = new SecureRandom();

    public ShareLinkService(
            JdbcShareLinkRepository shareRepository,
            JdbcDocumentRepository documentRepository,
            DocumentService documentService,
            TenantAuthorizationService authorization,
            AuditService audit) {
        this.shareRepository = shareRepository;
        this.documentRepository = documentRepository;
        this.documentService = documentService;
        this.authorization = authorization;
        this.audit = audit;
    }

    @Transactional
    public CreatedShareLink create(User user, UUID tenantId, UUID documentId, String label,
                                   int expiresInHours, boolean allowDownload, Integer maxDownloads) {
        authorization.requireWriteAccess(user, tenantId);
        Document document = documentService.require(tenantId, documentId);
        if (document.status() != DocumentStatus.ACTIVE) {
            throw new InvalidRequestException("Only active documents can be shared externally");
        }
        if (document.currentVersionId() == null) {
            throw new InvalidRequestException("Document must have an uploaded version before sharing");
        }
        if (expiresInHours < 1 || expiresInHours > MAX_EXPIRY_HOURS) {
            throw new InvalidRequestException("Expiration must be between 1 and " + MAX_EXPIRY_HOURS + " hours");
        }
        if (maxDownloads != null && maxDownloads < 1) {
            throw new InvalidRequestException("Max downloads must be at least 1");
        }

        byte[] tokenBytes = new byte[24];
        secureRandom.nextBytes(tokenBytes);
        String rawToken = "cd_" + URL_ENCODER.encodeToString(tokenBytes);
        String tokenHash = sha256(rawToken);
        String tokenHint = rawToken.substring(0, 10) + "...";
        Instant expiresAt = Instant.now().plus(expiresInHours, ChronoUnit.HOURS);
        String cleanLabel = label == null || label.isBlank() ? null : label.trim();

        DocumentShareLink link = shareRepository.insert(
                tenantId, documentId, user.id(), tokenHash, tokenHint, cleanLabel,
                allowDownload, maxDownloads, expiresAt);
        audit.record(tenantId, user.id(), AuditAction.SHARE_LINK_CREATED, "DOCUMENT_SHARE", link.id());
        return new CreatedShareLink(link, rawToken, "/share/" + rawToken);
    }

    public List<DocumentShareLink> list(User user, UUID tenantId, UUID documentId) {
        authorization.requireMembership(user, tenantId);
        documentService.require(tenantId, documentId);
        return shareRepository.findByDocument(tenantId, documentId);
    }

    @Transactional
    public DocumentShareLink revoke(User user, UUID tenantId, UUID documentId, UUID shareId) {
        authorization.requireWriteAccess(user, tenantId);
        documentService.require(tenantId, documentId);
        DocumentShareLink link = shareRepository.findByIdAndDocument(tenantId, documentId, shareId);
        if (link.revokedAt() == null) {
            shareRepository.revoke(tenantId, documentId, shareId);
            audit.record(tenantId, user.id(), AuditAction.SHARE_LINK_REVOKED, "DOCUMENT_SHARE", shareId);
        }
        return shareRepository.findByIdAndDocument(tenantId, documentId, shareId);
    }

    public PublicShareMetadata resolvePublicMetadata(String rawToken) {
        ShareTarget target = resolveActiveTarget(rawToken);
        Optional<DocumentIntelligence> intel = documentRepository.findIntelligence(
                target.link().tenantId(), target.document().id(), target.version().id());
        Integer remaining = target.link().maxDownloads() == null
                ? null
                : Math.max(0, target.link().maxDownloads() - target.link().downloadCount());
        return new PublicShareMetadata(
                target.document().name(),
                target.document().description(),
                target.version().originalFilename(),
                target.version().contentType(),
                target.version().sizeBytes(),
                intel.map(DocumentIntelligence::summary).orElse(null),
                intel.map(DocumentIntelligence::pageCount).orElse(null),
                intel.map(DocumentIntelligence::wordCount).orElse(null),
                target.link().allowDownload(),
                target.link().maxDownloads(),
                target.link().downloadCount(),
                remaining,
                target.link().expiresAt());
    }

    @Transactional
    public DocumentVersion resolveForPublicContent(String rawToken, boolean inline) {
        ShareTarget target = resolveActiveTarget(rawToken);
        if (!inline) {
            if (!target.link().allowDownload()) {
                throw new ForbiddenOperationException("Downloads are disabled for this share link");
            }
            if (shareRepository.incrementDownloadCountIfAllowed(target.link().id()) != 1) {
                throw new ForbiddenOperationException("This share link has expired or reached its download limit");
            }
        }
        return target.version();
    }

    private ShareTarget resolveActiveTarget(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ResourceNotFoundException("Share link not found");
        }
        DocumentShareLink link = shareRepository.findByTokenHash(sha256(rawToken.trim()))
                .orElseThrow(() -> new ResourceNotFoundException("Share link not found"));
        if (link.revokedAt() != null) {
            throw new ForbiddenOperationException("This share link has been revoked");
        }
        if (!link.expiresAt().isAfter(Instant.now())) {
            throw new ForbiddenOperationException("This share link has expired");
        }
        if (link.maxDownloads() != null && link.downloadCount() >= link.maxDownloads()) {
            throw new ForbiddenOperationException("This share link has reached its download limit");
        }
        Document document = documentRepository.findByIdAndTenant(link.documentId(), link.tenantId());
        if (document.status() != DocumentStatus.ACTIVE || document.currentVersionId() == null) {
            throw new ResourceNotFoundException("Shared document is no longer available");
        }
        DocumentVersion version = documentRepository.findVersion(link.tenantId(), document.id(), document.currentVersionId());
        return new ShareTarget(link, document, version);
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private record ShareTarget(DocumentShareLink link, Document document, DocumentVersion version) {}

    public record CreatedShareLink(DocumentShareLink link, String token, String sharePath) {}

    public record PublicShareMetadata(
            String documentName,
            String description,
            String originalFilename,
            String contentType,
            long sizeBytes,
            String summary,
            Integer pageCount,
            Integer wordCount,
            boolean allowDownload,
            Integer maxDownloads,
            int downloadCount,
            Integer remainingDownloads,
            Instant expiresAt) {}
}
