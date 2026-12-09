package edu.citu.tarsiq.quiz.dto;

import java.time.Instant;

public record UpdateQuizAccessRequest(
        Boolean allowRetake,
        Instant deadlineAt,
        Boolean clearDeadline
) {}
