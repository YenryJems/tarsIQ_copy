package edu.citu.tarsiq.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TarsIQPropertiesTest {

    @Test
    @DisplayName("TarsIQProperties initializes with valid defaults matching specification")
    void propertiesHaveValidDefaults() {
        TarsIQProperties properties = new TarsIQProperties();

        assertEquals(3, properties.getTelemetry().getGraceSeconds());
        assertEquals(3, properties.getTelemetry().getFastAnswerSeconds());
        assertEquals(60, properties.getTelemetry().getFollowUpTimeLimitSec());

        assertNotNull(properties.getJwt().getSecret());
        assertEquals(900000L, properties.getJwt().getAccessExpirationMs());
        assertEquals(604800000L, properties.getJwt().getRefreshExpirationMs());
        assertTrue(properties.getAuth().isRefreshCookieSecure());
        assertEquals("http://localhost:5173", properties.getCors().getAllowedOrigins());
        assertEquals("./uploads/materials", properties.getStorage().getLocal().getDirectory());
    }

    @Test
    @DisplayName("TarsIQProperties mutators update configuration correctly")
    void propertiesCanBeCustomized() {
        TarsIQProperties properties = new TarsIQProperties();

        properties.getTelemetry().setGraceSeconds(5);
        properties.getTelemetry().setFastAnswerSeconds(4);
        properties.getTelemetry().setFollowUpTimeLimitSec(90);

        assertEquals(5, properties.getTelemetry().getGraceSeconds());
        assertEquals(4, properties.getTelemetry().getFastAnswerSeconds());
        assertEquals(90, properties.getTelemetry().getFollowUpTimeLimitSec());
    }
}
