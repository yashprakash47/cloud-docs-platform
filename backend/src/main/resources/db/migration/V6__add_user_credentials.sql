ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(40) NOT NULL DEFAULT 'LOCAL';
ALTER TABLE users ADD COLUMN IF NOT EXISTS external_subject VARCHAR(255);

CREATE INDEX IF NOT EXISTS users_auth_provider_subject_idx
    ON users (auth_provider, external_subject);
