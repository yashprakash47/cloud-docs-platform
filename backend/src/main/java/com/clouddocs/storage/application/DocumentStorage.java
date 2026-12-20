package com.clouddocs.storage.application;

import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.Optional;

public interface DocumentStorage {
    StoredObject upload(String storageReference, InputStream content, long expectedSize, String contentType) throws IOException;
    InputStream download(String storageReference) throws IOException;
    void delete(String storageReference) throws IOException;
    boolean exists(String storageReference);

    default StoredObject inspect(String storageReference, String contentType) throws IOException {
        throw new UnsupportedOperationException("Inspect is not supported by this storage provider");
    }

    default Optional<PresignedTransfer> presignUpload(String storageReference, String contentType, long expectedSize, Duration ttl) {
        return Optional.empty();
    }

    default Optional<PresignedTransfer> presignDownload(String storageReference, String filename, String contentType, boolean inline, Duration ttl) {
        return Optional.empty();
    }
}
