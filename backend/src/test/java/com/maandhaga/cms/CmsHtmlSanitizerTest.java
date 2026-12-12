package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.maandhaga.service.cms.HtmlSanitizer;

/** Pure unit test of the allow-list HTML policy. */
class CmsHtmlSanitizerTest {

    private final HtmlSanitizer sanitizer = new HtmlSanitizer();

    @Test
    void scriptTagsAreRemovedWithTheirContent() {
        String out = sanitizer.sanitize("<p>a</p><script>alert(1)</script><p>b</p>");
        assertThat(out).isEqualTo("<p>a</p><p>b</p>");
        assertThat(sanitizer.sanitize("<SCRIPT SRC=//evil.example/x.js></SCRIPT>hello")).isEqualTo("hello");
        assertThat(sanitizer.sanitize("<scr<script>ipt>alert(1)</scr</script>ipt>")).doesNotContain("<script");
    }

    @Test
    void eventHandlerAttributesAreStripped() {
        String out = sanitizer.sanitize("<p onclick=\"x()\" onmouseover=\"y()\">hi</p>"
                + "<img src=\"/media/a.png\" onerror=\"z()\" alt=\"pic\">"
                + "<a href=\"/shop\" onfocus=\"q()\">shop</a>");
        assertThat(out.toLowerCase()).doesNotContain("onclick").doesNotContain("onmouseover")
                .doesNotContain("onerror").doesNotContain("onfocus");
        assertThat(out).contains("<p>hi</p>").contains("src=\"/media/a.png\"").contains("alt=\"pic\"")
                .contains("href=\"/shop\"");
    }

    @Test
    void dangerousUrlSchemesAreDropped() {
        assertThat(sanitizer.sanitize("<a href=\"javascript:alert(1)\">x</a>").toLowerCase())
                .doesNotContain("javascript:");
        assertThat(sanitizer.sanitize("<a href=\"JaVaScRiPt:alert(1)\">x</a>").toLowerCase())
                .doesNotContain("javascript");
        assertThat(sanitizer.sanitize("<a href=\"data:text/html;base64,PHNjcmlwdD4=\">x</a>")).doesNotContain("data:");
        assertThat(sanitizer.sanitize("<img src=\"javascript:alert(1)\">")).doesNotContain("javascript");
        assertThat(sanitizer.sanitize("<img src=\"data:image/svg+xml;base64,AAAA\">")).doesNotContain("data:");
    }

    @Test
    void imageSourcesFollowTheMediaRules() {
        assertThat(sanitizer.sanitize("<img src=\"https://res.cloudinary.com/demo/a.jpg\" alt=\"a\">"))
                .contains("src=\"https://res.cloudinary.com/demo/a.jpg\"");
        assertThat(sanitizer.sanitize("<img src=\"/placeholders/hero-1.svg\">")).contains("/placeholders/hero-1.svg");
        // an arbitrary site path or insecure URL is not an allowed image source
        assertThat(sanitizer.sanitize("<img src=\"/admin/secret\">")).doesNotContain("src=");
        assertThat(sanitizer.sanitize("<img src=\"http://tracker.example/p.gif\">")).doesNotContain("src=");
    }

    @Test
    void forbiddenElementsAndStyleAttributesAreRemoved() {
        String out = sanitizer.sanitize("<iframe src=\"https://e.example\"></iframe><form action=\"/x\">"
                + "<input name=\"a\"></form><object data=\"x\"></object><style>p{}</style>"
                + "<p style=\"color:red\">t</p><svg onload=\"x()\"></svg>");
        assertThat(out.toLowerCase()).doesNotContain("<iframe").doesNotContain("<form").doesNotContain("<input")
                .doesNotContain("<object").doesNotContain("<style").doesNotContain("style=").doesNotContain("<svg");
        assertThat(out).contains("<p>t</p>");
    }

    @Test
    void editorialMarkupSurvivesAndLinksGetNofollow() {
        String html = "<h1>T</h1><h2>S</h2><ul><li>a</li></ul><ol><li>b</li></ol><blockquote>q</blockquote>"
                + "<table><thead><tr><th>h</th></tr></thead><tbody><tr><td colspan=\"2\">c</td></tr></tbody></table>"
                + "<p><em>e</em> <b>b</b> <u>u</u><br></p>";
        String out = sanitizer.sanitize(html);
        assertThat(out).contains("<h1>T</h1>").contains("<ul><li>a</li></ul>").contains("<blockquote>q</blockquote>")
                .contains("<th>h</th>").contains("colspan=\"2\"").contains("<em>e</em>");
        assertThat(sanitizer.sanitize("<a href=\"https://example.com\">x</a>")).contains("rel=\"nofollow\"")
                .contains("href=\"https://example.com\"");
        assertThat(sanitizer.sanitize("<a href=\"mailto:care@example.com\">m</a>")).contains("mailto:care&#64;example.com"); // @ is entity-encoded, still a valid mailto link
    }

    @Test
    void nullStaysNullAndBlankStaysBlank() {
        assertThat(sanitizer.sanitize(null)).isNull();
        assertThat(sanitizer.sanitize("")).isEmpty();
    }
}
