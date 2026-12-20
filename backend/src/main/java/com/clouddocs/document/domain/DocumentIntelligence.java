package com.clouddocs.document.domain;

import java.time.Instant;
import java.util.UUID;

public record DocumentIntelligence(
        UUID versionId,
        int versionNumber,
        String originalFilename,
        String contentType,
        long sizeBytes,
        String checksum,
        String summary,
        Integer pageCount,
        Integer wordCount,
        String extractedText,
        String extractedMetadata,
        Instant createdAt) {
}
