package com.clouddocs.identity.application;

import com.clouddocs.operations.api.AuthenticationRequiredException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.util.Base64;
import java.util.Set;

@Service
public class GoogleOidcVerifier {
    private static final Set<String> VALID_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();

    private final GoogleJwksProvider jwksProvider;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    @Autowired
    public GoogleOidcVerifier(GoogleJwksProvider jwksProvider, ObjectMapper objectMapper) {
        this(jwksProvider, objectMapper, Clock.systemUTC());
    }

    public GoogleOidcVerifier(GoogleJwksProvider jwksProvider, ObjectMapper objectMapper, Clock clock) {
        this.jwksProvider = jwksProvider;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public GoogleIdentity verifyIdToken(String idToken, String expectedClientId) {
        if (idToken == null || idToken.isBlank()) {
            throw new AuthenticationRequiredException("Google ID token is required");
        }
        String[] parts = idToken.split("\\.");
        if (parts.length != 3) {
            throw new AuthenticationRequiredException("Malformed Google ID token");
        }

        try {
            JsonNode header = objectMapper.readTree(URL_DECODER.decode(parts[0]));
            if (!"RS256".equals(header.path("alg").asText())) {
                throw new AuthenticationRequiredException("Unsupported Google ID token algorithm");
            }
            String kid = header.path("kid").asText();
            RSAPublicKey publicKey = jwksProvider.findKey(kid)
                    .orElseThrow(() -> new AuthenticationRequiredException("Unknown Google signing key"));

            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initVerify(publicKey);
            signature.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.UTF_8));
            byte[] signatureBytes = URL_DECODER.decode(parts[2]);
            if (!signature.verify(signatureBytes)) {
                throw new AuthenticationRequiredException("Invalid Google ID token signature");
            }

            JsonNode payload = objectMapper.readTree(URL_DECODER.decode(parts[1]));
            String issuer = payload.path("iss").asText();
            if (!VALID_ISSUERS.contains(issuer)) {
                throw new AuthenticationRequiredException("Invalid Google ID token issuer");
            }
            String audience = payload.path("aud").asText();
            if (expectedClientId == null || expectedClientId.isBlank() || !expectedClientId.equals(audience)) {
                throw new AuthenticationRequiredException("Google ID token audience mismatch");
            }
            long exp = payload.path("exp").asLong(0);
            if (exp <= clock.instant().getEpochSecond()) {
                throw new AuthenticationRequiredException("Google ID token has expired");
            }
            if (!payload.path("email_verified").asBoolean(false)) {
                throw new AuthenticationRequiredException("Google account email is not verified");
            }
            String subject = payload.path("sub").asText();
            String email = payload.path("email").asText();
            String name = payload.path("name").asText();
            if (subject.isBlank() || email.isBlank()) {
                throw new AuthenticationRequiredException("Google ID token is missing required identity claims");
            }
            return new GoogleIdentity(subject, email, name.isBlank() ? email.substring(0, email.indexOf('@')) : name);
        } catch (AuthenticationRequiredException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new AuthenticationRequiredException("Failed to verify Google ID token");
        }
    }

    public record GoogleIdentity(String subject, String email, String displayName) {}
}
