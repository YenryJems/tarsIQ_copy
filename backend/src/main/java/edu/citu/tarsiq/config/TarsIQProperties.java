package edu.citu.tarsiq.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Getter
@Setter
@Validated
@ConfigurationProperties(prefix = "tarsiq")
public class TarsIQProperties {

    private Cors cors = new Cors();
    private Jwt jwt = new Jwt();
    private Telemetry telemetry = new Telemetry();
    private Auth auth = new Auth();
    private Mail mail = new Mail();
    private Storage storage = new Storage();

    @Getter
    @Setter
    public static class Cors {
        private String allowedOrigins = "http://localhost:5173";
    }

    @Getter
    @Setter
    public static class Jwt {
        @NotBlank
        private String secret = "local-dev-jwt-secret-key-must-be-at-least-32-characters-long";

        @Positive
        private long accessExpirationMs = 900000L;

        @Positive
        private long refreshExpirationMs = 604800000L;
    }

    @Getter
    @Setter
    public static class Telemetry {
        @Positive
        private int graceSeconds = 3;

        @Positive
        private int fastAnswerSeconds = 3;

        @Positive
        private int followUpTimeLimitSec = 60;
    }

    @Getter
    @Setter
    public static class Auth {
        private boolean refreshCookieSecure = true;

        @NotBlank
        private String frontendBaseUrl = "http://localhost:5173";
    }

    @Getter
    @Setter
    public static class Mail {
        @NotBlank
        private String from = "noreply@tarsiq.edu.ph";

        private boolean consoleMode = false;
    }

    @Getter
    @Setter
    public static class Storage {

        @Positive
        private long maxFileSizeBytes = 26214400L;

        private Local local = new Local();

        @Getter
        @Setter
        public static class Local {
            private String directory = "./uploads/materials";
        }
    }
}
