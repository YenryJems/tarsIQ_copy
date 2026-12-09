package edu.citu.tarsiq.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.NonNull;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Lightweight in-memory sliding-window rate limiter protecting public auth endpoints
 * and expensive AI-backed endpoints against brute-force and abuse.
 */
@Component
public class ApiRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;

    private final boolean enabled;
    private final int authMaxRequestsPerMinute;
    private final int aiMaxRequestsPerMinute;
    private final ConcurrentHashMap<String, Deque<Long>> requestWindows = new ConcurrentHashMap<>();

    public ApiRateLimitFilter(
            @Value("${tarsiq.rate-limit.enabled:true}") boolean enabled,
            @Value("${tarsiq.rate-limit.auth-per-minute:30}") int authMaxRequestsPerMinute,
            @Value("${tarsiq.rate-limit.ai-per-minute:20}") int aiMaxRequestsPerMinute
    ) {
        this.enabled = enabled;
        this.authMaxRequestsPerMinute = authMaxRequestsPerMinute;
        this.aiMaxRequestsPerMinute = aiMaxRequestsPerMinute;
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        if (!enabled) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        String method = request.getMethod();
        String bucket = null;
        int limit = 0;

        if (isAuthEndpoint(path)) {
            bucket = "auth";
            limit = authMaxRequestsPerMinute;
        } else if (isAiEndpoint(path, method)) {
            bucket = "ai";
            limit = aiMaxRequestsPerMinute;
        }

        if (bucket != null && limit > 0) {
            String clientKey = bucket + ":" + resolveClientKey(request);
            if (!tryAcquire(clientKey, limit)) {
                response.setStatus(429);
                response.setHeader("Retry-After", "60");
                response.setContentType("application/json");
                response.getWriter().write(
                        "{\"status\":429,\"error\":\"Too Many Requests\",\"message\":\"Rate limit exceeded. Please try again shortly.\"}"
                );
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean tryAcquire(String key, int limit) {
        long now = Instant.now().toEpochMilli();
        long cutoff = now - WINDOW_MS;
        Deque<Long> timestamps = requestWindows.computeIfAbsent(key, k -> new ConcurrentLinkedDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst() <= cutoff) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= limit) {
                return false;
            }
            timestamps.addLast(now);
            return true;
        }
    }

    private boolean isAuthEndpoint(String path) {
        return path != null && path.startsWith("/api/auth/");
    }

    private boolean isAiEndpoint(String path, String method) {
        if (path == null || !"POST".equalsIgnoreCase(method)) {
            return false;
        }
        return path.contains("/generate")
                || path.contains("/ai-assist")
                || path.contains("/check-grounding")
                || path.contains("/study-guide")
                || path.contains("/edit-with-ai")
                || path.contains("/practice")
                || path.contains("/micro-defenses");
    }

    private String resolveClientKey(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String remoteAddr = request.getRemoteAddr();
        return remoteAddr != null ? remoteAddr : "unknown";
    }
}
