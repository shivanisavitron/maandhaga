package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;

import jakarta.mail.internet.MimeMessage;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import com.maandhaga.config.AsyncConfig;
import com.maandhaga.service.MailService;
import com.maandhaga.service.OrderMailData;

/**
 * Sends HTML e-mails built from {@code templates/mail/*.html}. Asynchronous and failure-proof: any problem
 * (SMTP down, bad address, template error) is logged and swallowed, never thrown into the request flow.
 */
@Service
public class MailServiceImpl implements MailService {

    static final String BRAND = "MAANDHAGA";

    private static final Logger log = LoggerFactory.getLogger(MailServiceImpl.class);
    private static final Locale EN_IN = Locale.forLanguageTag("en-IN");

    private record Mail(String to, String subject, String html) {
    }

    private final JavaMailSender mailSender;
    private final MailTemplates templates = new MailTemplates();
    private final boolean enabled;
    private final String from;
    private final String baseUrl;

    public MailServiceImpl(JavaMailSender mailSender,
            @Value("${maandhaga.mail.enabled:true}") boolean enabled,
            @Value("${maandhaga.mail.from:no-reply@maandhaga.local}") String from,
            @Value("${maandhaga.app.base-url:http://localhost:5175}") String baseUrl) {
        this.mailSender = mailSender;
        this.enabled = enabled;
        this.from = from;
        this.baseUrl = baseUrl == null ? "" : baseUrl.trim().replaceAll("/+$", "");
    }

    // ------------------------------------------------------------------ public API

    @Override
    @Async(AsyncConfig.MAIL_EXECUTOR)
    public void sendWelcome(String email, String name) {
        dispatch("welcome", email, () -> {
            Map<String, String> v = base(name);
            v.put("shopUrl", baseUrl + "/shop");
            return new Mail(email, "Welcome to " + BRAND, page("welcome", "Welcome to " + BRAND, v, Map.of()));
        });
    }

    @Override
    @Async(AsyncConfig.MAIL_EXECUTOR)
    public void sendPasswordReset(String email, String name, String resetUrl) {
        dispatch("password-reset", email, () -> {
            Map<String, String> v = base(name);
            v.put("resetUrl", resetUrl);
            return new Mail(email, "Reset your " + BRAND + " password",
                    page("password-reset", "Reset your password", v, Map.of()));
        });
    }

    @Override
    @Async(AsyncConfig.MAIL_EXECUTOR)
    public void sendOrderConfirmation(OrderMailData order) {
        dispatch("order-confirmation", order == null ? null : order.customerEmail(), () -> {
            Map<String, String> v = base(order.customerName());
            v.put("orderNumber", order.orderNumber());
            v.put("orderUrl", orderUrl(order.orderNumber()));
            v.put("paymentMethod", order.paymentMethod());
            Map<String, String> raw = new HashMap<>();
            raw.put("itemRows", itemRows(order));
            raw.put("totalRows", totalRows(order));
            raw.put("addressHtml", addressHtml(order.shippingAddress()));
            return new Mail(order.customerEmail(), "Your " + BRAND + " order " + order.orderNumber() + " is confirmed",
                    page("order-confirmation", "Order confirmation", v, raw));
        });
    }

    @Override
    @Async(AsyncConfig.MAIL_EXECUTOR)
    public void sendOrderStatusUpdate(String email, String name, String orderNumber, String statusLabel,
            String note, String trackingUrl) {
        dispatch("order-status", email, () -> {
            Map<String, String> v = base(name);
            v.put("orderNumber", orderNumber);
            v.put("status", statusLabel);
            v.put("orderUrl", orderUrl(orderNumber));
            Map<String, String> raw = new HashMap<>();
            raw.put("noteHtml", note == null || note.isBlank() ? ""
                    : "<p style=\"margin:0 0 16px;padding:12px 16px;background:#F5F0E8\">" + MailTemplates.escape(note) + "</p>");
            raw.put("trackingHtml", safeHttpUrl(trackingUrl) == null ? ""
                    : "<p style=\"margin:0 0 16px\">Track your shipment: <a style=\"color:#252525\" href=\""
                            + MailTemplates.escape(safeHttpUrl(trackingUrl)) + "\">track package</a></p>");
            return new Mail(email, "Update on your " + BRAND + " order " + orderNumber + ": " + statusLabel,
                    page("order-status", "Order update", v, raw));
        });
    }

