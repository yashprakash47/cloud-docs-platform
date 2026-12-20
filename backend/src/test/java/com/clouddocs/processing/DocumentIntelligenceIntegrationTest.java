package com.clouddocs.processing;

import com.clouddocs.processing.application.ProcessingMessage;
import com.clouddocs.processing.application.ProcessingService;
import com.clouddocs.processing.domain.ProcessingJob;
import com.clouddocs.processing.domain.ProcessingJobStatus;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DocumentIntelligenceIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;
    @Autowired ProcessingService processingService;

    private UUID tenantId;
    private UUID userId;

    @BeforeEach
    void seed() {
        cleanDb();
        tenantId = UUID.randomUUID();
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO users(id,email,display_name,status) VALUES (?,?,'Analyst','ACTIVE')", userId, "analyst@example.com");
        jdbc.update("INSERT INTO tenants(id,name) VALUES (?,?)", tenantId, "Analytics Tenant");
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
    void extractsPdfTextViaPdfBoxAndEnablesFullTextSearch() throws Exception {
        String h = "X-User-Email";
        String user = "analyst@example.com";

        String docResp = mvc.perform(post("/api/v1/tenants/{t}/documents", tenantId)
                        .header(h, user)
                        .contentType(APPLICATION_JSON)
                        .content("{\"name\":\"Board Deck\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String docId = objectMapper.readTree(docResp).path("id").asText();

        byte[] pdfBytes = createSamplePdf("Quarterly Revenue Forecast 2027 Exceeded Targets");

        String intentResp = mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/uploads/intents", tenantId, docId)
                        .header(h, user)
                        .contentType(APPLICATION_JSON)
                        .content("{\"originalFilename\":\"deck.pdf\",\"contentType\":\"application/pdf\",\"sizeBytes\":" + pdfBytes.length + "}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode intent = objectMapper.readTree(intentResp);

        mvc.perform(put(intent.path("uploadUrl").asText()).contentType("application/pdf").content(pdfBytes))
                .andExpect(status().isNoContent());

        String versionResp = mvc.perform(post("/api/v1/tenants/{t}/documents/{d}/uploads/intents/{i}/complete", tenantId, docId, intent.path("id").asText())
                        .header(h, user))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String storageRef = objectMapper.readTree(versionResp).path("storageReference").asText();

        ProcessingJob job = processingService.process(new ProcessingMessage(
                "msg-" + UUID.randomUUID(), "UPLOAD_COMPLETED", "", storageRef, null, null, (long) pdfBytes.length, Instant.now().toString(), "local"));
        assertEquals(ProcessingJobStatus.SUCCEEDED, job.status());

        mvc.perform(get("/api/v1/tenants/{t}/documents/{d}/intelligence", tenantId, docId)
                        .header(h, user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pageCount").value(1))
                .andExpect(jsonPath("$.wordCount").value(6))
                .andExpect(jsonPath("$.extractedText", containsString("Quarterly Revenue Forecast 2027")))
                .andExpect(jsonPath("$.summary", containsString("Quarterly Revenue Forecast 2027")));

        // Full-text search matches text inside the PDF even though document name is "Board Deck"
        mvc.perform(get("/api/v1/tenants/{t}/documents?q=Forecast", tenantId)
                        .header(h, user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].name").value("Board Deck"));

        mvc.perform(get("/api/v1/tenants/{t}/documents?q=NonexistentTermXYZ", tenantId)
                        .header(h, user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    private byte[] createSamplePdf(String text) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream stream = new PDPageContentStream(doc, page)) {
                stream.beginText();
                stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                stream.newLineAtOffset(50, 700);
                stream.showText(text);
                stream.endText();
            }
            doc.save(out);
            return out.toByteArray();
        }
    }
}
