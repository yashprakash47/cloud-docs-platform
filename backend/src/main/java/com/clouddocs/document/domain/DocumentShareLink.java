package com.clouddocs.document.domain;

import java.time.Instant;
import java.util.UUID;

public record DocumentShareLink(
        UUID id,
        UUID tenantId,
        UUID documentId,
        UUID createdBy,
        String tokenHint,
        String label,
        boolean allowDownload,
        Integer maxDownloads,
        int downloadCount,
        Instant expiresAt,
        Instant revokedAt,
        Instant createdAt) {
}
