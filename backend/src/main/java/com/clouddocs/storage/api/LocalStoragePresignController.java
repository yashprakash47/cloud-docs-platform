package com.clouddocs.storage.api;

import com.clouddocs.operations.api.InvalidRequestException;
import com.clouddocs.operations.api.ResourceNotFoundException;
import com.clouddocs.storage.application.DocumentStorage;
import com.clouddocs.storage.application.SignedLocalTransferService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;

@RestController
@RequestMapping("/api/v1/storage")
public class LocalStoragePresignController {
    private final SignedLocalTransferService signedTransfers;
    private final DocumentStorage storage;

    public LocalStoragePresignController(SignedLocalTransferService signedTransfers, DocumentStorage storage) {
        this.signedTransfers = signedTransfers;
        this.storage = storage;
    }

    @PutMapping("/presigned-upload")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void upload(@RequestParam("token") String token, HttpServletRequest request) {
        SignedLocalTransferService.TransferPayload payload = signedTransfers.verifyToken(token, "UPLOAD");
        try {
            storage.upload(payload.storageReference(), request.getInputStream(), payload.expectedSize(), payload.contentType());
        } catch (IOException exception) {
            throw new InvalidRequestException(exception.getMessage());
        }
    }

    @GetMapping("/presigned-download")
    public ResponseEntity<InputStreamResource> download(@RequestParam("token") String token) {
        SignedLocalTransferService.TransferPayload payload = signedTransfers.verifyToken(token, "DOWNLOAD");
        if (!storage.exists(payload.storageReference())) {
            throw new ResourceNotFoundException("Stored document content was not found");
        }
        try {
            String safeName = payload.filename() == null || payload.filename().isBlank() ? "document" : payload.filename();
            ContentDisposition disposition = payload.inline()
                    ? ContentDisposition.inline().filename(safeName).build()
                    : ContentDisposition.attachment().filename(safeName).build();
            MediaType mediaType = payload.contentType() != null && !payload.contentType().isBlank()
                    ? MediaType.parseMediaType(payload.contentType())
                    : MediaType.APPLICATION_OCTET_STREAM;
            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                    .body(new InputStreamResource(storage.download(payload.storageReference())));
        } catch (IOException | IllegalArgumentException exception) {
            throw new ResourceNotFoundException("Stored document content was not found");
        }
    }
}
