package edu.citu.tarsiq.material.storage;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.material.storage.MaterialFileValidator;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.junit.jupiter.api.Assertions.*;

class MaterialFileValidatorTest {

    private MaterialFileValidator validator;
    private TarsIQProperties properties;

    @BeforeEach
    void setUp() {
        properties = new TarsIQProperties();
        validator = new MaterialFileValidator(properties);
    }

    @Test
    void shouldAcceptPdfWithValidSignature() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "document.pdf",
                "application/pdf",
                "%PDF-1.7".getBytes()
        );

        assertDoesNotThrow(() -> validator.validate(file));
    }

    @Test
    void shouldAcceptValidTextFile() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "notes.txt",
                "text/plain",
                "This is a sample text file.".getBytes()
        );

        assertDoesNotThrow(() -> validator.validate(file));
    }

    @Test
    void shouldRejectEmptyFile() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "empty.txt",
                "text/plain",
                new byte[0]
        );

        assertThrows(
                BadRequestException.class,
                () -> validator.validate(file)
        );
    }

    @Test
    void shouldRejectUnsupportedExtension() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "document.exe",
                "text/plain",
                "sample".getBytes()
        );

        assertThrows(
                BadRequestException.class,
                () -> validator.validate(file)
        );
    }

    @Test
    void shouldRejectOversizedFile() {
        properties.getStorage().setMaxFileSizeBytes(3);

        MockMultipartFile file = new MockMultipartFile(
                "file",
                "large.txt",
                "text/plain",
                "This file is too large".getBytes()
        );

        assertThrows(
                BadRequestException.class,
                () -> validator.validate(file)
        );
    }

    @Test
    void shouldRejectInvalidPdfSignature() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "fake.pdf",
                "application/pdf",
                "NOT A PDF".getBytes()
        );

        assertThrows(
                BadRequestException.class,
                () -> validator.validate(file)
        );
    }

    @Test
    void shouldRejectBinaryTextFile() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "binary.txt",
                "text/plain",
                new byte[]{'H', 'i', 0, 'X'}
        );

        assertThrows(
                BadRequestException.class,
                () -> validator.validate(file)
        );
    }
    @Test
    void shouldRejectFilenameLongerThan255Characters() {
        String longFilename = "a".repeat(252) + ".txt";

        MockMultipartFile file = new MockMultipartFile(
                "file",
                longFilename,
                "text/plain",
                "Valid text content".getBytes()
        );

        assertThrows(
                BadRequestException.class,
                () -> validator.validate(file)
        );
    }

    @Test
    void shouldAcceptValidPngAndJpegImages() {
        MockMultipartFile png = new MockMultipartFile(
                "file",
                "diagram.png",
                "image/png",
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A}
        );
        MockMultipartFile jpg = new MockMultipartFile(
                "file",
                "slide.jpg",
                "image/jpeg",
                new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0}
        );

        assertDoesNotThrow(() -> validator.validate(png));
        assertDoesNotThrow(() -> validator.validate(jpg));
    }

    @Test
    void shouldRejectInvalidPngSignature() {
        MockMultipartFile fakePng = new MockMultipartFile(
                "file",
                "fake.png",
                "image/png",
                "not a png".getBytes()
        );

        assertThrows(BadRequestException.class, () -> validator.validate(fakePng));
    }
}