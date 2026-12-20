package com.clouddocs.document.infrastructure;

import com.clouddocs.document.domain.*;
import com.clouddocs.operations.api.ResourceNotFoundException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Repository
public class JdbcDocumentRepository {
    private final JdbcTemplate jdbc;

    public JdbcDocumentRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Document insert(UUID tenantId, UUID ownerId, UUID folderId, String name, String description) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO documents(id,tenant_id,owner_user_id,folder_id,name,description,status) VALUES (?,?,?,?,?,?,'ACTIVE')",
                id, tenantId, ownerId, folderId, name, description);
        return findByIdAndTenant(id, tenantId);
    }

    public Document findByIdAndTenant(UUID id, UUID tenantId) {
        return jdbc.query("SELECT * FROM documents WHERE id=? AND tenant_id=?", this::map, id, tenantId)
                .stream().findFirst().orElseThrow(() -> new ResourceNotFoundException("Document not found in this tenant"));
    }

    public PageResponse<Document> findPage(UUID tenantId, DocumentStatus status, int page, int size) {
        return searchPage(tenantId, status, null, page, size);
    }

    public PageResponse<Document> searchPage(UUID tenantId, DocumentStatus status, String query, int page, int size) {
        StringBuilder where = new StringBuilder(" WHERE d.tenant_id = ?");
        List<Object> params = new ArrayList<>();
        params.add(tenantId);

        if (status != null) {
            where.append(" AND d.status = ?");
            params.add(status.name());
        }

        if (query != null && !query.isBlank()) {
            String pattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
            where.append("""
                     AND (
                        LOWER(d.name) LIKE ?
                        OR LOWER(COALESCE(d.description, '')) LIKE ?
                        OR EXISTS (
                            SELECT 1 FROM folders f
                            WHERE f.tenant_id = d.tenant_id AND f.id = d.folder_id
                              AND LOWER(f.name) LIKE ?
                        )
                        OR EXISTS (
                            SELECT 1 FROM document_tags dt
                            JOIN tags t ON t.tenant_id = dt.tenant_id AND t.id = dt.tag_id
                            WHERE dt.tenant_id = d.tenant_id AND dt.document_id = d.id
                              AND LOWER(t.name) LIKE ?
                        )
                        OR EXISTS (
                            SELECT 1 FROM document_versions dv
                            WHERE dv.tenant_id = d.tenant_id AND dv.document_id = d.id
                              AND (
                                  LOWER(COALESCE(dv.original_filename, '')) LIKE ?
                                  OR LOWER(COALESCE(dv.summary, '')) LIKE ?
                                  OR LOWER(COALESCE(dv.extracted_text, '')) LIKE ?
                              )
                        )
                    )
                    """);
            for (int i = 0; i < 7; i++) {
                params.add(pattern);
            }
        }

        Long totalObj = jdbc.queryForObject("SELECT COUNT(*) FROM documents d" + where, Long.class, params.toArray());
        long total = totalObj == null ? 0L : totalObj;

        List<Object> pageParams = new ArrayList<>(params);
        pageParams.add(size);
        pageParams.add(page * size);

        List<Document> items = jdbc.query(
                "SELECT d.* FROM documents d" + where + " ORDER BY d.created_at DESC LIMIT ? OFFSET ?",
                this::map,
                pageParams.toArray());
        return new PageResponse<>(items, page, size, total, (int) Math.ceil((double) total / size));
    }

    public void update(UUID id, UUID tenantId, String name, String description, UUID folderId) {
        jdbc.update("UPDATE documents SET name=?, description=?, folder_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=?", name, description, folderId, id, tenantId);
    }

    public void archive(UUID id, UUID tenantId) {
        jdbc.update("UPDATE documents SET status='ARCHIVED', archived_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=?", id, tenantId);
    }

    public void trash(UUID id, UUID tenantId) {
        jdbc.update("UPDATE documents SET status='TRASH', deleted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=?", id, tenantId);
    }

    public void restore(UUID id, UUID tenantId) {
        jdbc.update("UPDATE documents SET status='ACTIVE', deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=?", id, tenantId);
    }

    public void unarchive(UUID id, UUID tenantId) {
        jdbc.update("UPDATE documents SET status='ACTIVE', archived_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=?", id, tenantId);
    }

    public List<String> findStorageReferences(UUID tenantId, UUID documentId) {
        return jdbc.queryForList("SELECT storage_reference FROM document_versions WHERE tenant_id=? AND document_id=?", String.class, tenantId, documentId);
    }

    @Transactional
    public void deletePermanently(UUID tenantId, UUID documentId) {
        jdbc.update("UPDATE documents SET current_version_id=NULL WHERE id=? AND tenant_id=?", documentId, tenantId);
        jdbc.update("DELETE FROM document_share_links WHERE tenant_id=? AND document_id=?", tenantId, documentId);
        jdbc.update("DELETE FROM processing_attempts WHERE processing_job_id IN (SELECT id FROM processing_jobs WHERE tenant_id=? AND document_id=?)", tenantId, documentId);
        jdbc.update("DELETE FROM processing_jobs WHERE tenant_id=? AND document_id=?", tenantId, documentId);
        jdbc.update("DELETE FROM document_tags WHERE tenant_id=? AND document_id=?", tenantId, documentId);
        jdbc.update("DELETE FROM document_versions WHERE tenant_id=? AND document_id=?", tenantId, documentId);
        jdbc.update("DELETE FROM documents WHERE id=? AND tenant_id=?", documentId, tenantId);
    }

    public record ExpiredTrashItem(UUID tenantId, UUID documentId) {}

    public List<ExpiredTrashItem> findExpiredTrash(Instant cutoff) {
        return jdbc.query("SELECT tenant_id, id FROM documents WHERE status='TRASH' AND deleted_at IS NOT NULL AND deleted_at < ?",
                (rs, rowNum) -> new ExpiredTrashItem(rs.getObject("tenant_id", UUID.class), rs.getObject("id", UUID.class)),
                Timestamp.from(cutoff));
    }

    public int nextVersion(UUID documentId, UUID tenantId) {
        return jdbc.queryForObject("SELECT COALESCE(MAX(version_number),0)+1 FROM document_versions WHERE document_id=? AND tenant_id=?", Integer.class, documentId, tenantId);
    }

    public DocumentVersion findVersion(UUID tenantId, UUID documentId, UUID versionId) {
        return jdbc.query("SELECT * FROM document_versions WHERE tenant_id=? AND document_id=? AND id=?", this::mapVersion, tenantId, documentId, versionId)
                .stream().findFirst().orElseThrow(() -> new ResourceNotFoundException("Document version not found in this tenant"));
    }

    public Optional<DocumentVersion> findVersionOptional(UUID tenantId, UUID documentId, UUID versionId) {
        return jdbc.query("SELECT * FROM document_versions WHERE tenant_id=? AND document_id=? AND id=?", this::mapVersion, tenantId, documentId, versionId)
                .stream().findFirst();
    }

    public Optional<DocumentVersion> findVersionByStorageReference(UUID tenantId, UUID documentId, String storageReference) {
        return jdbc.query("SELECT * FROM document_versions WHERE tenant_id=? AND document_id=? AND storage_reference=?",
                this::mapVersion, tenantId, documentId, storageReference).stream().findFirst();
    }

    public DocumentVersion insertVersion(UUID tenantId, UUID documentId, int version, String ref, String originalFilename, String contentType, long size, String checksum, UUID uploader) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO document_versions(id,tenant_id,document_id,version_number,storage_reference,original_filename,content_type,size_bytes,checksum,uploaded_by) VALUES (?,?,?,?,?,?,?,?,?,?)", id, tenantId, documentId, version, ref, originalFilename, contentType, size, checksum, uploader);
        jdbc.update("UPDATE documents SET current_version_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=?", id, documentId, tenantId);
        return jdbc.queryForObject("SELECT * FROM document_versions WHERE id=?", this::mapVersion, id);
    }

    public void saveVersionIntelligence(UUID tenantId, UUID documentId, UUID versionId,
                                        String extractedText, String summary, Integer pageCount,
                                        Integer wordCount, String extractedMetadata) {
        jdbc.update("""
                UPDATE document_versions
                SET extracted_text = ?, summary = ?, page_count = ?, word_count = ?, extracted_metadata = ?
                WHERE tenant_id = ? AND document_id = ? AND id = ?
                """, extractedText, summary, pageCount, wordCount, extractedMetadata, tenantId, documentId, versionId);
    }

    public Optional<DocumentIntelligence> findIntelligence(UUID tenantId, UUID documentId, UUID versionId) {
        return jdbc.query("""
                SELECT id, version_number, original_filename, content_type, size_bytes, checksum,
                       summary, page_count, word_count, extracted_text, extracted_metadata, created_at
                FROM document_versions
                WHERE tenant_id = ? AND document_id = ? AND id = ?
                """,
                (rs, rowNum) -> new DocumentIntelligence(
                        rs.getObject("id", UUID.class),
                        rs.getInt("version_number"),
                        rs.getString("original_filename"),
                        rs.getString("content_type"),
                        rs.getLong("size_bytes"),
                        rs.getString("checksum"),
                        rs.getString("summary"),
                        (Integer) rs.getObject("page_count"),
                        (Integer) rs.getObject("word_count"),
                        rs.getString("extracted_text"),
                        rs.getString("extracted_metadata"),
                        instant(rs, "created_at")
                ),
                tenantId, documentId, versionId).stream().findFirst();
    }

    private Document map(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Document(
                rs.getObject("id", UUID.class),
                rs.getObject("tenant_id", UUID.class),
                rs.getObject("owner_user_id", UUID.class),
                rs.getObject("folder_id", UUID.class),
                rs.getString("name"),
                rs.getString("description"),
                DocumentStatus.valueOf(rs.getString("status")),
                rs.getObject("current_version_id", UUID.class),
                instant(rs, "created_at"),
                instant(rs, "updated_at"),
                instant(rs, "archived_at"),
                instant(rs, "deleted_at")
        );
    }

    private DocumentVersion mapVersion(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new DocumentVersion(
                rs.getObject("id", UUID.class),
                rs.getObject("tenant_id", UUID.class),
                rs.getObject("document_id", UUID.class),
                rs.getInt("version_number"),
                rs.getString("storage_reference"),
                rs.getString("original_filename"),
                rs.getString("content_type"),
                rs.getLong("size_bytes"),
                rs.getString("checksum"),
                rs.getObject("uploaded_by", UUID.class),
                instant(rs, "created_at")
        );
    }

    private Instant instant(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }
}
