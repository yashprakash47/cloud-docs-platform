CREATE TABLE IF NOT EXISTS document_share_links (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    document_id UUID NOT NULL,
    created_by UUID NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    token_hint VARCHAR(32) NOT NULL,
    label VARCHAR(200),
    allow_download BOOLEAN NOT NULL DEFAULT TRUE,
    max_downloads INTEGER NULL,
    download_count INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT document_share_links_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    CONSTRAINT document_share_links_document_fk FOREIGN KEY (tenant_id, document_id)
        REFERENCES documents (tenant_id, id),
    CONSTRAINT document_share_links_creator_fk FOREIGN KEY (created_by) REFERENCES users (id),
    CONSTRAINT document_share_links_max_downloads_chk CHECK (max_downloads IS NULL OR max_downloads > 0),
    CONSTRAINT document_share_links_download_count_chk CHECK (download_count >= 0)
);

CREATE INDEX IF NOT EXISTS document_share_links_doc_idx
    ON document_share_links (tenant_id, document_id, created_at DESC);
CREATE INDEX IF NOT EXISTS document_share_links_token_idx
    ON document_share_links (token_hash);
