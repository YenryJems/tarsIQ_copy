package edu.citu.tarsiq.common.mail;

import edu.citu.tarsiq.config.TarsIQProperties;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    private TarsIQProperties properties;
    private EmailServiceImpl emailService;

    @BeforeEach
    void setUp() {
        properties = new TarsIQProperties();
        properties.getMail().setFrom("noreply@tarsiq.edu.ph");
        properties.getMail().setConsoleMode(false);
        emailService = new EmailServiceImpl(mailSender, properties);
    }

    @Test
    @DisplayName("sendSimpleEmail should invoke mailSender with correct parameters")
    void sendSimpleEmail_success() {
        emailService.sendSimpleEmail("student@cit.edu", "Quiz Due Soon", "Don't forget your quiz!");

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        SimpleMailMessage sent = captor.getValue();
        assertThat(sent.getFrom()).isEqualTo("noreply@tarsiq.edu.ph");
        assertThat(sent.getTo()).containsExactly("student@cit.edu");
        assertThat(sent.getSubject()).isEqualTo("Quiz Due Soon");
        assertThat(sent.getText()).isEqualTo("Don't forget your quiz!");
    }

    @Test
    @DisplayName("sendHtmlEmail should invoke mailSender with MimeMessage")
    void sendHtmlEmail_success() {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        given(mailSender.createMimeMessage()).willReturn(mimeMessage);

        emailService.sendHtmlEmail("student@cit.edu", "Performance Alert", "<h1>Keep it up!</h1>");

        verify(mailSender).send(any(MimeMessage.class));
    }

    @Test
    @DisplayName("Console mode should not invoke JavaMailSender")
    void consoleMode_shouldNotCallMailSender() {
        properties.getMail().setConsoleMode(true);

        emailService.sendSimpleEmail("student@cit.edu", "Console Subject", "Console Body");
        emailService.sendHtmlEmail("student@cit.edu", "Console HTML", "<p>Body</p>");

        verifyNoInteractions(mailSender);
    }

    @Test
    @DisplayName("sendSimpleEmail should report SMTP delivery failures")
    void sendSimpleEmail_reportsDeliveryFailure() {
        doThrow(new MailSendException("SMTP connection refused"))
                .when(mailSender).send(any(SimpleMailMessage.class));

        assertThrows(IllegalStateException.class, () ->
                emailService.sendSimpleEmail("student@cit.edu", "Fallback Test", "Testing fallback")
        );
    }
}
