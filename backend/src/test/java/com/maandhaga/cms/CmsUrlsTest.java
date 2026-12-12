package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.maandhaga.service.cms.CmsUrls;

/** The URL rules shared by banners, menus, settings and page images. */
class CmsUrlsTest {

    @ParameterizedTest
    @ValueSource(strings = {"/media/products/abc.webp", "/placeholders/hero-1.svg", "/media/a/b/c.png",
            "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg", "https://cdn.example.com/x.png?w=100"})
    void validMediaUrls(String url) {
        assertThat(CmsUrls.isMediaUrl(url)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "javascript:alert(1)", "data:image/png;base64,AAAA", "http://example.com/x.png",
            "//evil.example/x.png", "/shop", "/media/../etc/passwd", "/media//x.png", "/media\\x.png",
            "ftp://example.com/x.png", "https://", "https:///x", "/media/a b.png", "/placeholders/x\u0000.png",
            "media/x.png"})
    void invalidMediaUrls(String url) {
        assertThat(CmsUrls.isMediaUrl(url)).as(url).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/shop", "/shop?category=kurtis&sort=newest", "/pages/about#top", "https://example.com/a",
            "mailto:care@example.com", "tel:+910000000000", "#"})
    void validLinkUrls(String url) {
        assertThat(CmsUrls.isLinkUrl(url)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//evil.example",
            "http://example.com", "shop", "/a/../b", "mailto:", "tel:", "vbscript:x", "/x\ty"})
    void invalidLinkUrls(String url) {
        assertThat(CmsUrls.isLinkUrl(url)).as(url).isFalse();
    }

    @org.junit.jupiter.api.Test
    void nullIsNeitherValid() {
        assertThat(CmsUrls.isMediaUrl(null)).isFalse();
        assertThat(CmsUrls.isLinkUrl(null)).isFalse();
    }
}