    @Override
    @Async(AsyncConfig.MAIL_EXECUTOR)
    public void sendReturnUpdate(String email, String name, String orderNumber, String statusLabel, String note) {
        dispatch("return-update", email, () -> {
            Map<String, String> v = base(name);
            v.put("orderNumber", orderNumber);
            v.put("status", statusLabel);
            v.put("orderUrl", orderUrl(orderNumber));
            Map<String, String> raw = new HashMap<>();
            raw.put("noteHtml", note == null || note.isBlank() ? ""
                    : "<p style=\"margin:0 0 16px;padding:12px 16px;background:#F5F0E8\">" + MailTemplates.escape(note) + "</p>");
            return new Mail(email, "Your " + BRAND + " return request for order " + orderNumber + ": " + statusLabel,
                    page("return-update", "Return update", v, raw));
        });
    }

    @Override
    @Async(AsyncConfig.MAIL_EXECUTOR)
    public void sendNewsletterWelcome(String email) {
        dispatch("newsletter-welcome", email, () -> {
            Map<String, String> v = base(null);
            v.put("shopUrl", baseUrl + "/shop");
            return new Mail(email, "Welcome to the " + BRAND + " newsletter",
                    page("newsletter-welcome", "You are subscribed", v, Map.of()));
        });
    }

    // ------------------------------------------------------------------ internals

