ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS extracted_text TEXT;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS summary VARCHAR(2000);
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS page_count INTEGER;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS word_count INTEGER;
ALTER TABLE document_versions ADD COLUMN IF NOT EXISTS extracted_metadata VARCHAR(4000);

ALTER TABLE processing_jobs ADD COLUMN IF NOT EXISTS result_summary VARCHAR(2000);
