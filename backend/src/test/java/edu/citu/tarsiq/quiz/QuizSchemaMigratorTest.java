package edu.citu.tarsiq.quiz;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class QuizSchemaMigratorTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Test
    @DisplayName("Scopes information_schema.columns queries to current_schema()")
    void scopesInformationSchemaQueriesToCurrentSchema() {
        when(jdbcTemplate.queryForList(anyString(), eq(String.class), any(), any()))
                .thenReturn(List.of("YES"));
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), any(), any()))
                .thenReturn(0);

        QuizSchemaMigrator migrator = new QuizSchemaMigrator(jdbcTemplate);
        migrator.ensureSchemaCompatibility();

        ArgumentCaptor<String> listSqlCaptor = ArgumentCaptor.forClass(String.class);
        verify(jdbcTemplate, atLeastOnce()).queryForList(listSqlCaptor.capture(), eq(String.class), any(), any());
        assertTrue(listSqlCaptor.getAllValues().stream().allMatch(sql -> sql.contains("table_schema = current_schema()")));

        ArgumentCaptor<String> countSqlCaptor = ArgumentCaptor.forClass(String.class);
        verify(jdbcTemplate, atLeastOnce()).queryForObject(countSqlCaptor.capture(), eq(Integer.class), any(), any());
        assertTrue(countSqlCaptor.getAllValues().stream().allMatch(sql -> sql.contains("table_schema = current_schema()")));
    }
}
