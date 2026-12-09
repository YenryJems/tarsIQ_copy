package edu.citu.tarsiq.material;

import edu.citu.tarsiq.material.dto.MaterialResponse;
import edu.citu.tarsiq.material.dto.MaterialUploadResponse;
import edu.citu.tarsiq.material.entity.Material;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class MaterialMapper {

    public MaterialUploadResponse toUploadResponse(Material material, int extractedLength) {
        return new MaterialUploadResponse(
                material.getId(),
                material.getRoom().getId(),
                material.getOriginalFilename(),
                material.getContentType(),
                material.getFileSize(),
                material.getStatus(),
                extractedLength,
                material.getCreatedAt()
        );
    }

    public MaterialResponse toResponse(Material material) {
        int extractedLength = material.getExtractedText() == null
                ? 0
                : material.getExtractedText().length();
        return new MaterialResponse(
                material.getId(),
                material.getRoom().getId(),
                material.getRoom().getTitle(),
                material.getOriginalFilename(),
                material.getContentType(),
                material.getFileSize(),
                material.getStatus(),
                extractedLength,
                material.getCreatedAt()
        );
    }

    public Map<String, Object> toTextPayload(Material material) {
        return Map.of(
                "id", material.getId(),
                "roomId", material.getRoom().getId(),
                "originalFilename", material.getOriginalFilename(),
                "extractedText", material.getExtractedText() != null ? material.getExtractedText() : ""
        );
    }
}
