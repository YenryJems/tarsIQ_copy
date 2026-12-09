package edu.citu.tarsiq.material.storage;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.material.storage.LocalMaterialStorageService;
import edu.citu.tarsiq.material.storage.MaterialFileValidator;
import edu.citu.tarsiq.material.storage.StoredMaterial;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class LocalMaterialStorageServiceTest {

    @TempDir
    Path tempDir;

    private LocalMaterialStorageService storageService;

    @BeforeEach
    void setUp() {
        TarsIQProperties properties = new TarsIQProperties();

        properties.getStorage()
                .getLocal()
                .setDirectory(tempDir.toString());

        MaterialFileValidator validator =
                new MaterialFileValidator(properties);

        storageService = new LocalMaterialStorageService(
                properties,
                validator
        );
    }

    @Test
    void shouldStoreAndLoadFile() throws Exception {

        byte[] content = "Sample material content".getBytes();

        MockMultipartFile file = new MockMultipartFile(
                "file",
                "notes.txt",
                "text/plain",
                content
        );

        StoredMaterial stored = storageService.store(file);

        assertNotNull(stored.storageKey());
        assertEquals("notes.txt", stored.originalFilename());
        assertEquals(content.length, stored.size());

        Resource loaded = storageService.load(stored.storageKey());

        assertTrue(loaded.exists());
        assertArrayEquals(content, loaded.getInputStream().readAllBytes());
    }

    @Test
    void shouldDeleteStoredFile() throws Exception {

        MockMultipartFile file = new MockMultipartFile(
                "file",
                "notes.txt",
                "text/plain",
                "Sample content".getBytes()
        );

        StoredMaterial stored = storageService.store(file);

        Path storedPath = tempDir.resolve(stored.storageKey());

        assertTrue(Files.exists(storedPath));

        storageService.delete(stored.storageKey());

        assertFalse(Files.exists(storedPath));
    }

    @Test
    void shouldRejectInvalidStorageKey() {

        assertThrows(
                BadRequestException.class,
                () -> storageService.load("../outside.txt")
        );
    }

    @Test
    void shouldRejectMissingStoredFile() {

        String missingKey = "12345678-1234-1234-1234-123456789abc.txt";

        assertThrows(
                ResourceNotFoundException.class,
                () -> storageService.load(missingKey)
        );
    }

    @Test
    void shouldStoreLoadAndDeleteImageMaterials() throws Exception {
        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00};
        byte[] jpegBytes = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00};

        MockMultipartFile pngFile = new MockMultipartFile("file", "diagram.png", "image/png", pngBytes);
        MockMultipartFile jpgFile = new MockMultipartFile("file", "slide.jpg", "image/jpeg", jpegBytes);
        MockMultipartFile jpegFile = new MockMultipartFile("file", "chart.jpeg", "image/jpeg", jpegBytes);

        for (MockMultipartFile image : new MockMultipartFile[]{pngFile, jpgFile, jpegFile}) {
            StoredMaterial stored = storageService.store(image);
            Resource loaded = storageService.load(stored.storageKey());
            assertTrue(loaded.exists());
            assertArrayEquals(image.getBytes(), loaded.getInputStream().readAllBytes());

            storageService.delete(stored.storageKey());
            assertFalse(Files.exists(tempDir.resolve(stored.storageKey())));
        }
    }
}