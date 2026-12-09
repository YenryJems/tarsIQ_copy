package edu.citu.tarsiq.material.storage;

import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

public interface MaterialStorageService {

    StoredMaterial store(MultipartFile file);

    Resource load(String storageKey);

    void delete(String storageKey);
}
