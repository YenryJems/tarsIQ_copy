package edu.citu.tarsiq.quiz.entity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.room.entity.Room;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "quizzes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Quiz {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "material_id")
    private Material material;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DifficultyLevel difficulty = DifficultyLevel.MEDIUM;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "grounding_mode", length = 25)
    private GroundingMode groundingMode = GroundingMode.GROUNDED;

    @Builder.Default
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "quiz_reference_materials",
            joinColumns = @JoinColumn(name = "quiz_id"),
            inverseJoinColumns = @JoinColumn(name = "material_id")
    )
    private List<Material> referenceMaterials = new ArrayList<>();

    @Builder.Default
    @Column(name = "time_limit_minutes", nullable = false)
    private Integer timeLimitMinutes = 20;

    @Builder.Default
    @Column(nullable = false)
    private boolean published = false;

    @Builder.Default
    @Column(name = "allow_retake")
    private Boolean allowRetake = false;

    @Column(name = "deadline_at")
    private Instant deadlineAt;

    @Column(name = "grounding_checked_at")
    private Instant groundingCheckedAt;

    public boolean isAllowRetake() {
        return Boolean.TRUE.equals(allowRetake);
    }

    public List<Material> resolvedReferenceMaterials() {
        Map<Long, Material> ordered = new LinkedHashMap<>();
        if (referenceMaterials != null) {
            for (Material m : referenceMaterials) {
                if (m != null && m.getId() != null) {
                    ordered.putIfAbsent(m.getId(), m);
                }
            }
        }
        if (material != null && material.getId() != null) {
            ordered.putIfAbsent(material.getId(), material);
        }
        return new ArrayList<>(ordered.values());
    }

    public GroundingMode resolvedGroundingMode() {
        if (groundingMode != null) {
            return groundingMode;
        }
        return resolvedReferenceMaterials().isEmpty() ? GroundingMode.UNGROUNDED : GroundingMode.GROUNDED;
    }

    @Builder.Default
    @OneToMany(mappedBy = "quiz", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("questionOrder ASC")
    private List<Question> questions = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public void addQuestion(Question question) {
        question.setQuiz(this);
        this.questions.add(question);
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = now;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}
