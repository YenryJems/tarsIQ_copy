package edu.citu.tarsiq.material.dto;

import java.time.Instant;
import java.util.List;

public record StudyGuideResponse(
        Long id,
        String title,
        String overview,
        List<ConceptItem> keyConcepts,
        List<String> studyChecklist,
        List<PracticePrompt> practicePrompts,
        List<String> sourceMaterials,
        List<Long> sourceMaterialIds,
        String style,
        Instant generatedAt,
        Instant updatedAt
) {
    public StudyGuideResponse(
            String title,
            String overview,
            List<ConceptItem> keyConcepts,
            List<String> studyChecklist,
            List<PracticePrompt> practicePrompts,
            List<String> sourceMaterials,
            String style,
            Instant generatedAt
    ) {
        this(null, title, overview, keyConcepts, studyChecklist, practicePrompts,
                sourceMaterials, List.of(), style, generatedAt, generatedAt);
    }

    public record ConceptItem(
            String term,
            String explanation
    ) {}

    public record PracticePrompt(
            String question,
            String hint,
            String answer
    ) {}
}
