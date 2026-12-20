package com.clouddocs.identity.infrastructure;

import com.clouddocs.identity.application.GoogleJwksProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyFactory;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class HttpGoogleJwksProvider implements GoogleJwksProvider {
    private static final Logger log = LoggerFactory.getLogger(HttpGoogleJwksProvider.class);
    private static final URI GOOGLE_CERTS_URI = URI.create("https://www.googleapis.com/oauth2/v3/certs");

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final Map<String, RSAPublicKey> cache = new ConcurrentHashMap<>();
    private volatile Instant lastFetched = Instant.EPOCH;

    public HttpGoogleJwksProvider(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    }

    @Override
    public Optional<RSAPublicKey> findKey(String keyId) {
        if (keyId == null || keyId.isBlank()) {
            return Optional.empty();
        }
        RSAPublicKey cached = cache.get(keyId);
        if (cached != null && lastFetched.plus(Duration.ofHours(6)).isAfter(Instant.now())) {
            return Optional.of(cached);
        }
        refreshKeys();
        return Optional.ofNullable(cache.get(keyId));
    }

    private synchronized void refreshKeys() {
        try {
            HttpRequest request = HttpRequest.newBuilder(GOOGLE_CERTS_URI)
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("Failed to fetch Google JWKS: HTTP {}", response.statusCode());
                return;
            }
            JsonNode root = objectMapper.readTree(response.body());
            JsonNode keys = root.path("keys");
            if (!keys.isArray()) return;
            Base64.Decoder decoder = Base64.getUrlDecoder();
            KeyFactory keyFactory = KeyFactory.getInstance("RSA");
            Map<String, RSAPublicKey> updated = new ConcurrentHashMap<>();
            for (JsonNode keyNode : keys) {
                if (!"RSA".equals(keyNode.path("kty").asText())) continue;
                String kid = keyNode.path("kid").asText();
                String nStr = keyNode.path("n").asText();
                String eStr = keyNode.path("e").asText();
                if (kid.isBlank() || nStr.isBlank() || eStr.isBlank()) continue;
                BigInteger modulus = new BigInteger(1, decoder.decode(nStr));
                BigInteger exponent = new BigInteger(1, decoder.decode(eStr));
                RSAPublicKey publicKey = (RSAPublicKey) keyFactory.generatePublic(new RSAPublicKeySpec(modulus, exponent));
                updated.put(kid, publicKey);
            }
            if (!updated.isEmpty()) {
                cache.clear();
                cache.putAll(updated);
                lastFetched = Instant.now();
            }
        } catch (Exception exception) {
            log.warn("Error refreshing Google JWKS keys: {}", exception.getMessage());
        }
    }
}
