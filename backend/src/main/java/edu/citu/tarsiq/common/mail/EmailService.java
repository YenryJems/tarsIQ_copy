package edu.citu.tarsiq.common.mail;

/**
 * Service for sending transactional and notification emails.
 */
public interface EmailService {

    /**
     * Sends a plain-text email.
     *
     * @param to      recipient email address
     * @param subject email subject line
     * @param content plain text body content
     */
    void sendSimpleEmail(String to, String subject, String content);

    /**
     * Sends an HTML-formatted email.
     *
     * @param to          recipient email address
     * @param subject     email subject line
     * @param htmlContent HTML body content
     */
    void sendHtmlEmail(String to, String subject, String htmlContent);
}
