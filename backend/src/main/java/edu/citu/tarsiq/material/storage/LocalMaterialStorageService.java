package edu.citu.tarsiq.material.storage;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;

import lombok.RequiredArgsConstructor;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LocalMaterialStorageService implements MaterialStorageService {

    private final TarsIQProperties properties;
    private final MaterialFileValidator fileValidator;

    @Override
    public StoredMaterial store(MultipartFile file) {

        fileValidator.validate(file);

        String originalFilename = file.getOriginalFilename();
        String extension = originalFilename.substring(
                originalFilename.lastIndexOf(".")
        ).toLowerCase();

        String storageKey = UUID.randomUUID() + extension;

        Path storageDirectory = getStorageDirectory();
        Path destination = storageDirectory.resolve(storageKey).normalize();

        try {
            Files.createDirectories(storageDirectory);

            try (var inputStream = file.getInputStream()) {
                Files.copy(inputStream, destination);
            }

            return new StoredMaterial(
                    storageKey,
                    originalFilename,
                    file.getContentType(),
                    Files.size(destination),
                    Instant.now()
            );

        } catch (IOException exception) {
            try {
                Files.deleteIfExists(destination);
            } catch (IOException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw new UncheckedIOException("Failed to store uploaded material", exception);
        }
    }

    @Override
    public Resource load(String storageKey) {

        Path filePath = resolveStoragePath(storageKey);
        Resource resource = new FileSystemResource(filePath);

        if (!resource.exists() || !resource.isReadable()) {
            throw new ResourceNotFoundException(
                    "Material", "storage key", storageKey
            );
        }

        return resource;
    }

    @Override
    public void delete(String storageKey) {

        Path filePath = resolveStoragePath(storageKey);

        try {
            Files.deleteIfExists(filePath);
        } catch (IOException exception) {
            throw new UncheckedIOException("Failed to delete stored material", exception);
        }
    }

    private Path getStorageDirectory() {

        return Paths.get(
                properties.getStorage().getLocal().getDirectory()
        ).toAbsolutePath().normalize();
    }

    private Path resolveStoragePath(String storageKey) {

        if (storageKey == null ||
                !storageKey.matches("[a-f0-9-]{36}\\.(pdf|txt|png|jpg|jpeg)")) {
            throw new BadRequestException("Invalid storage key");
        }

        Path directory = getStorageDirectory();
        Path filePath = directory.resolve(storageKey).normalize();

        if (!filePath.startsWith(directory)) {
            throw new BadRequestException("Invalid storage path");
        }

        return filePath;
    }
}
