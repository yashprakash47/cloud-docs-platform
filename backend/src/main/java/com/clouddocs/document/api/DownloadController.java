package com.clouddocs.document.api;

import com.clouddocs.document.application.DocumentService;
import com.clouddocs.document.domain.DocumentVersion;
import com.clouddocs.identity.application.AuthenticationService;
import com.clouddocs.operations.api.ResourceNotFoundException;
import com.clouddocs.storage.application.DocumentStorage;
import com.clouddocs.storage.application.PresignedTransfer;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/documents/{documentId}/versions/{versionId}")
public class DownloadController {
    private static final Duration PRESIGN_DOWNLOAD_TTL = Duration.ofMinutes(5);

    private final AuthenticationService authentication;
    private final DocumentService documents;
    private final DocumentStorage storage;

    public DownloadController(AuthenticationService authentication, DocumentService documents, DocumentStorage storage) {
        this.authentication = authentication;
        this.documents = documents;
        this.storage = storage;
    }

    @GetMapping("/content")
    public ResponseEntity<InputStreamResource> download(
            @PathVariable UUID tenantId,
            @PathVariable UUID documentId,
            @PathVariable UUID versionId,
            @RequestParam(defaultValue = "attachment") String disposition,
            HttpServletRequest request) {
        DocumentVersion version = documents.requireVersionForRead(authentication.requireCurrentUser(request), tenantId, documentId, versionId);
        if (!storage.exists(version.storageReference())) {
            throw new ResourceNotFoundException("Stored document content was not found");
        }
        try {
            ContentDisposition contentDisposition = "inline".equalsIgnoreCase(disposition)
                    ? ContentDisposition.inline().filename(version.originalFilename()).build()
                    : ContentDisposition.attachment().filename(version.originalFilename()).build();

            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(version.contentType()))
                    .contentLength(version.sizeBytes())
                    .header(HttpHeaders.CONTENT_DISPOSITION, contentDisposition.toString())
                    .body(new InputStreamResource(storage.download(version.storageReference())));
        } catch (IOException | IllegalArgumentException exception) {
            throw new ResourceNotFoundException("Stored document content was not found");
        }
    }

    @GetMapping("/download-url")
    public DownloadUrlResponse presignedDownloadUrl(
            @PathVariable UUID tenantId,
            @PathVariable UUID documentId,
            @PathVariable UUID versionId,
            @RequestParam(defaultValue = "attachment") String disposition,
            HttpServletRequest request) {
        DocumentVersion version = documents.requireVersionForRead(authentication.requireCurrentUser(request), tenantId, documentId, versionId);
        if (!storage.exists(version.storageReference())) {
            throw new ResourceNotFoundException("Stored document content was not found");
        }
        boolean inline = "inline".equalsIgnoreCase(disposition);
        Optional<PresignedTransfer> presigned = storage.presignDownload(
                version.storageReference(), version.originalFilename(), version.contentType(), inline, PRESIGN_DOWNLOAD_TTL);
        if (presigned.isPresent()) {
            PresignedTransfer transfer = presigned.get();
            return new DownloadUrlResponse(transfer.url(), transfer.expiresAt(), transfer.provider(), version.originalFilename());
        }
        String fallbackUrl = "/api/v1/tenants/%s/documents/%s/versions/%s/content?disposition=%s"
                .formatted(tenantId, documentId, versionId, inline ? "inline" : "attachment");
        return new DownloadUrlResponse(fallbackUrl, Instant.now().plus(PRESIGN_DOWNLOAD_TTL), "proxy", version.originalFilename());
    }

    public record DownloadUrlResponse(String url, Instant expiresAt, String provider, String filename) {}
}
