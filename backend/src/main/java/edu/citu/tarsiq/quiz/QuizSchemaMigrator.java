package edu.citu.tarsiq.quiz;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Ensures existing PostgreSQL databases created under earlier schema constraints
 * remain compatible with standalone manual exams, multi-type questions,
 * grounding modes, and renamed Concept Reflection columns on micro_defenses.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class QuizSchemaMigrator {

    private static final List<String> NULLABLE_QUESTION_COLUMNS = List.of(
            "option_a",
            "option_b",
            "option_c",
            "option_d",
            "correct_option"
    );

    private final JdbcTemplate jdbcTemplate;

    @EventListener(ApplicationReadyEvent.class)
    public void ensureSchemaCompatibility() {
        dropNotNullIfNeeded("quizzes", "material_id");
        for (String column : NULLABLE_QUESTION_COLUMNS) {
            dropNotNullIfNeeded("questions", column);
        }
        backfillGroundingModeIfNeeded();
        migrateMicroDefenseReflectionColumn("essay_prompt", "reflection_prompt");
        migrateMicroDefenseReflectionColumn("test_taker_essay", "reflection_text");
    }

    private void dropNotNullIfNeeded(String tableName, String columnName) {
        try {
            List<String> nullableFlags = jdbcTemplate.queryForList(
                    """
                    SELECT is_nullable
                    FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = ?
                      AND column_name = ?
                    """,
                    String.class,
                    tableName,
                    columnName
            );
            if (nullableFlags.stream().anyMatch("NO"::equalsIgnoreCase)) {
                jdbcTemplate.execute(
                        "ALTER TABLE " + tableName + " ALTER COLUMN " + columnName + " DROP NOT NULL"
                );
                log.info("Updated {}.{} column to allow NULL.", tableName, columnName);
            }
        } catch (Exception ex) {
            log.warn("Failed {}.{} nullability check/migration: {}", tableName, columnName, ex.getMessage(), ex);
        }
    }

    private void backfillGroundingModeIfNeeded() {
        try {
            if (!columnExists("quizzes", "grounding_mode")) {
                return;
            }
            jdbcTemplate.update(
                    "UPDATE quizzes SET grounding_mode = 'GROUNDED' WHERE grounding_mode IS NULL AND material_id IS NOT NULL"
            );
            jdbcTemplate.update(
                    "UPDATE quizzes SET grounding_mode = 'UNGROUNDED' WHERE grounding_mode IS NULL AND material_id IS NULL"
            );
        } catch (Exception ex) {
            log.warn("Failed quizzes.grounding_mode backfill: {}", ex.getMessage(), ex);
        }
    }

    private void migrateMicroDefenseReflectionColumn(String legacyColumn, String targetColumn) {
        try {
            boolean hasLegacy = columnExists("micro_defenses", legacyColumn);
            boolean hasTarget = columnExists("micro_defenses", targetColumn);
            if (!hasLegacy) {
                return;
            }
            if (!hasTarget) {
                jdbcTemplate.execute(
                        "ALTER TABLE micro_defenses RENAME COLUMN " + legacyColumn + " TO " + targetColumn
                );
                log.info("Renamed micro_defenses.{} to {}.", legacyColumn, targetColumn);
            } else {
                jdbcTemplate.update(
                        "UPDATE micro_defenses SET " + targetColumn + " = " + legacyColumn
                                + " WHERE " + targetColumn + " IS NULL AND " + legacyColumn + " IS NOT NULL"
                );
                dropNotNullIfNeeded("micro_defenses", legacyColumn);
                log.info("Backfilled micro_defenses.{} from legacy {} and relaxed NOT NULL.", targetColumn, legacyColumn);
            }
        } catch (Exception ex) {
            log.error("Failed micro_defenses.{} migration to {}: {}", legacyColumn, targetColumn, ex.getMessage(), ex);
        }
    }

    private boolean columnExists(String tableName, String columnName) {
        Integer count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*)
                FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = ?
                  AND column_name = ?
                """,
                Integer.class,
                tableName,
                columnName
        );
        return count != null && count > 0;
    }
}
