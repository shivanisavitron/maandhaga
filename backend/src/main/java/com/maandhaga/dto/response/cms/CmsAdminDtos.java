package com.maandhaga.dto.response.cms;

import java.time.Instant;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Banner;
import com.maandhaga.entity.CmsPage;
import com.maandhaga.entity.HomepageSection;
import com.maandhaga.entity.MenuItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductCollection;
import com.maandhaga.entity.Testimonial;

/** Response DTOs of the SUPER_ADMIN content editors (never the JPA entities). */
public final class CmsAdminDtos {

    private CmsAdminDtos() {
    }

    /** {@code live} = active and inside its optional start/end window right now. */
    public record BannerDto(Long id, String placement, String title, String subtitle, String cta1Label,
            String cta1Url, String cta2Label, String cta2Url, String imageUrl, String mobileImageUrl,
            String textPosition, int sortOrder, boolean active, Instant startsAt, Instant endsAt, boolean live,
            Instant createdAt, Instant updatedAt) {

        public static BannerDto from(Banner b, Instant now) {
            boolean live = b.isActive() && (b.getStartsAt() == null || !b.getStartsAt().isAfter(now))
                    && (b.getEndsAt() == null || !b.getEndsAt().isBefore(now));
            return new BannerDto(b.getId(), b.getPlacement().name(), b.getTitle(), b.getSubtitle(),
                    b.getCta1Label(), b.getCta1Url(), b.getCta2Label(), b.getCta2Url(), b.getImageUrl(),
                    b.getMobileImageUrl(), b.getTextPosition().name(), b.getSortOrder(), b.isActive(),
                    b.getStartsAt(), b.getEndsAt(), live, b.getCreatedAt(), b.getUpdatedAt());
        }
    }

    public record SectionDto(Long id, String sectionKey, String title, String subtitle, int sortOrder,
            boolean visible, JsonNode config, Instant updatedAt) {

        public static SectionDto from(HomepageSection s, JsonNode config) {
            return new SectionDto(s.getId(), s.getSectionKey(), s.getTitle(), s.getSubtitle(), s.getSortOrder(),
                    s.isVisible(), config, s.getUpdatedAt());
        }
    }

    public record CollectionDto(Long id, String name, String slug, String description, String imageUrl,
            int sortOrder, boolean active, long productCount, Instant createdAt, Instant updatedAt) {

        public static CollectionDto from(ProductCollection c, long productCount) {
            return new CollectionDto(c.getId(), c.getName(), c.getSlug(), c.getDescription(), c.getImageUrl(),
                    c.getSortOrder(), c.isActive(), productCount, c.getCreatedAt(), c.getUpdatedAt());
        }
    }

    public record CollectionProductDto(Long productId, String name, String slug, String status, int sortOrder) {

        public static CollectionProductDto from(Product p, int sortOrder) {
            return new CollectionProductDto(p.getId(), p.getName(), p.getSlug(), p.getStatus().name(), sortOrder);
        }
    }

    public record TestimonialDto(Long id, String customerName, String location, String quote, int rating,
            String avatarUrl, int sortOrder, boolean active, Instant createdAt, Instant updatedAt) {

        public static TestimonialDto from(Testimonial t) {
            return new TestimonialDto(t.getId(), t.getCustomerName(), t.getLocation(), t.getQuote(), t.getRating(),
                    t.getAvatarUrl(), t.getSortOrder(), t.isActive(), t.getCreatedAt(), t.getUpdatedAt());
        }
    }

    public record PageDto(Long id, String slug, String title, String bodyHtml, String seoTitle,
            String seoDescription, boolean published, Instant createdAt, Instant updatedAt) {

        public static PageDto from(CmsPage p) {
            return new PageDto(p.getId(), p.getSlug(), p.getTitle(), p.getBodyHtml(), p.getSeoTitle(),
                    p.getSeoDescription(), p.isPublished(), p.getCreatedAt(), p.getUpdatedAt());
        }
    }

    public record MenuItemDto(Long id, String menu, String label, String url, int sortOrder, boolean active,
            boolean openInNewTab, Instant updatedAt) {

        public static MenuItemDto from(MenuItem m) {
            return new MenuItemDto(m.getId(), m.getMenu().name(), m.getLabel(), m.getUrl(), m.getSortOrder(),
                    m.isActive(), m.isOpenInNewTab(), m.getUpdatedAt());
        }
    }
}
