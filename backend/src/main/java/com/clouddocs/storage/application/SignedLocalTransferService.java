package com.clouddocs.storage.application;

import com.clouddocs.operations.api.AuthenticationRequiredException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

@Service
public class SignedLocalTransferService {
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();

    private final ObjectMapper objectMapper;
    private final byte[] signingKey;
    private final Clock clock;

    public SignedLocalTransferService(
            ObjectMapper objectMapper,
            @Value("${clouddocs.auth.jwt.secret:}") String configuredSecret) {
        this.objectMapper = objectMapper;
        this.clock = Clock.systemUTC();
        if (configuredSecret == null || configuredSecret.isBlank()) {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            this.signingKey = random;
        } else {
            this.signingKey = sha256(configuredSecret.getBytes(StandardCharsets.UTF_8));
        }
    }

    public String createUploadToken(String storageReference, String contentType, long expectedSize, Duration ttl) {
        TransferPayload payload = new TransferPayload(
                "UPLOAD", storageReference, contentType, expectedSize, null, false,
                clock.instant().plus(ttl).getEpochSecond());
        return sign(payload);
    }

    public String createDownloadToken(String storageReference, String filename, String contentType, boolean inline, Duration ttl) {
        TransferPayload payload = new TransferPayload(
                "DOWNLOAD", storageReference, contentType, -1, filename, inline,
                clock.instant().plus(ttl).getEpochSecond());
        return sign(payload);
    }

    public TransferPayload verifyToken(String token, String expectedAction) {
        if (token == null || token.isBlank()) {
            throw new AuthenticationRequiredException("Signed transfer token is required");
        }
        String[] parts = token.split("\\.");
        if (parts.length != 2) {
            throw new AuthenticationRequiredException("Invalid transfer token format");
        }
        byte[] expectedSig = hmacSha256(parts[0]);
        byte[] actualSig;
        try {
            actualSig = URL_DECODER.decode(parts[1]);
        } catch (IllegalArgumentException exception) {
            throw new AuthenticationRequiredException("Invalid transfer token signature");
        }
        if (!MessageDigest.isEqual(expectedSig, actualSig)) {
            throw new AuthenticationRequiredException("Invalid transfer token signature");
        }
        try {
            TransferPayload payload = objectMapper.readValue(URL_DECODER.decode(parts[0]), TransferPayload.class);
            if (!expectedAction.equals(payload.action())) {
                throw new AuthenticationRequiredException("Transfer token action mismatch");
            }
            if (payload.expiresAtEpochSeconds() <= clock.instant().getEpochSecond()) {
                throw new AuthenticationRequiredException("Transfer token has expired");
            }
            return payload;
        } catch (AuthenticationRequiredException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new AuthenticationRequiredException("Invalid transfer token payload");
        }
    }

    private String sign(TransferPayload payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            String encoded = URL_ENCODER.encodeToString(json.getBytes(StandardCharsets.UTF_8));
            String sig = URL_ENCODER.encodeToString(hmacSha256(encoded));
            return encoded + "." + sig;
        } catch (Exception exception) {
            throw new IllegalStateException("Failed to sign transfer token", exception);
        }
    }

    private byte[] hmacSha256(String input) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingKey, "HmacSHA256"));
            return mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("HmacSHA256 unavailable", exception);
        }
    }

    private static byte[] sha256(byte[] bytes) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(bytes);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    public record TransferPayload(
            String action,
            String storageReference,
            String contentType,
            long expectedSize,
            String filename,
            boolean inline,
            long expiresAtEpochSeconds) {}
}
