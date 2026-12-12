package com.maandhaga.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Properties;

import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import com.maandhaga.service.OrderMailData;

class MailServiceImplTest {

    JavaMailSender sender;
    MailServiceImpl service;

    @BeforeEach
    void setUp() {
        sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
        service = new MailServiceImpl(sender, true, "shop@maandhaga.test", "https://shop.maandhaga.test/");
    }

    private MimeMessage sent() throws Exception {
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(captor.capture());
        captor.getValue().saveChanges(); // JavaMailSender does this on send; it also writes the part content types
        return captor.getValue();
    }

    /** Returns the text/html part. */
    private static String html(MimeMessage m) throws Exception {
        return find(m.getContent(), "text/html");
    }

    private static String plain(MimeMessage m) throws Exception {
        return find(m.getContent(), "text/plain");
    }

    private static String find(Object content, String type) throws Exception {
        if (content instanceof Multipart mp) {
            for (int i = 0; i < mp.getCount(); i++) {
                BodyPart part = mp.getBodyPart(i);
                Object inner = part.getContent();
                String r = inner instanceof Multipart ? find(inner, type)
                        : (part.isMimeType(type) ? (String) inner : null);
                if (r != null) {
                    return r;
                }
            }
        }
        return null;
    }

    private static OrderMailData order(String customerName) {
        return new OrderMailData("MD-20261118-48213", customerName, "buyer@example.com",
                List.of(new OrderMailData.Item("Maroon Silk Kurti", "M", "Maroon", 2,
                                new BigDecimal("1299.00"), new BigDecimal("2598.00")),
                        new OrderMailData.Item("Jhumka <b>Earrings</b>", null, null, 1,
                                new BigDecimal("499.00"), new BigDecimal("499.00"))),
                new BigDecimal("3097.00"), new BigDecimal("100.00"), BigDecimal.ZERO, new BigDecimal("49.00"),
                new BigDecimal("3046.00"), "Cash on Delivery",
                new OrderMailData.Address("Asha Rao", "9876543210", "12 MG Road", null, "Near Park",
                        "Bengaluru", "Karnataka", "560001"));
    }

    @Test
    void welcomeIsAddressedAndRendered() throws Exception {
        service.sendWelcome("asha@example.com", "Asha");
        MimeMessage m = sent();
        assertThat(m.getSubject()).isEqualTo("Welcome to MAANDHAGA");
        assertThat(((InternetAddress) m.getAllRecipients()[0]).getAddress()).isEqualTo("asha@example.com");
        assertThat(((InternetAddress) m.getFrom()[0]).getAddress()).isEqualTo("shop@maandhaga.test");
        String html = html(m);
        assertThat(html).contains("Welcome, Asha").contains("https://shop.maandhaga.test/shop").doesNotContain("{{");
        assertThat(plain(m)).contains("Welcome, Asha");
    }

    @Test
    void passwordResetContainsTheLink() throws Exception {
        service.sendPasswordReset("asha@example.com", "Asha", "https://shop.maandhaga.test/reset-password?token=abc123");
        MimeMessage m = sent();
        assertThat(m.getSubject()).contains("Reset your MAANDHAGA password");
        assertThat(html(m)).contains("https://shop.maandhaga.test/reset-password?token=abc123").doesNotContain("{{");
    }

    @Test
    void valuesAreHtmlEscapedAndNotTreatedAsPlaceholders() throws Exception {
        service.sendWelcome("asha@example.com", "<script>alert('x')</script> {{shopUrl}} $1 \\");
        String html = html(sent());
        assertThat(html).doesNotContain("<script>").contains("&lt;script&gt;");
        assertThat(html).contains("{{shopUrl}}"); // substituted values are not re-scanned
        assertThat(html).contains("$1");
    }

    @Test
    void orderConfirmationListsItemsTotalsAndAddress() throws Exception {
        service.sendOrderConfirmation(order("Asha"));
        MimeMessage m = sent();
        assertThat(m.getSubject()).isEqualTo("Your MAANDHAGA order MD-20261118-48213 is confirmed");
        String html = html(m);
        assertThat(html).contains("MD-20261118-48213").contains("Maroon Silk Kurti").contains("Size M")
                .contains("Cash on Delivery")
                .contains("3,046.00")
                .contains("Free") // shipping is zero
                .contains("12 MG Road").contains("Bengaluru, Karnataka 560001")
                .contains("https://shop.maandhaga.test/account/orders/MD-20261118-48213")
                .doesNotContain("{{");
        // user-controlled product name is escaped, not injected as markup
        assertThat(html).doesNotContain("<b>Earrings</b>").contains("&lt;b&gt;Earrings&lt;/b&gt;");
    }

