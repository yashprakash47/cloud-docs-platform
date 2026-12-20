package com.clouddocs.storage.application;

import java.time.Instant;
import java.util.Map;

public record PresignedTransfer(
        String url,
        String method,
        Map<String, String> headers,
        Instant expiresAt,
        String provider) {
}
