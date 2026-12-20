package com.clouddocs.identity.application;

import com.clouddocs.identity.domain.User;
import com.clouddocs.operations.api.AuthenticationRequiredException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class JwtTokenService {
    private static final Logger log = LoggerFactory.getLogger(JwtTokenService.class);
    private static final String ISSUER = "clouddocs";
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();

    private final ObjectMapper objectMapper;
    private final byte[] signingKey;
    private final long expirationSeconds;
    private final Clock clock;

    @Autowired
    public JwtTokenService(
            ObjectMapper objectMapper,
            @Value("${clouddocs.auth.jwt.secret:}") String configuredSecret,
            @Value("${clouddocs.auth.jwt.expiration-seconds:86400}") long expirationSeconds) {
        this(objectMapper, configuredSecret, expirationSeconds, Clock.systemUTC());
    }

    public JwtTokenService(ObjectMapper objectMapper, String configuredSecret, long expirationSeconds, Clock clock) {
        this.objectMapper = objectMapper;
        this.expirationSeconds = expirationSeconds;
        this.clock = clock;
        if (configuredSecret == null || configuredSecret.isBlank()) {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            this.signingKey = random;
            log.warn("CLOUDDOCS_JWT_SECRET is not set; generated an ephemeral JWT signing key for this process");
        } else {
            byte[] raw = configuredSecret.getBytes(StandardCharsets.UTF_8);
            if (raw.length < 32) {
                log.warn("CLOUDDOCS_JWT_SECRET is shorter than 32 bytes; deriving a 256-bit HMAC key via SHA-256");
                this.signingKey = sha256(raw);
            } else {
                this.signingKey = raw;
            }
        }
    }

    public IssuedToken issueToken(User user) {
        Instant now = clock.instant();
        Instant expiresAt = now.plusSeconds(expirationSeconds);
        try {
            String headerJson = objectMapper.writeValueAsString(Map.of("alg", "HS256", "typ", "JWT"));
            Map<String, Object> claims = new LinkedHashMap<>();
            claims.put("sub", user.id().toString());
            claims.put("email", user.email());
            claims.put("name", user.displayName());
            claims.put("iss", ISSUER);
            claims.put("iat", now.getEpochSecond());
            claims.put("exp", expiresAt.getEpochSecond());
            String payloadJson = objectMapper.writeValueAsString(claims);

            String headerSegment = URL_ENCODER.encodeToString(headerJson.getBytes(StandardCharsets.UTF_8));
            String payloadSegment = URL_ENCODER.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
            String signingInput = headerSegment + "." + payloadSegment;
            String signature = URL_ENCODER.encodeToString(hmacSha256(signingInput));
            return new IssuedToken(signingInput + "." + signature, expirationSeconds, expiresAt);
        } catch (Exception exception) {
            throw new IllegalStateException("Failed to sign JWT token", exception);
        }
    }

    public JwtClaims verifyToken(String token) {
        if (token == null || token.isBlank()) {
            throw new AuthenticationRequiredException("Bearer token is required");
        }
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            throw new AuthenticationRequiredException("Malformed JWT token");
        }
        String signingInput = parts[0] + "." + parts[1];
        byte[] expectedSignature = hmacSha256(signingInput);
        byte[] providedSignature;
        try {
            providedSignature = URL_DECODER.decode(parts[2]);
        } catch (IllegalArgumentException exception) {
            throw new AuthenticationRequiredException("Invalid JWT signature encoding");
        }
        if (!MessageDigest.isEqual(expectedSignature, providedSignature)) {
            throw new AuthenticationRequiredException("Invalid JWT signature");
        }

        try {
            JsonNode header = objectMapper.readTree(URL_DECODER.decode(parts[0]));
            if (!"HS256".equals(header.path("alg").asText())) {
                throw new AuthenticationRequiredException("Unsupported JWT algorithm");
            }
            JsonNode payload = objectMapper.readTree(URL_DECODER.decode(parts[1]));
            if (!ISSUER.equals(payload.path("iss").asText())) {
                throw new AuthenticationRequiredException("Invalid JWT issuer");
            }
            long exp = payload.path("exp").asLong(0);
            if (exp <= clock.instant().getEpochSecond()) {
                throw new AuthenticationRequiredException("JWT token has expired");
            }
            UUID userId = UUID.fromString(payload.path("sub").asText());
            String email = payload.path("email").asText();
            String name = payload.path("name").asText();
            return new JwtClaims(userId, email, name, Instant.ofEpochSecond(exp));
        } catch (AuthenticationRequiredException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new AuthenticationRequiredException("Invalid JWT payload");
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

    public record IssuedToken(String token, long expiresInSeconds, Instant expiresAt) {}

    public record JwtClaims(UUID userId, String email, String displayName, Instant expiresAt) {}
}