    @Test
    void orderStatusIncludesNoteAndOnlyHttpTrackingLinks() throws Exception {
        service.sendOrderStatusUpdate("asha@example.com", "Asha", "MD-1", "Shipped", "Handed to courier",
                "https://track.example.com/AWB123");
        MimeMessage m = sent();
        assertThat(m.getSubject()).isEqualTo("Update on your MAANDHAGA order MD-1: Shipped");
        assertThat(html(m)).contains("Handed to courier").contains("https://track.example.com/AWB123");

        MailServiceImpl second = new MailServiceImpl(sender, true, "a@b.c", "https://x.test");
        second.sendOrderStatusUpdate("asha@example.com", "Asha", "MD-2", "Shipped", null, "javascript:alert(1)");
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender, times(2)).send(captor.capture());
        captor.getAllValues().get(1).saveChanges();
        assertThat(html(captor.getAllValues().get(1))).doesNotContain("javascript:");
    }

    @Test
    void returnUpdateAndNewsletterWelcomeRender() throws Exception {
        service.sendReturnUpdate("asha@example.com", "Asha", "MD-3", "Approved", "Pickup tomorrow");
        service.sendNewsletterWelcome("reader@example.com");
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender, times(2)).send(captor.capture());
        MimeMessage ret = captor.getAllValues().get(0);
        MimeMessage news = captor.getAllValues().get(1);
        ret.saveChanges();
        news.saveChanges();
        assertThat(ret.getSubject()).contains("return request for order MD-3: Approved");
        assertThat(html(ret)).contains("Pickup tomorrow").contains("Approved");
        assertThat(news.getSubject()).isEqualTo("Welcome to the MAANDHAGA newsletter");
        assertThat(html(news)).doesNotContain("{{").contains("Explore Collection");
    }

    @Test
    void subjectCannotBeHeaderInjected() throws Exception {
        service.sendOrderStatusUpdate("asha@example.com", "Asha", "MD-1", "Shipped\r\nBcc: evil@example.com", null, null);
        MimeMessage m = sent();
        assertThat(m.getSubject()).doesNotContain("\r").doesNotContain("\n");
        assertThat(m.getHeader("Bcc")).isNull();
    }

    @Test
    void sendFailureIsSwallowed() {
        doThrow(new MailSendException("SMTP down")).when(sender).send(any(MimeMessage.class));
        assertThatCode(() -> service.sendWelcome("asha@example.com", "Asha")).doesNotThrowAnyException();
        assertThatCode(() -> service.sendPasswordReset("asha@example.com", "Asha", "https://x")).doesNotThrowAnyException();
        assertThatCode(() -> service.sendOrderConfirmation(order("Asha"))).doesNotThrowAnyException();
        assertThatCode(() -> service.sendOrderStatusUpdate("a@b.c", "A", "MD-1", "Shipped", null, null))
                .doesNotThrowAnyException();
        assertThatCode(() -> service.sendReturnUpdate("a@b.c", "A", "MD-1", "Approved", null)).doesNotThrowAnyException();
        assertThatCode(() -> service.sendNewsletterWelcome("a@b.c")).doesNotThrowAnyException();
        verify(sender, times(6)).send(any(MimeMessage.class));
    }

    @Test
    void mimeMessageCreationFailureIsSwallowed() {
        when(sender.createMimeMessage()).thenThrow(new IllegalStateException("no session"));
        assertThatCode(() -> service.sendWelcome("asha@example.com", "Asha")).doesNotThrowAnyException();
    }

    @Test
    void badInputsAreSwallowed() {
        assertThatCode(() -> service.sendOrderConfirmation(null)).doesNotThrowAnyException();
        assertThatCode(() -> service.sendWelcome(null, "A")).doesNotThrowAnyException();
        assertThatCode(() -> service.sendWelcome("", "A")).doesNotThrowAnyException();
        assertThatCode(() -> service.sendWelcome("not an address @@", "A")).doesNotThrowAnyException();
        verify(sender, never()).send(any(MimeMessage.class));
    }

    @Test
    void disabledMailDoesNothing() {
        MailServiceImpl disabled = new MailServiceImpl(sender, false, "a@b.c", "https://x.test");
        disabled.sendWelcome("asha@example.com", "Asha");
        disabled.sendOrderConfirmation(order("Asha"));
        disabled.sendNewsletterWelcome("a@b.c");
        verifyNoInteractions(sender);
    }
}
