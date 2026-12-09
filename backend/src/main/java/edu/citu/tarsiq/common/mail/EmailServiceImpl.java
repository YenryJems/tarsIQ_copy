package edu.citu.tarsiq.common.mail;

import edu.citu.tarsiq.config.TarsIQProperties;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;

/**
 * Spring Mail implementation of EmailService.
 * Reads SMTP credentials and sender address from TarsIQProperties and environment variables,
 * with console logging mode in local development/test profiles and strict failure reporting in production.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailServiceImpl implements EmailService {

    private final JavaMailSender mailSender;
    private final TarsIQProperties properties;

    @Override
    public void sendSimpleEmail(String to, String subject, String content) {
        String from = properties.getMail().getFrom();

        if (properties.getMail().isConsoleMode()) {
            logConsoleEmail(to, from, subject, content, false);
            return;
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(to);
            message.setSubject(subject);
            message.setText(content);

            mailSender.send(message);
            log.info("Email dispatched successfully to {}", to);
        } catch (MailException ex) {
            log.error("Failed to dispatch email via SMTP to {}", to, ex);
            throw new IllegalStateException("Failed to send email", ex);
        }
    }

    @Override
    public void sendHtmlEmail(String to, String subject, String htmlContent) {
        String from = properties.getMail().getFrom();

        if (properties.getMail().isConsoleMode()) {
            logConsoleEmail(to, from, subject, htmlContent, true);
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(
                    message,
                    MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                    StandardCharsets.UTF_8.name()
            );

            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlContent, true);

            mailSender.send(message);
            log.info("HTML email dispatched successfully to {}", to);
        } catch (MessagingException | MailException ex) {
            log.error("Failed to dispatch HTML email via SMTP to {}", to, ex);
            throw new IllegalStateException("Failed to send email", ex);
        }
    }

    private void logConsoleEmail(String to, String from, String subject, String body, boolean isHtml) {
        log.info("""
                
                ========================= [EMAIL OUTBOX] =========================
                To:      {}
                From:    {}
                Subject: {}
                Format:  {}
                Body:
                {}
                ==================================================================
                """, to, from, subject, isHtml ? "HTML" : "PLAIN TEXT", body);
    }
}
