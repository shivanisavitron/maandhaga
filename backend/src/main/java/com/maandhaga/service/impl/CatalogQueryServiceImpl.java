package com.maandhaga.service.impl;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ProductSearchCriteria;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductSuggestionDto;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.CatalogQueryService;
import com.maandhaga.service.spec.ProductSpecifications;

@Service
@Transactional(readOnly = true)
public class CatalogQueryServiceImpl implements CatalogQueryService {

    public static final int MAX_PAGE_SIZE = 100;
    public static final int DEFAULT_PAGE_SIZE = 12;
    private static final int MAX_QUERY_LENGTH = 100;
    private static final int MAX_TOKENS = 6;
    private static final int FULLTEXT_CANDIDATES = 200;

    private static final Sort NEWEST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
    private static final Sort POPULAR = Sort.by(Sort.Order.desc("soldCount"), Sort.Order.desc("id"));

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ProductImageRepository imageRepository;
    private final ProductVariantRepository variantRepository;
    private final InventoryRepository inventoryRepository;
    private final CatalogMapper mapper;

    public CatalogQueryServiceImpl(ProductRepository productRepository, CategoryRepository categoryRepository,
            ProductImageRepository imageRepository, ProductVariantRepository variantRepository,
            InventoryRepository inventoryRepository, CatalogMapper mapper) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.imageRepository = imageRepository;
        this.variantRepository = variantRepository;
        this.inventoryRepository = inventoryRepository;
        this.mapper = mapper;
    }

    // ---- listing ---------------------------------------------------------------------------------------

    @Override
    public PageResponse<ProductCardDto> search(ProductSearchCriteria c) {
        int page = Math.max(0, c.page());
        int limit = c.limit() <= 0 ? DEFAULT_PAGE_SIZE : Math.min(c.limit(), MAX_PAGE_SIZE);
        String q = normalizeQuery(c.q());
        boolean hasText = q != null;

        Specification<Product> spec = ProductSpecifications.hasStatus(ProductStatus.ACTIVE);
        if (c.category() != null && !c.category().isBlank()) {
            Set<Long> ids = categoryAndDescendantIds(c.category().trim());
            if (ids.isEmpty()) {
                return PageResponse.empty(page, limit);
            }
            spec = spec.and(ProductSpecifications.categoryIn(ids));
        }
        if (c.minPrice() != null || c.maxPrice() != null) {
            if (c.minPrice() != null && c.maxPrice() != null && c.minPrice().compareTo(c.maxPrice()) > 0) {
                throw new BadRequestException("INVALID_PRICE_RANGE", "minPrice must not exceed maxPrice");
            }
            spec = spec.and(ProductSpecifications.priceBetween(c.minPrice(), c.maxPrice()));
        }
        boolean inStock = Boolean.TRUE.equals(c.inStock());
        spec = spec.and(ProductSpecifications.hasVariant(c.sizes(), c.colors(), inStock));

        Sort sort;
        boolean ranked = false;
        String sortKey = c.sort() == null ? null : c.sort().trim().toLowerCase(Locale.ROOT);
        if (sortKey == null || sortKey.isEmpty()) {
            if (hasText) {
                ranked = true;
                sort = Sort.unsorted();
            } else {
                sort = NEWEST;
            }
        } else {
            sort = switch (sortKey) {
                case "newest" -> NEWEST;
                case "price_asc" -> Sort.by(Sort.Order.asc("salePrice"), Sort.Order.desc("id"));
                case "price_desc" -> Sort.by(Sort.Order.desc("salePrice"), Sort.Order.desc("id"));
                case "popular" -> POPULAR;
                default -> throw new BadRequestException("INVALID_SORT",
                        "sort must be one of newest, price_asc, price_desc, popular");
            };
        }
        if (hasText) {
            List<String> tokens = tokens(q);
            Set<Long> fullText = ranked ? fullTextIds(q) : Set.of();
            spec = spec.and(ProductSpecifications.textSearch(q.toLowerCase(Locale.ROOT), tokens, fullText, ranked));
        }

        Page<Product> result = productRepository.findAll(spec, PageRequest.of(page, limit, sort));
        return PageResponse.of(toCards(result.getContent()), result.getNumber(), result.getSize(),
                result.getTotalElements());
    }

    @Override
    public List<ProductCardDto> newArrivals(int limit) {
        int n = clamp(limit);
        Specification<Product> active = ProductSpecifications.hasStatus(ProductStatus.ACTIVE);
        List<Product> picked = new ArrayList<>(productRepository
                .findAll(active.and(ProductSpecifications.flag("newArrival")), PageRequest.of(0, n, NEWEST))
                .getContent());
        if (picked.size() < n) {
            Set<Long> have = picked.stream().map(Product::getId).collect(Collectors.toSet());
            picked.addAll(productRepository.findAll(active.and(ProductSpecifications.idNotIn(have)),
                    PageRequest.of(0, n - picked.size(), NEWEST)).getContent());
        }
        return toCards(picked);
    }

    @Override
    public List<ProductCardDto> newest(int limit) {
        return toCards(productRepository.findAll(ProductSpecifications.hasStatus(ProductStatus.ACTIVE),
                PageRequest.of(0, clamp(limit), NEWEST)).getContent());
    }

    @Override
    public List<ProductCardDto> bestSellers(int limit) {
        Specification<Product> spec = ProductSpecifications.hasStatus(ProductStatus.ACTIVE)
                .and(ProductSpecifications.soldAtLeast(1));
        return toCards(productRepository.findAll(spec, PageRequest.of(0, clamp(limit), POPULAR)).getContent());
    }

    @Override
    public List<ProductCardDto> festive(int limit) {
        Specification<Product> spec = ProductSpecifications.hasStatus(ProductStatus.ACTIVE)
                .and(ProductSpecifications.flag("festive"));
        return toCards(productRepository.findAll(spec, PageRequest.of(0, clamp(limit), POPULAR)).getContent());
    }

    @Override
    public List<ProductCardDto> related(Long productId, Long categoryId, int limit) {
        int n = clamp(limit);
        Specification<Product> base = ProductSpecifications.hasStatus(ProductStatus.ACTIVE)
                .and(ProductSpecifications.idNot(productId));
        List<Product> picked = new ArrayList<>(productRepository
                .findAll(base.and(ProductSpecifications.categoryIn(Set.of(categoryId))), PageRequest.of(0, n, POPULAR))
                .getContent());
        if (picked.size() < n) {
            Set<Long> exclude = picked.stream().map(Product::getId).collect(Collectors.toCollection(HashSet::new));
            picked.addAll(productRepository.findAll(base.and(ProductSpecifications.idNotIn(exclude)),
                    PageRequest.of(0, n - picked.size(), POPULAR)).getContent());
        }
        return toCards(picked);
    }

    @Override
    public List<ProductSuggestionDto> suggest(String q, int limit) {
        String query = normalizeQuery(q);
        if (query == null || query.length() < 2) {
            return List.of();
        }
        List<Product> products = productRepository.suggestByName(ProductStatus.ACTIVE,
                ProductSpecifications.likePattern(query), PageRequest.of(0, clamp(limit)));
        if (products.isEmpty()) {
            return List.of();
        }
        List<ProductCardDto> cards = toCards(products);
        return cards.stream()
                .map(card -> new ProductSuggestionDto(card.name(), card.slug(), card.imageUrl(), card.price(),
                        card.categoryName()))
                .toList();
    }

    // ---- card building ---------------------------------------------------------------------------------

    @Override
    public List<ProductCardDto> toCards(Collection<Product> products) {
        List<Product> active = products.stream().filter(p -> p.getStatus() == ProductStatus.ACTIVE).toList();
        if (active.isEmpty()) {
            return List.of();
        }
        List<Long> productIds = active.stream().map(Product::getId).toList();
        Map<Long, List<ProductImage>> images = imageRepository.findByProductIds(productIds).stream()
                .collect(Collectors.groupingBy(i -> i.getProduct().getId()));
        List<ProductVariant> variants = variantRepository.findByProductIdIn(productIds);
        Map<Long, List<ProductVariant>> variantsByProduct = variants.stream()
                .collect(Collectors.groupingBy(v -> v.getProduct().getId()));
        Map<Long, Integer> available = new HashMap<>();
        if (!variants.isEmpty()) {
            for (Inventory inv : inventoryRepository
                    .findByVariantIdIn(variants.stream().map(ProductVariant::getId).toList())) {
                available.put(inv.getVariant().getId(), Math.max(0, inv.available()));
            }
        }
        Set<Long> categoryIds = active.stream().map(p -> p.getCategory().getId())
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, Category> categories = categoryRepository.findAllById(categoryIds).stream()
                .collect(Collectors.toMap(Category::getId, c -> c));
        List<ProductCardDto> cards = new ArrayList<>(active.size());
        for (Product p : active) {
            Category cat = categories.get(p.getCategory().getId());
            cards.add(mapper.toCard(p, cat == null ? null : cat.getName(), cat == null ? null : cat.getSlug(),
                    images.getOrDefault(p.getId(), List.of()), variantsByProduct.getOrDefault(p.getId(), List.of()),
                    available));
        }
        return cards;
    }

    // ---- helpers ---------------------------------------------------------------------------------------

    /** The category with the slug plus all its active descendants; empty when the slug is unknown. */
    private Set<Long> categoryAndDescendantIds(String slug) {
        List<Category> all = categoryRepository.findByActiveTrueOrderBySortOrderAscNameAsc();
        Category root = all.stream().filter(c -> c.getSlug().equalsIgnoreCase(slug)).findFirst().orElse(null);
        if (root == null) {
            return Set.of();
        }
        Map<Long, List<Long>> children = new HashMap<>();
        for (Category c : all) {
            if (c.getParent() != null) {
                children.computeIfAbsent(c.getParent().getId(), k -> new ArrayList<>()).add(c.getId());
            }
        }
        Set<Long> result = new LinkedHashSet<>();
        Deque<Long> queue = new ArrayDeque<>();
        queue.add(root.getId());
        while (!queue.isEmpty()) {
            Long id = queue.poll();
            if (result.add(id)) {
                queue.addAll(children.getOrDefault(id, List.of()));
            }
        }
        return result;
    }

    private Set<Long> fullTextIds(String q) {
        if (q.length() < 3 || !q.matches("[\\p{L}\\p{N} ]+")) {
            return Set.of();
        }
        return new HashSet<>(productRepository.searchFullTextIds(q, PageRequest.of(0, FULLTEXT_CANDIDATES))
                .getContent());
    }

    private static String normalizeQuery(String q) {
        if (q == null) {
            return null;
        }
        String s = q.trim().replaceAll("\\s+", " ");
        if (s.isEmpty()) {
            return null;
        }
        return s.length() > MAX_QUERY_LENGTH ? s.substring(0, MAX_QUERY_LENGTH) : s;
    }

    private static List<String> tokens(String q) {
        List<String> tokens = new ArrayList<>();
        for (String t : q.toLowerCase(Locale.ROOT).split(" ")) {
            if (!t.isBlank() && tokens.size() < MAX_TOKENS) {
                tokens.add(t);
            }
        }
        return tokens;
    }

    private static int clamp(int limit) {
        return Math.max(1, Math.min(limit, MAX_PAGE_SIZE));
    }
}
