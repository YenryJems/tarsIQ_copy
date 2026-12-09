package edu.citu.tarsiq.material;

import edu.citu.tarsiq.material.storage.MaterialStorageService;
import edu.citu.tarsiq.material.entity.Material;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.document.Document;
import org.springframework.ai.reader.tika.TikaDocumentReader;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DocumentExtractionService {

    private final MaterialStorageService storageService;

    public String extractText(Material material) {

        Resource resource = storageService.load(material.getStorageKey());

        TikaDocumentReader reader = new TikaDocumentReader(resource);

        List<Document> documents = reader.get();

        String extractedText = documents.stream()
            .map(Document::getText)
            .filter(text -> text != null && !text.isBlank())
            .reduce("", (first, second) -> first + "\n" + second)
            .trim();

        if (extractedText.isBlank()) {
            throw new IllegalStateException(
                "No readable text could be extracted from the uploaded material."
            );
        }

        return extractedText;
    }
}