package com.clouddocs.identity;

import com.clouddocs.identity.application.GoogleJwksProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "clouddocs.auth.allow-legacy-header=false",
        "clouddocs.auth.google.client-id=test-google-client-id.apps.googleusercontent.com"
})
class AuthControllerIntegrationTest {

    @TestConfiguration
    static class GoogleKeysTestConfig {
        private final KeyPair keyPair;

        GoogleKeysTestConfig() throws Exception {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            this.keyPair = generator.generateKeyPair();
        }

        @Bean
        KeyPair testGoogleKeyPair() {
            return keyPair;
        }

        @Bean
        @Primary
        GoogleJwksProvider testGoogleJwksProvider() {
            RSAPublicKey publicKey = (RSAPublicKey) keyPair.getPublic();
            return kid -> "test-kid-1".equals(kid) ? Optional.of(publicKey) : Optional.empty();
        }
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;
    @Autowired KeyPair testGoogleKeyPair;

    @BeforeEach
    @AfterEach
    void cleanDb() {
        jdbc.update("DELETE FROM document_share_links");
        jdbc.update("DELETE FROM processing_attempts");
        jdbc.update("DELETE FROM processing_jobs");
        jdbc.update("DELETE FROM document_tags");
        jdbc.update("UPDATE documents SET current_version_id=NULL");
        jdbc.update("DELETE FROM document_versions");
        jdbc.update("DELETE FROM documents");
        jdbc.update("DELETE FROM folders");
        jdbc.update("DELETE FROM tags");
        jdbc.update("DELETE FROM audit_events");
        jdbc.update("DELETE FROM memberships");
        jdbc.update("DELETE FROM tenants");
        jdbc.update("DELETE FROM users");
    }

    @Test
    void registersLogsInAndEnforcesBearerJwtOverLegacyHeader() throws Exception {
        String registerResponse = mvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content("{\"email\":\"alice@company.com\",\"password\":\"StrongPass123\",\"displayName\":\"Alice\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.email").value("alice@company.com"))
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist())
                .andReturn().getResponse().getContentAsString();

        String token = objectMapper.readTree(registerResponse).path("accessToken").asText();

        // Rejects legacy X-User-Email header when allow-legacy-header=false
        mvc.perform(get("/api/v1/me").header("X-User-Email", "alice@company.com"))
                .andExpect(status().isUnauthorized());

        // Rejects tampered JWT
        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token + "tampered"))
                .andExpect(status().isUnauthorized());

        // Accepts valid Bearer JWT and verifies auto-provisioned workspace
        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("alice@company.com"));

        mvc.perform(get("/api/v1/tenants").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Alice's Workspace"));

        // Rejects wrong password and accepts valid login
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"email\":\"alice@company.com\",\"password\":\"WrongPass\"}"))
                .andExpect(status().isUnauthorized());

        String loginResponse = mvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"email\":\"alice@company.com\",\"password\":\"StrongPass123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        JsonNode loginJson = objectMapper.readTree(loginResponse);
        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + loginJson.path("accessToken").asText()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Alice"));
    }

    @Test
    void verifiesGoogleOidcIdTokenAndIssuesCloudDocsJwt() throws Exception {
        String idToken = signGoogleIdToken(
                testGoogleKeyPair.getPrivate(),
                "test-kid-1",
                "test-google-client-id.apps.googleusercontent.com",
                "google-user@gmail.com",
                "Google User",
                true,
                Instant.now().plusSeconds(300).getEpochSecond());

        String authJson = mvc.perform(post("/api/v1/auth/google")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", idToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value("google-user@gmail.com"))
                .andReturn().getResponse().getContentAsString();

        String jwt = objectMapper.readTree(authJson).path("accessToken").asText();
        mvc.perform(get("/api/v1/tenants").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Google User's Workspace"));

        String wrongAudToken = signGoogleIdToken(
                testGoogleKeyPair.getPrivate(),
                "test-kid-1",
                "other-client-id",
                "google-user@gmail.com",
                "Google User",
                true,
                Instant.now().plusSeconds(300).getEpochSecond());

        mvc.perform(post("/api/v1/auth/google")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("idToken", wrongAudToken))))
                .andExpect(status().isUnauthorized());
    }

    private String signGoogleIdToken(PrivateKey privateKey, String kid, String audience,
                                     String email, String name, boolean emailVerified, long exp) throws Exception {
        Base64.Encoder enc = Base64.getUrlEncoder().withoutPadding();
        String header = enc.encodeToString(objectMapper.writeValueAsBytes(Map.of("alg", "RS256", "kid", kid, "typ", "JWT")));
        String payload = enc.encodeToString(objectMapper.writeValueAsBytes(Map.of(
                "iss", "https://accounts.google.com",
                "aud", audience,
                "sub", "google-sub-123",
                "email", email,
                "email_verified", emailVerified,
                "name", name,
                "exp", exp)));
        String signingInput = header + "." + payload;
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(privateKey);
        signature.update(signingInput.getBytes(StandardCharsets.UTF_8));
        return signingInput + "." + enc.encodeToString(signature.sign());
    }
}
