package com.clouddocs.processing.application;

import com.clouddocs.document.domain.DocumentVersion;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

@Component
public class DocumentContentExtractor {
    private static final int MAX_EXTRACTED_CHARS = 200_000;
    private static final int SUMMARY_MAX_CHARS = 280;

    public ExtractionResult inspectAndExtract(DocumentVersion version, InputStream input) throws IOException {
        byte[] bytes = input.readAllBytes();
        long size = bytes.length;
        String sha256 = hex(sha256().digest(bytes));
        String contentType = version.contentType() == null ? "application/octet-stream" : version.contentType().toLowerCase(Locale.ROOT);

        boolean magicVerified = verifyMagicBytes(contentType, bytes);
        String extractedText = null;
        String summary;
        Integer pageCount = null;
        Integer wordCount = null;
        StringBuilder metadata = new StringBuilder("{");
        metadata.append("\"contentType\":\"").append(escapeJson(contentType)).append("\"");
        metadata.append(",\"magicBytesVerified\":").append(magicVerified);

        if (contentType.contains("pdf")) {
            if (magicVerified) {
                try (PDDocument pdf = Loader.loadPDF(bytes)) {
                    pageCount = pdf.getNumberOfPages();
                    PDFTextStripper stripper = new PDFTextStripper();
                    String rawText = stripper.getText(pdf);
                    extractedText = normalizeAndTruncate(rawText);
                    wordCount = countWords(extractedText);
                    summary = summarizeText(extractedText, "PDF document (" + pageCount + (pageCount == 1 ? " page" : " pages") + ")");
                    metadata.append(",\"pageCount\":").append(pageCount);
                    metadata.append(",\"wordCount\":").append(wordCount);
                } catch (Exception exception) {
                    summary = "PDF document (text extraction failed: " + safeShort(exception.getMessage()) + ")";
                    metadata.append(",\"extractionWarning\":\"").append(escapeJson(safeShort(exception.getMessage()))).append("\"");
                }
            } else {
                summary = "PDF document (signature mismatch)";
            }
        } else if (contentType.startsWith("text/")) {
            String rawText = new String(bytes, StandardCharsets.UTF_8);
            extractedText = normalizeAndTruncate(rawText);
            wordCount = countWords(extractedText);
            long lineCount = rawText.isEmpty() ? 0 : rawText.lines().count();
            summary = summarizeText(extractedText, "Plain text (" + wordCount + " words)");
            metadata.append(",\"wordCount\":").append(wordCount);
            metadata.append(",\"lineCount\":").append(lineCount);
        } else if (contentType.equals("image/png")) {
            if (magicVerified && bytes.length >= 24) {
                int width = ByteBuffer.wrap(bytes, 16, 4).getInt();
                int height = ByteBuffer.wrap(bytes, 20, 4).getInt();
                summary = "PNG image (" + width + "x" + height + ", " + humanSize(size) + ")";
                metadata.append(",\"width\":").append(width).append(",\"height\":").append(height);
            } else {
                summary = "PNG image (" + humanSize(size) + ")";
            }
        } else {
            summary = contentType + " (" + humanSize(size) + ")";
        }

        metadata.append("}");
        return new ExtractionResult(
                size,
                sha256,
                magicVerified,
                extractedText,
                truncate(summary, 2000),
                pageCount,
                wordCount,
                truncate(metadata.toString(), 4000));
    }

    private boolean verifyMagicBytes(String contentType, byte[] bytes) {
        if (contentType.contains("pdf")) {
            return bytes.length >= 5
                    && bytes[0] == '%'
                    && bytes[1] == 'P'
                    && bytes[2] == 'D'
                    && bytes[3] == 'F'
                    && bytes[4] == '-';
        }
        if (contentType.equals("image/png")) {
            return bytes.length >= 8
                    && (bytes[0] & 0xFF) == 0x89
                    && bytes[1] == 'P'
                    && bytes[2] == 'N'
                    && bytes[3] == 'G'
                    && bytes[4] == 0x0D
                    && bytes[5] == 0x0A
                    && bytes[6] == 0x1A
                    && bytes[7] == 0x0A;
        }
        if (contentType.startsWith("text/")) {
            for (byte b : bytes) {
                if (b == 0) return false;
            }
            return true;
        }
        return true;
    }

    private String normalizeAndTruncate(String text) {
        if (text == null) return "";
        String cleaned = text.replace("\u0000", "").trim();
        return truncate(cleaned, MAX_EXTRACTED_CHARS);
    }

    private int countWords(String text) {
        if (text == null || text.isBlank()) return 0;
        return text.trim().split("\\s+").length;
    }

    private String summarizeText(String text, String fallback) {
        if (text == null || text.isBlank()) return fallback;
        String collapsed = text.replaceAll("\\s+", " ").trim();
        if (collapsed.length() <= SUMMARY_MAX_CHARS) return collapsed;
        return collapsed.substring(0, SUMMARY_MAX_CHARS - 3) + "...";
    }

    private String truncate(String value, int max) {
        if (value == null) return null;
        return value.length() <= max ? value : value.substring(0, max);
    }

    private String safeShort(String message) {
        if (message == null || message.isBlank()) return "parse error";
        return truncate(message.replaceAll("\\s+", " ").trim(), 120);
    }

    private String humanSize(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format(Locale.ROOT, "%.1f KB", bytes / 1024.0);
        return String.format(Locale.ROOT, "%.2f MB", bytes / (1024.0 * 1024.0));
    }

    private String escapeJson(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private String hex(byte[] bytes) {
        StringBuilder result = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) result.append(String.format("%02x", value));
        return result.toString();
    }

    public record ExtractionResult(
            long sizeBytes,
            String sha256,
            boolean magicBytesVerified,
            String extractedText,
            String summary,
            Integer pageCount,
            Integer wordCount,
            String metadataJson) {}
}
