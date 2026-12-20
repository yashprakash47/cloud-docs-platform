package com.clouddocs.document.infrastructure;

import com.clouddocs.document.domain.DocumentShareLink;
import com.clouddocs.operations.api.ResourceNotFoundException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JdbcShareLinkRepository {
    private final JdbcTemplate jdbc;

    public JdbcShareLinkRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public DocumentShareLink insert(UUID tenantId, UUID documentId, UUID createdBy,
                                    String tokenHash, String tokenHint, String label,
                                    boolean allowDownload, Integer maxDownloads, Instant expiresAt) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO document_share_links(id, tenant_id, document_id, created_by, token_hash, token_hint, label, allow_download, max_downloads, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tenantId, documentId, createdBy, tokenHash, tokenHint, label, allowDownload, maxDownloads, Timestamp.from(expiresAt));
        return findByIdAndDocument(tenantId, documentId, id);
    }

    public DocumentShareLink findByIdAndDocument(UUID tenantId, UUID documentId, UUID shareId) {
        return jdbc.query(
                "SELECT * FROM document_share_links WHERE tenant_id = ? AND document_id = ? AND id = ?",
                this::map, tenantId, documentId, shareId)
                .stream().findFirst().orElseThrow(() -> new ResourceNotFoundException("Share link not found"));
    }

    public List<DocumentShareLink> findByDocument(UUID tenantId, UUID documentId) {
        return jdbc.query(
                "SELECT * FROM document_share_links WHERE tenant_id = ? AND document_id = ? ORDER BY created_at DESC",
                this::map, tenantId, documentId);
    }

    public Optional<DocumentShareLink> findByTokenHash(String tokenHash) {
        return jdbc.query(
                "SELECT * FROM document_share_links WHERE token_hash = ?",
                this::map, tokenHash).stream().findFirst();
    }

    public int revoke(UUID tenantId, UUID documentId, UUID shareId) {
        return jdbc.update(
                "UPDATE document_share_links SET revoked_at = CURRENT_TIMESTAMP WHERE tenant_id = ? AND document_id = ? AND id = ? AND revoked_at IS NULL",
                tenantId, documentId, shareId);
    }

    public int incrementDownloadCountIfAllowed(UUID shareId) {
        return jdbc.update("""
                UPDATE document_share_links
                SET download_count = download_count + 1
                WHERE id = ?
                  AND revoked_at IS NULL
                  AND expires_at > CURRENT_TIMESTAMP
                  AND allow_download = TRUE
                  AND (max_downloads IS NULL OR download_count < max_downloads)
                """, shareId);
    }

    private DocumentShareLink map(ResultSet rs, int rowNum) throws SQLException {
        return new DocumentShareLink(
                rs.getObject("id", UUID.class),
                rs.getObject("tenant_id", UUID.class),
                rs.getObject("document_id", UUID.class),
                rs.getObject("created_by", UUID.class),
                rs.getString("token_hint"),
                rs.getString("label"),
                rs.getBoolean("allow_download"),
                (Integer) rs.getObject("max_downloads"),
                rs.getInt("download_count"),
                instant(rs, "expires_at"),
                instant(rs, "revoked_at"),
                instant(rs, "created_at")
        );
    }

    private Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp ts = rs.getTimestamp(column);
        return ts == null ? null : ts.toInstant();
    }
}
