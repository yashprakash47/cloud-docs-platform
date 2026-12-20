package com.clouddocs.processing.domain;

public record ProcessingResult(
        long sizeBytes,
        String sha256,
        boolean checksumVerified,
        boolean magicBytesVerified,
        Integer pageCount,
        Integer wordCount,
        String summary) {

    public ProcessingResult(long sizeBytes, String sha256, boolean checksumVerified) {
        this(sizeBytes, sha256, checksumVerified, true, null, null, null);
    }
}
