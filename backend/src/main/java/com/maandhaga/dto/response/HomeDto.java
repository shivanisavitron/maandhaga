package com.maandhaga.dto.response;

import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Home page aggregate. {@code sections} are the visible homepage_sections in configured order; the shape of each
 * section's {@code data} depends on its {@code key} (see docs/api/catalog.md).
 */
public record HomeDto(
        List<BannerDto> heroBanners,
        List<BannerDto> festiveBanners,
        List<BannerDto> promoBanners,
        List<Section> sections) {

    public record Section(String key, String title, String subtitle, int sortOrder, JsonNode config, Object data) {
    }

    public record BannerDto(
            Long id,
            String placement,
            String title,
            String subtitle,
            String cta1Label,
            String cta1Url,
            String cta2Label,
            String cta2Url,
            String imageUrl,
            String mobileImageUrl,
            String textPosition) {
    }

    public record CollectionDto(
            Long id,
            String name,
            String slug,
            String description,
            String imageUrl,
            List<ProductCardDto> products) {
    }

    public record TestimonialDto(
            Long id,
            String customerName,
            String location,
            String quote,
            int rating,
            String avatarUrl) {
    }

    /** Data of the festive section. */
    public record FestiveData(List<BannerDto> banners, List<ProductCardDto> products) {
    }
}
