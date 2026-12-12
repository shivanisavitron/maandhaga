package com.maandhaga.service.impl;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.web.util.HtmlUtils;

/**
 * Minimal template engine for e-mails: templates live in {@code classpath:/templates/mail/}.
 * {@code {{name}}} is replaced by the HTML-escaped value, {@code {{{name}}}} by the raw value (only for fragments
 * built by this application, never for user input). Unknown placeholders render as empty text.
 */
final class MailTemplates {

    private static final String BASE = "/templates/mail/";
    private static final Pattern PLACEHOLDER = Pattern.compile(
            "\\{\\{\\{\\s*([A-Za-z0-9_.]+)\\s*}}}|\\{\\{\\s*([A-Za-z0-9_.]+)\\s*}}");

    private final Map<String, String> cache = new ConcurrentHashMap<>();

    /** Renders {@code name.html} wrapped in {@code layout.html}. */
    String renderPage(String name, Map<String, String> values, Map<String, String> rawValues) {
        String content = substitute(load(name + ".html"), values, rawValues);
        Map<String, String> layoutRaw = new java.util.HashMap<>(rawValues);
        layoutRaw.put("content", content);
        return substitute(load("layout.html"), values, layoutRaw);
    }

    /** Substitutes placeholders in one pass, so substituted values are never re-scanned for placeholders. */
    String substitute(String template, Map<String, String> values, Map<String, String> rawValues) {
        Matcher m = PLACEHOLDER.matcher(template);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String r;
            if (m.group(1) != null) {
                r = rawValues.getOrDefault(m.group(1), "");
            } else {
                r = escape(values.get(m.group(2)));
            }
            m.appendReplacement(sb, Matcher.quoteReplacement(r));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    static String escape(String value) {
        return value == null ? "" : HtmlUtils.htmlEscape(value, "UTF-8");
    }

    private String load(String file) {
        return cache.computeIfAbsent(file, f -> {
            try (InputStream in = MailTemplates.class.getResourceAsStream(BASE + f)) {
                if (in == null) {
                    throw new IllegalStateException("Mail template not found: " + f);
                }
                return new String(in.readAllBytes(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                throw new IllegalStateException("Cannot read mail template " + f, e);
            }
        });
    }
}
