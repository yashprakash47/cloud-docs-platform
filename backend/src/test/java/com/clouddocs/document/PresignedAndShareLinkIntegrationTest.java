package com.clouddocs.document;

import com.clouddocs.storage.application.PresignedTransfer;
import com.clouddocs.storage.infrastructure.S3DocumentStorage;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PresignedAndShareLinkIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;

    private UUID tenantId;
    private UUID userId;

    @BeforeEach
    void seed() {
        cleanDb();
        tenantId = UUID.randomUUID();
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO users(id,email,display_name,status) VALUES (?,?,'Member','ACTIVE')", userId, "share-owner@example.com");
        jdbc.update("INSERT INTO tenants(id,name) VALUES (?,?)", tenantId, "Share Tenant");
        jdbc.update("INSERT INTO memberships(id,user_id,tenant_id,role) VALUES (?,?,?,'TENANT_ADMIN')", UUID.randomUUID(), userId, tenantId);
    }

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
    void supportsPresignedUploadAndDownloadPlusExpiringShareLinks() throws Exception {
        String h = "X-User-Email";
        String user = "share-owner@example.com";

        String docResp = mvc.perform(post("/api/v1/tenants/{t}/documents", tenantId)
                        .header(h, user)
                        .contentType(APPLICATION_JSON)
                        .content("{\"name\":\"Contract.txt\",\"description\":\"Master services agreement\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String docId = objectMapper.readTree(docResp).path("id").asText();

        byte[] payload = "Confidential contract text for presigned & share link test.".getBytes(StandardCharsets.UTF_8);

        String intentResp = mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/uploads/intents", tenantId, docId)
                        .header(h, user)
                        .contentType(APPLICATION_JSON)
                        .content("{\"originalFilename\":\"contract.txt\",\"contentType\":\"text/plain\",\"sizeBytes\":" + payload.length + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.uploadUrl").isNotEmpty())
                .andExpect(jsonPath("$.uploadMethod").value("PUT"))
                .andReturn().getResponse().getContentAsString();

        JsonNode intent = objectMapper.readTree(intentResp);
        String intentId = intent.path("id").asText();
        String uploadUrl = intent.path("uploadUrl").asText();

        // Upload directly via the signed presigned URL without auth headers
        mvc.perform(put(uploadUrl).contentType("text/plain").content(payload))
                .andExpect(status().isNoContent());

        String versionResp = mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/uploads/intents/{i}/complete", tenantId, docId, intentId)
                        .header(h, user))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String versionId = objectMapper.readTree(versionResp).path("id").asText();

        // Request presigned download URL and download payload without auth headers
        String dlResp = mvc.perform(get("/api/v1/tenants/{t}/documents/{d}/versions/{v}/download-url", tenantId, docId, versionId)
                        .header(h, user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.url").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String downloadUrl = objectMapper.readTree(dlResp).path("url").asText();

        mvc.perform(get(downloadUrl))
                .andExpect(status().isOk())
                .andExpect(content().bytes(payload));

        // Create expiring share link with maxDownloads=1
        String shareResp = mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/shares", tenantId, docId)
                        .header(h, user)
                        .contentType(APPLICATION_JSON)
                        .content("{\"label\":\"External Counsel\",\"expiresInHours\":24,\"allowDownload\":true,\"maxDownloads\":1}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        JsonNode shareJson = objectMapper.readTree(shareResp);
        String shareId = shareJson.path("link").path("id").asText();
        String shareToken = shareJson.path("token").asText();

        // Public metadata endpoint works without authentication
        mvc.perform(get("/api/v1/shares/{token}", shareToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documentName").value("Contract.txt"))
                .andExpect(jsonPath("$.remainingDownloads").value(1));

        // First download succeeds, second download blocked by maxDownloads=1
        mvc.perform(get("/api/v1/shares/{token}/content", shareToken))
                .andExpect(status().isOk())
                .andExpect(content().bytes(payload));

        mvc.perform(get("/api/v1/shares/{token}/content", shareToken))
                .andExpect(status().isForbidden());

        // Create a second link and revoke it
        String shareResp2 = mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/shares", tenantId, docId)
                        .header(h, user)
                        .contentType(APPLICATION_JSON)
                        .content("{\"label\":\"Revokable\",\"expiresInHours\":12,\"allowDownload\":true}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode share2 = objectMapper.readTree(shareResp2);
        String share2Id = share2.path("link").path("id").asText();
        String share2Token = share2.path("token").asText();

        mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/shares/{s}/revoke", tenantId, docId, share2Id)
                        .header(h, user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revokedAt").isNotEmpty());

        mvc.perform(get("/api/v1/shares/{token}", share2Token))
                .andExpect(status().isForbidden());

        assertNotNull(shareId);
    }

    @Test
    void s3DocumentStorageGeneratesPresignedUploadAndDownloadUrls() throws Exception {
        S3Client s3 = mock(S3Client.class);
        S3Presigner presigner = mock(S3Presigner.class);
        PresignedPutObjectRequest putPresigned = mock(PresignedPutObjectRequest.class);
        PresignedGetObjectRequest getPresigned = mock(PresignedGetObjectRequest.class);

        when(putPresigned.url()).thenReturn(URI.create("https://bucket.s3.amazonaws.com/put-signed").toURL());
        when(getPresigned.url()).thenReturn(URI.create("https://bucket.s3.amazonaws.com/get-signed").toURL());
        when(presigner.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(putPresigned);
        when(presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(getPresigned);

        S3DocumentStorage storage = new S3DocumentStorage(s3, presigner, "my-bucket");
        PresignedTransfer up = storage.presignUpload("tenants/t/key", "application/pdf", 123, Duration.ofMinutes(10)).orElseThrow();
        assertEquals("https://bucket.s3.amazonaws.com/put-signed", up.url());
        assertEquals("PUT", up.method());
        assertEquals("s3", up.provider());

        PresignedTransfer down = storage.presignDownload("tenants/t/key", "report.pdf", "application/pdf", true, Duration.ofMinutes(5)).orElseThrow();
        assertEquals("https://bucket.s3.amazonaws.com/get-signed", down.url());
        assertEquals("GET", down.method());
    }
}