    /** Builds and sends one e-mail; catches everything so callers can never be affected. */
    private void dispatch(String kind, String to, Callable<Mail> builder) {
        if (!enabled) {
            log.debug("Mail disabled; skipping '{}' e-mail", kind);
            return;
        }
        try {
            if (to == null || to.isBlank()) {
                log.warn("Skipping '{}' e-mail: no recipient", kind);
                return;
            }
            Mail mail = builder.call();
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from, BRAND);
            helper.setTo(mail.to().trim());
            helper.setSubject(mail.subject().replaceAll("[\\r\\n]+", " "));
            helper.setText(plainText(mail.html()), mail.html());
            mailSender.send(message);
            log.info("Sent '{}' e-mail to {}", kind, mask(mail.to()));
        } catch (Exception e) {
            log.warn("Could not send '{}' e-mail to {}: {}", kind, mask(to), e.toString());
        }
    }

    private Map<String, String> base(String name) {
        Map<String, String> v = new HashMap<>();
        v.put("brand", BRAND);
        v.put("baseUrl", baseUrl);
        v.put("name", name == null || name.isBlank() ? "there" : name.trim());
        return v;
    }

    private String page(String template, String title, Map<String, String> values, Map<String, String> raw) {
        values.put("title", title);
        return templates.renderPage(template, values, raw);
    }

    private String orderUrl(String orderNumber) {
        return baseUrl + "/account/orders/" + URLEncoder.encode(orderNumber == null ? "" : orderNumber, StandardCharsets.UTF_8);
    }

    private static String itemRows(OrderMailData order) {
        StringBuilder sb = new StringBuilder();
        for (OrderMailData.Item i : order.items()) {
            StringBuilder variant = new StringBuilder();
            if (i.sizeLabel() != null && !i.sizeLabel().isBlank()) {
                variant.append("Size ").append(i.sizeLabel());
            }
            if (i.colorName() != null && !i.colorName().isBlank()) {
                variant.append(variant.length() > 0 ? " · " : "").append(i.colorName());
            }
            sb.append("<tr><td style=\"padding:10px 0;border-bottom:1px solid #F5F0E8\">")
                    .append(MailTemplates.escape(i.name()));
            if (variant.length() > 0) {
                sb.append("<br><span style=\"color:#777777;font-size:13px\">")
                        .append(MailTemplates.escape(variant.toString())).append("</span>");
            }
            sb.append("</td><td align=\"center\" style=\"padding:10px 8px;border-bottom:1px solid #F5F0E8\">")
                    .append(i.quantity())
                    .append("</td><td align=\"right\" style=\"padding:10px 0;border-bottom:1px solid #F5F0E8\">")
                    .append(MailTemplates.escape(inr(i.lineTotal())))
                    .append("</td></tr>");
        }
        return sb.toString();
    }

    private static String totalRows(OrderMailData o) {
        StringBuilder sb = new StringBuilder();
        totalRow(sb, "Subtotal", o.subtotal(), false);
        if (o.discount() != null && o.discount().signum() > 0) {
            totalRow(sb, "Discount", o.discount().negate(), false);
        }
        totalRow(sb, "Shipping", o.shipping() == null || o.shipping().signum() == 0 ? null : o.shipping(), false,
                "Free");
        if (o.codFee() != null && o.codFee().signum() > 0) {
            totalRow(sb, "Cash on Delivery fee", o.codFee(), false);
        }
        totalRow(sb, "Total", o.total(), true);
        return sb.toString();
    }

    private static void totalRow(StringBuilder sb, String label, BigDecimal amount, boolean bold) {
        totalRow(sb, label, amount, bold, inr(null));
    }

    private static void totalRow(StringBuilder sb, String label, BigDecimal amount, boolean bold, String whenNull) {
        String weight = bold ? "font-weight:bold;font-size:16px;" : "";
        sb.append("<tr><td style=\"padding:4px 0;").append(weight).append("\">").append(MailTemplates.escape(label))
                .append("</td><td align=\"right\" style=\"padding:4px 0;").append(weight).append("\">")
                .append(MailTemplates.escape(amount == null ? whenNull : inr(amount)))
                .append("</td></tr>");
    }

    private static String addressHtml(OrderMailData.Address a) {
        if (a == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        appendLine(sb, a.fullName(), true);
        appendLine(sb, a.line1(), true);
        appendLine(sb, a.line2(), true);
        appendLine(sb, a.landmark(), true);
        String cityLine = String.join(", ", nonBlank(a.city()), nonBlank(a.state())).replaceAll("^, |, $", "");
        appendLine(sb, (cityLine + " " + nonBlank(a.pincode())).trim(), true);
        appendLine(sb, a.phone() == null || a.phone().isBlank() ? null : "Phone: " + a.phone(), false);
        return sb.toString();
    }

    private static void appendLine(StringBuilder sb, String line, boolean more) {
        if (line != null && !line.isBlank()) {
            if (sb.length() > 0) {
                sb.append("<br>");
            }
            sb.append(MailTemplates.escape(line.trim()));
        }
    }

    private static String nonBlank(String s) {
        return s == null ? "" : s.trim();
    }

    static String inr(BigDecimal amount) {
        NumberFormat f = NumberFormat.getCurrencyInstance(EN_IN);
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(amount == null ? BigDecimal.ZERO : amount);
    }

    /** Only http(s) links are placed in e-mails (no javascript: or data: URLs from admin input). */
    private static String safeHttpUrl(String url) {
        if (url == null) {
            return null;
        }
        String u = url.trim();
        String lower = u.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://") || lower.startsWith("http://") ? u : null;
    }

    static String plainText(String html) {
        String t = html.replaceAll("(?s)<(head|style)[^>]*>.*?</\\1>", "")
                .replaceAll("(?i)<br\\s*/?>|</p>|</tr>|</h[1-6]>", "\n")
                .replaceAll("(?i)</td>", " ")
                .replaceAll("<[^>]+>", "");
        t = HtmlUtils.htmlUnescape(t);
        return t.replaceAll("[ \\t]+", " ").replaceAll("\\n[ \\t]*", "\n").replaceAll("\\n{3,}", "\n\n").trim();
    }

    private static String mask(String email) {
        if (email == null) {
            return "(none)";
        }
        int at = email.indexOf('@');
        return at <= 1 ? "***" : email.charAt(0) + "***" + email.substring(at);
    }
}
