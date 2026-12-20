package com.clouddocs.document.api;

import com.clouddocs.document.application.ShareLinkService;
import com.clouddocs.document.domain.DocumentVersion;
import com.clouddocs.operations.api.ResourceNotFoundException;
import com.clouddocs.storage.application.DocumentStorage;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;

@RestController
@RequestMapping("/api/v1/shares")
public class PublicShareController {
    private final ShareLinkService shareLinks;
    private final DocumentStorage storage;

    public PublicShareController(ShareLinkService shareLinks, DocumentStorage storage) {
        this.shareLinks = shareLinks;
        this.storage = storage;
    }

    @GetMapping("/{token}")
    public ShareLinkService.PublicShareMetadata metadata(@PathVariable String token) {
        return shareLinks.resolvePublicMetadata(token);
    }

    @GetMapping("/{token}/content")
    public ResponseEntity<InputStreamResource> content(
            @PathVariable String token,
            @RequestParam(defaultValue = "attachment") String disposition) {
        boolean inline = "inline".equalsIgnoreCase(disposition);
        DocumentVersion version = shareLinks.resolveForPublicContent(token, inline);
        if (!storage.exists(version.storageReference())) {
            throw new ResourceNotFoundException("Stored document content was not found");
        }
        try {
            ContentDisposition contentDisposition = inline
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
}
