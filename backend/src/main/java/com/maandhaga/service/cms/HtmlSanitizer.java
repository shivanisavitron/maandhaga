package com.maandhaga.service.cms;

import org.owasp.html.HtmlPolicyBuilder;
import org.owasp.html.PolicyFactory;
import org.springframework.stereotype.Component;

/**
 * Allow-list sanitiser for CMS page bodies (OWASP java-html-sanitizer). Keeps typical editorial markup:
 * headings, paragraphs, lists, tables, emphasis, links (https/http/mailto/tel or site-relative, with
 * rel=nofollow) and images (src limited to the media rules). Everything else is dropped: scripts, styles,
 * iframes, forms, inline event handlers, {@code style} attributes and {@code javascript:}/{@code data:} URLs.
 */
@Component
public class HtmlSanitizer {

    private static final PolicyFactory POLICY = new HtmlPolicyBuilder()
            .allowElements("p", "div", "span", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
                    "strong", "b", "em", "i", "u", "s", "small", "sub", "sup", "blockquote", "pre", "code",
                    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "a", "img", "figure",
                    "figcaption")
            .allowUrlProtocols("https", "http", "mailto", "tel")
            .allowAttributes("href").onElements("a")
            .allowAttributes("src").matching((elementName, attributeName, value) -> imageSrcOrNull(value))
            .onElements("img")
            .allowAttributes("alt", "title").onElements("img")
            .allowAttributes("width", "height").matching(java.util.regex.Pattern.compile("[0-9]{1,4}"))
            .onElements("img")
            .allowAttributes("colspan", "rowspan").matching(java.util.regex.Pattern.compile("[0-9]{1,2}"))
            .onElements("td", "th")
            .allowAttributes("class").matching(java.util.regex.Pattern.compile("[A-Za-z0-9 _-]{1,80}"))
            .globally()
            .requireRelNofollowOnLinks()
            .toFactory();

    /** Returns the sanitised HTML; null stays null. */
    public String sanitize(String html) {
        return html == null ? null : POLICY.sanitize(html);
    }

    private static String imageSrcOrNull(String value) {
        return value != null && CmsUrls.isMediaUrl(value.trim()) ? value.trim() : null;
    }
}
