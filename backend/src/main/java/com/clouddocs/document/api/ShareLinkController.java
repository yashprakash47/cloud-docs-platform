package com.clouddocs.document.api;

import com.clouddocs.document.application.ShareLinkService;
import com.clouddocs.document.domain.DocumentShareLink;
import com.clouddocs.identity.application.AuthenticationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tenants/{tenantId}/documents/{documentId}/shares")
public class ShareLinkController {
    private final AuthenticationService authentication;
    private final ShareLinkService shareLinks;

    public ShareLinkController(AuthenticationService authentication, ShareLinkService shareLinks) {
        this.authentication = authentication;
        this.shareLinks = shareLinks;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ShareLinkService.CreatedShareLink create(
            @PathVariable UUID tenantId,
            @PathVariable UUID documentId,
            @Valid @RequestBody CreateShareLinkRequest body,
            HttpServletRequest request) {
        int hours = body.expiresInHours() == null ? 24 : body.expiresInHours();
        boolean allowDownload = body.allowDownload() == null || body.allowDownload();
        return shareLinks.create(
                authentication.requireCurrentUser(request),
                tenantId,
                documentId,
                body.label(),
                hours,
                allowDownload,
                body.maxDownloads());
    }

    @GetMapping
    public List<DocumentShareLink> list(
            @PathVariable UUID tenantId,
            @PathVariable UUID documentId,
            HttpServletRequest request) {
        return shareLinks.list(authentication.requireCurrentUser(request), tenantId, documentId);
    }

    @PostMapping("/{shareId}/revoke")
    public DocumentShareLink revoke(
            @PathVariable UUID tenantId,
            @PathVariable UUID documentId,
            @PathVariable UUID shareId,
            HttpServletRequest request) {
        return shareLinks.revoke(authentication.requireCurrentUser(request), tenantId, documentId, shareId);
    }

    public record CreateShareLinkRequest(
            @Size(max = 200) String label,
            @Min(1) @Max(720) Integer expiresInHours,
            Boolean allowDownload,
            @Min(1) Integer maxDownloads) {}
}
