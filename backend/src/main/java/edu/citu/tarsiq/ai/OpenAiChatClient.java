package edu.citu.tarsiq.ai;

import edu.citu.tarsiq.common.exception.BadRequestException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
@Slf4j
public class OpenAiChatClient {

    public record MediaAttachment(String filename, String mimeType, byte[] bytes) {}

    private static final long MAX_INLINE_ATTACHMENT_BYTES = 18L * 1024 * 1024;
    private static final Duration AI_CONNECT_TIMEOUT = Duration.ofSeconds(10);
    private static final Duration AI_READ_TIMEOUT = Duration.ofSeconds(45);
    private static final String GEMINI_NATIVE_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

    private static final List<String> GEMINI_FALLBACK_MODELS = List.of(
            "gemini-3.5-flash-lite",
            "gemini-flash-lite-latest",
            "gemini-3.1-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.5-flash",
            "gemini-flash-latest"
    );

    private final RestClient restClient;
    private final RestClient geminiRestClient;
    private final ObjectMapper objectMapper;
    private final String chatCompletionsEndpoint;
    private final String model;
    private final String apiKey;

    public OpenAiChatClient(
            ObjectMapper objectMapper,
            @Value("${spring.ai.openai.base-url}") String baseUrl,
            @Value("${spring.ai.openai.api-key}") String apiKey,
            @Value("${spring.ai.openai.chat.options.model:gemini-3.5-flash-lite}") String model
    ) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder()
                        .connectTimeout(AI_CONNECT_TIMEOUT)
                        .build()
        );
        requestFactory.setReadTimeout(AI_READ_TIMEOUT);

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .defaultHeader("Authorization", "Bearer " + apiKey)
                .build();
        this.geminiRestClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();
        this.objectMapper = objectMapper;
        this.chatCompletionsEndpoint = baseUrl.replaceAll("/+$", "") + "/chat/completions";
        this.model = (model == null || model.isBlank()) ? "gemini-3.5-flash-lite" : model.trim();
        this.apiKey = apiKey;
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank() && !apiKey.contains("dummy-key");
    }

    public List<String> resolveCandidateModels() {
        Set<String> candidates = new LinkedHashSet<>();
        boolean isGeminiEndpoint = chatCompletionsEndpoint.contains("generativelanguage.googleapis.com");
        if (!isGeminiEndpoint || !"gemini-2.5-flash".equalsIgnoreCase(model)) {
            candidates.add(model);
        }
        if (isGeminiEndpoint) {
            candidates.addAll(GEMINI_FALLBACK_MODELS);
        }
        return new ArrayList<>(candidates);
    }

    public String completeJson(String systemPrompt, String userPrompt) {
        return completeJsonWithAttachments(systemPrompt, userPrompt, List.of());
    }

    public String completeJsonWithAttachments(
            String systemPrompt,
            String userPrompt,
            List<MediaAttachment> attachments
    ) {
        List<MediaAttachment> safeAttachments = attachments != null ? attachments : List.of();
        long totalBytes = safeAttachments.stream()
                .filter(a -> a != null && a.bytes() != null)
                .mapToLong(a -> a.bytes().length)
                .sum();
        if (totalBytes > MAX_INLINE_ATTACHMENT_BYTES) {
            throw new BadRequestException(
                    "Selected files exceed the 18 MB limit for direct AI reading. Select fewer or smaller files."
            );
        }

        List<String> candidateModels = resolveCandidateModels();
        List<String> retryableModels = new ArrayList<>();
        Exception lastFailure = null;

        for (String candidateModel : candidateModels) {
            try {
                return executeCompletion(candidateModel, systemPrompt, userPrompt, safeAttachments);
            } catch (RestClientResponseException ex) {
                lastFailure = ex;
                int status = ex.getStatusCode().value();
                if (status == 401 || status == 403) {
                    throw new BadRequestException(
                            "AI API key was rejected by the provider (HTTP " + status + "). Verify OPENAI_API_KEY in backend/.env."
                    );
                }
                if (status == 429 || status >= 500) {
                    retryableModels.add(candidateModel);
                    log.warn("AI model '{}' returned HTTP {}. Trying fallback model...", candidateModel, status);
                    continue;
                }
                if (status == 404) {
                    log.warn("AI model '{}' returned HTTP 404. Trying fallback model...", candidateModel);
                    continue;
                }
                throw toProviderException(candidateModel, ex);
            } catch (RestClientException ex) {
                lastFailure = ex;
                retryableModels.add(candidateModel);
                log.warn("Network error calling AI model '{}': {}. Trying fallback model...", candidateModel, ex.getMessage());
            }
        }

        if (!retryableModels.isEmpty()) {
            pauseBeforeRetry(1500L);
            int maxSecondPass = Math.min(2, retryableModels.size());
            for (int i = 0; i < maxSecondPass; i++) {
                String retryModel = retryableModels.get(i);
                try {
                    log.info("Retrying AI model '{}' after transient provider busy error...", retryModel);
                    return executeCompletion(retryModel, systemPrompt, userPrompt, safeAttachments);
                } catch (RestClientResponseException ex) {
                    lastFailure = ex;
                    int status = ex.getStatusCode().value();
                    if (status == 401 || status == 403) {
                        throw new BadRequestException(
                                "AI API key was rejected by the provider (HTTP " + status + "). Verify OPENAI_API_KEY in backend/.env."
                        );
                    }
                    log.warn("Retry on AI model '{}' returned HTTP {}.", retryModel, status);
                } catch (RestClientException ex) {
                    lastFailure = ex;
                    log.warn("Retry on AI model '{}' failed with network error: {}", retryModel, ex.getMessage());
                }
            }
        }

        if (lastFailure instanceof RestClientResponseException responseEx) {
            throw toProviderException(model, responseEx);
        }
        throw new BadRequestException("AI generation failed after trying available models. Please try again.");
    }

    private String executeCompletion(
            String targetModel,
            String systemPrompt,
            String userPrompt,
            List<MediaAttachment> attachments
    ) {
        if (attachments.isEmpty()) {
            return executeCompletionRequest(targetModel, systemPrompt, userPrompt);
        }
        if (chatCompletionsEndpoint.contains("generativelanguage.googleapis.com")) {
            return executeGeminiMultimodalRequest(targetModel, systemPrompt, userPrompt, attachments);
        }
        return executeOpenAiMultimodalRequest(targetModel, systemPrompt, userPrompt, attachments);
    }

    private String executeGeminiMultimodalRequest(
            String targetModel,
            String systemPrompt,
            String userPrompt,
            List<MediaAttachment> attachments
    ) {
        List<Map<String, Object>> parts = new ArrayList<>();
        parts.add(Map.of("text", userPrompt));
        for (MediaAttachment att : attachments) {
            if (att == null || att.bytes() == null || att.bytes().length == 0) continue;
            String mimeType = att.mimeType() != null ? att.mimeType() : "application/pdf";
            String encoded = Base64.getEncoder().encodeToString(att.bytes());
            parts.add(Map.of(
                    "inline_data", Map.of(
                            "mime_type", mimeType,
                            "data", encoded
                    )
            ));
        }

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("system_instruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
        requestBody.put("contents", List.of(Map.of("role", "user", "parts", parts)));
        requestBody.put("generationConfig", Map.of(
                "temperature", 0.4,
                "responseMimeType", "application/json"
        ));

        String endpoint = GEMINI_NATIVE_BASE_URL + targetModel + ":generateContent";
        JsonNode response = geminiRestClient
                .post()
                .uri(endpoint)
                .header("x-goog-api-key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(requestBody)
                .retrieve()
                .body(JsonNode.class);

        String rawContent = response == null
                ? ""
                : response.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");

        if (rawContent.isBlank()) {
            throw new BadRequestException("AI provider returned an empty response. Please try generating again.");
        }
        return rawContent;
    }

    private String executeOpenAiMultimodalRequest(
            String targetModel,
            String systemPrompt,
            String userPrompt,
            List<MediaAttachment> attachments
    ) {
        List<Map<String, Object>> contentParts = new ArrayList<>();
        contentParts.add(Map.of("type", "text", "text", userPrompt));
        for (MediaAttachment att : attachments) {
            if (att == null || att.bytes() == null || att.bytes().length == 0) continue;
            String mimeType = att.mimeType() != null ? att.mimeType() : "application/pdf";
            String dataUri = "data:" + mimeType + ";base64," + Base64.getEncoder().encodeToString(att.bytes());
            contentParts.add(Map.of(
                    "type", "image_url",
                    "image_url", Map.of("url", dataUri)
            ));
        }

        Map<String, Object> requestBody = Map.of(
                "model", targetModel,
                "temperature", 0.4,
                "response_format", Map.of("type", "json_object"),
                "messages", List.of(
                        Map.of("role", "system", "content", systemPrompt),
                        Map.of("role", "user", "content", contentParts)
                )
        );

        JsonNode response = restClient.post()
                .uri(chatCompletionsEndpoint)
                .contentType(MediaType.APPLICATION_JSON)
                .body(requestBody)
                .retrieve()
                .body(JsonNode.class);

        String rawContent = response == null
                ? ""
                : response.path("choices").path(0).path("message").path("content").asText("");

        if (rawContent.isBlank()) {
            throw new BadRequestException("AI provider returned an empty response. Please try generating again.");
        }
        return rawContent;
    }

    private void pauseBeforeRetry(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }

    private String executeCompletionRequest(String targetModel, String systemPrompt, String userPrompt) {
        Map<String, Object> requestBody = Map.of(
                "model", targetModel,
                "temperature", 0.4,
                "response_format", Map.of("type", "json_object"),
                "messages", List.of(
                        Map.of("role", "system", "content", systemPrompt),
                        Map.of("role", "user", "content", userPrompt)
                )
        );

        JsonNode response = restClient.post()
                .uri(chatCompletionsEndpoint)
                .contentType(MediaType.APPLICATION_JSON)
                .body(requestBody)
                .retrieve()
                .body(JsonNode.class);

        String rawContent = response == null
                ? ""
                : response.path("choices").path(0).path("message").path("content").asText("");

        if (rawContent.isBlank()) {
            throw new BadRequestException("AI provider returned an empty response. Please try generating again.");
        }
        return rawContent;
    }

    private BadRequestException toProviderException(String targetModel, RestClientResponseException ex) {
        int status = ex.getStatusCode().value();
        if (status == 404) {
            return new BadRequestException(
                    "AI model '" + targetModel + "' is unavailable or deprecated (HTTP 404). Update OPENAI_MODEL in backend/.env."
            );
        }
        if (status == 429) {
            return new BadRequestException(
                    "AI provider rate limit or quota reached (HTTP 429). Please wait a moment and try again."
            );
        }
        if (status >= 500) {
            return new BadRequestException(
                    "AI provider is currently experiencing high demand (HTTP " + status + "). Please try again in a few seconds."
            );
        }
        return new BadRequestException(
                "AI provider rejected the generation request (HTTP " + status + ")."
        );
    }

    public JsonNode parseJson(String rawContent) {
        try {
            return objectMapper.readTree(stripCodeFences(rawContent));
        } catch (Exception ex) {
            throw new BadRequestException("AI provider returned malformed JSON. Please try generating again.");
        }
    }

    public static String stripCodeFences(String text) {
        if (text == null) {
            return "";
        }
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
            trimmed = trimmed.trim();
        }
        int firstBrace = trimmed.indexOf('{');
        int lastBrace = trimmed.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            return trimmed.substring(firstBrace, lastBrace + 1).trim();
        }
        return trimmed;
    }
}
