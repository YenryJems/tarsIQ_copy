package edu.citu.tarsiq.material.storage;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.common.exception.BadRequestException;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class MaterialFileValidator {

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "application/pdf",
            "text/plain",
            "image/png",
            "image/jpeg"
    );

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            ".pdf",
            ".txt",
            ".png",
            ".jpg",
            ".jpeg"
    );

    private static final byte[] PDF_SIGNATURE = {
            '%', 'P', 'D', 'F', '-'
    };

    private static final byte[] PNG_SIGNATURE = {
            (byte) 0x89, 0x50, 0x4E, 0x47
    };

    private static final byte[] JPEG_SIGNATURE = {
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF
    };

    private final TarsIQProperties properties;

    public void validate(MultipartFile file) {

        if (file == null || file.isEmpty()) {
            throw new BadRequestException("File must not be empty");
        }

        if (file.getSize() > properties.getStorage().getMaxFileSizeBytes()) {
            throw new BadRequestException("File exceeds the maximum allowed size");
        }

        String filename = file.getOriginalFilename();

        if (filename == null || filename.isBlank()) {
            throw new BadRequestException("Filename is required");
        }

        if (filename.length() > 255) {
            throw new BadRequestException("Filename must not exceed 255 characters");
        }

        String normalizedFilename = filename.toLowerCase(Locale.ROOT);

        int extensionIndex = normalizedFilename.lastIndexOf(".");
        String extension = extensionIndex >= 0
                ? normalizedFilename.substring(extensionIndex)
                : "";

        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new BadRequestException("Only PDF, TXT, PNG, and JPEG files are allowed");
        }

        String contentType = file.getContentType();

        if (contentType == null || !ALLOWED_CONTENT_TYPES.contains(contentType)) {
            throw new BadRequestException("Unsupported file content type");
        }

        try {
            byte[] content = file.getBytes();

            if (extension.equals(".pdf")) {
                validateSignature(content, PDF_SIGNATURE, "Invalid PDF file");
            } else if (extension.equals(".png")) {
                validateSignature(content, PNG_SIGNATURE, "Invalid PNG image");
            } else if (extension.equals(".jpg") || extension.equals(".jpeg")) {
                validateSignature(content, JPEG_SIGNATURE, "Invalid JPEG image");
            } else {
                validateText(content);
            }

        } catch (IOException exception) {
            throw new BadRequestException("Unable to read uploaded file");
        }
    }

    private void validateSignature(byte[] content, byte[] signature, String errorMessage) {
        if (content.length < signature.length) {
            throw new BadRequestException(errorMessage);
        }

        for (int i = 0; i < signature.length; i++) {
            if (content[i] != signature[i]) {
                throw new BadRequestException(errorMessage);
            }
        }
    }

    private void validateText(byte[] content) {

        for (byte value : content) {
            if (value == 0) {
                throw new BadRequestException("Invalid text file");
            }
        }
    }
}