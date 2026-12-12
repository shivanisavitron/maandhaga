package com.maandhaga.service.impl;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.dto.response.CategoryDto;
import com.maandhaga.dto.response.HomeDto;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.entity.Banner;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.CollectionProduct;
import com.maandhaga.entity.HomepageSection;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductCollection;
import com.maandhaga.entity.Testimonial;
import com.maandhaga.entity.enums.BannerPlacement;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.BannerRepository;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.CollectionProductRepository;
import com.maandhaga.repository.HomepageSectionRepository;
import com.maandhaga.repository.ProductCollectionRepository;
import com.maandhaga.repository.TestimonialRepository;
import com.maandhaga.service.CatalogQueryService;
import com.maandhaga.service.HomeService;

@Service
@Transactional(readOnly = true)
public class HomeServiceImpl implements HomeService {

    private static final Logger log = LoggerFactory.getLogger(HomeServiceImpl.class);
    private static final int DEFAULT_LIMIT = 8;
    private static final int MAX_LIMIT = 24;
    private static final int COLLECTION_PRODUCTS = 8;

    private final BannerRepository bannerRepository;
    private final HomepageSectionRepository sectionRepository;
    private final CategoryRepository categoryRepository;
    private final ProductCollectionRepository collectionRepository;
    private final CollectionProductRepository collectionProductRepository;
    private final TestimonialRepository testimonialRepository;
    private final CatalogLookupRepository lookupRepository;
    private final CatalogQueryService queryService;
    private final CatalogMapper mapper;
    private final ObjectMapper objectMapper;

    public HomeServiceImpl(BannerRepository bannerRepository, HomepageSectionRepository sectionRepository,
            CategoryRepository categoryRepository, ProductCollectionRepository collectionRepository,
            CollectionProductRepository collectionProductRepository, TestimonialRepository testimonialRepository,
            CatalogLookupRepository lookupRepository, CatalogQueryService queryService, CatalogMapper mapper,
            ObjectMapper objectMapper) {
        this.bannerRepository = bannerRepository;
        this.sectionRepository = sectionRepository;
        this.categoryRepository = categoryRepository;
        this.collectionRepository = collectionRepository;
        this.collectionProductRepository = collectionProductRepository;
        this.testimonialRepository = testimonialRepository;
        this.lookupRepository = lookupRepository;
        this.queryService = queryService;
        this.mapper = mapper;
        this.objectMapper = objectMapper;
    }

    @Override
    public HomeDto home() {
        Instant now = Instant.now();
        List<HomeDto.BannerDto> hero = banners(BannerPlacement.HERO, now);
        List<HomeDto.BannerDto> festiveBanners = banners(BannerPlacement.FESTIVE, now);
        List<HomeDto.BannerDto> promo = banners(BannerPlacement.PROMO, now);

        List<HomeDto.Section> sections = new ArrayList<>();
        for (HomepageSection s : sectionRepository.findByVisibleTrueOrderBySortOrderAscIdAsc()) {
            JsonNode config = parse(s.getConfig());
            int limit = limit(config);
            Object data = switch (s.getSectionKey()) {
                case "categories" -> categories(limit);
                case "new_arrivals" -> queryService.newArrivals(limit);
                case "best_sellers" -> queryService.bestSellers(limit);
                case "collections" -> collections(limit);
                case "festive" -> new HomeDto.FestiveData(festiveBanners, queryService.festive(limit));
                case "testimonials" -> testimonials(limit);
                default -> Map.of();
            };
            sections.add(new HomeDto.Section(s.getSectionKey(), s.getTitle(), s.getSubtitle(), s.getSortOrder(),
                    config, data));
        }
        return new HomeDto(hero, festiveBanners, promo, sections);
    }

    private List<HomeDto.BannerDto> banners(BannerPlacement placement, Instant now) {
        return bannerRepository.findLive(placement, now).stream().map(this::toBanner).toList();
    }

    private HomeDto.BannerDto toBanner(Banner b) {
        return new HomeDto.BannerDto(b.getId(), b.getPlacement().name(), b.getTitle(), b.getSubtitle(),
                b.getCta1Label(), b.getCta1Url(), b.getCta2Label(), b.getCta2Url(), b.getImageUrl(),
                b.getMobileImageUrl(), b.getTextPosition().name());
    }

    private List<CategoryDto> categories(int limit) {
        List<Category> list = categoryRepository.findByActiveTrueAndShowOnHomeTrueOrderBySortOrderAscNameAsc();
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : lookupRepository.countByCategoryForStatus(ProductStatus.ACTIVE)) {
            counts.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }
        return list.stream().limit(limit)
                .map(c -> mapper.toCategory(c, counts.getOrDefault(c.getId(), 0L), List.of()))
                .toList();
    }

    private List<HomeDto.CollectionDto> collections(int limit) {
        List<HomeDto.CollectionDto> result = new ArrayList<>();
        for (ProductCollection c : collectionRepository.findByActiveTrueOrderBySortOrderAscIdAsc()) {
            if (result.size() >= limit) {
                break;
            }
            List<Product> products = collectionProductRepository
                    .findByCollectionIdOrderBySortOrderAscIdAsc(c.getId()).stream()
                    .map(CollectionProduct::getProduct)
                    .filter(p -> p.getStatus() == ProductStatus.ACTIVE)
                    .limit(COLLECTION_PRODUCTS)
                    .toList();
            List<ProductCardDto> cards = queryService.toCards(products);
            result.add(new HomeDto.CollectionDto(c.getId(), c.getName(), c.getSlug(), c.getDescription(),
                    c.getImageUrl(), cards));
        }
        return result;
    }

    private List<HomeDto.TestimonialDto> testimonials(int limit) {
        return testimonialRepository.findByActiveTrueOrderBySortOrderAscIdAsc().stream().limit(limit)
                .map(this::toTestimonial).toList();
    }

    private HomeDto.TestimonialDto toTestimonial(Testimonial t) {
        return new HomeDto.TestimonialDto(t.getId(), t.getCustomerName(), t.getLocation(), t.getQuote(),
                t.getRating(), t.getAvatarUrl());
    }

    private JsonNode parse(String json) {
        if (json == null || json.isBlank()) {
            return objectMapper.createObjectNode();
        }
        try {
            return objectMapper.readTree(json);
        } catch (Exception e) {
            log.warn("Ignoring malformed homepage section config: {}", e.getMessage());
            return objectMapper.createObjectNode();
        }
    }

    private static int limit(JsonNode config) {
        JsonNode n = config == null ? null : config.get("limit");
        if (n == null || !n.canConvertToInt()) {
            return DEFAULT_LIMIT;
        }
        return Math.max(1, Math.min(n.asInt(), MAX_LIMIT));
    }
}
