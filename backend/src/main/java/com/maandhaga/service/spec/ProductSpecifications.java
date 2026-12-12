package com.maandhaga.service.spec;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

/**
 * Reusable JPA Specifications for product queries. Variant based filters use EXISTS sub-queries (never joins) so
 * pages and counts never see duplicated rows.
 */
public final class ProductSpecifications {

    private ProductSpecifications() {
    }

    public static Specification<Product> hasStatus(ProductStatus status) {
        return (root, query, cb) -> cb.equal(root.get("status"), status);
    }

    public static Specification<Product> categoryIn(Collection<Long> categoryIds) {
        return (root, query, cb) -> categoryIds.isEmpty()
                ? cb.disjunction()
                : root.get("category").get("id").in(categoryIds);
    }

    public static Specification<Product> idNot(Long id) {
        return (root, query, cb) -> cb.notEqual(root.get("id"), id);
    }

    public static Specification<Product> idNotIn(Collection<Long> ids) {
        return (root, query, cb) -> ids.isEmpty() ? cb.conjunction() : cb.not(root.get("id").in(ids));
    }

    public static Specification<Product> flag(String attribute) {
        return (root, query, cb) -> cb.isTrue(root.get(attribute));
    }

    public static Specification<Product> soldAtLeast(int min) {
        return (root, query, cb) -> cb.greaterThanOrEqualTo(root.get("soldCount"), min);
    }

    public static Specification<Product> priceBetween(BigDecimal min, BigDecimal max) {
        return (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>(2);
            if (min != null) {
                ps.add(cb.greaterThanOrEqualTo(root.<BigDecimal>get("salePrice"), min));
            }
            if (max != null) {
                ps.add(cb.lessThanOrEqualTo(root.<BigDecimal>get("salePrice"), max));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }

    /**
     * The product has at least one ACTIVE variant matching ALL given conditions: size label in {@code sizes},
     * colour name in {@code colors} (case-insensitive) and, when {@code inStock}, available stock (on hand minus
     * reserved) above zero. Null/empty conditions are ignored; when none is given the spec matches everything.
     */
    public static Specification<Product> hasVariant(List<String> sizes, List<String> colors, boolean inStock) {
        List<String> sizeKeys = lower(sizes);
        List<String> colorKeys = lower(colors);
        return (root, query, cb) -> {
            if (sizeKeys.isEmpty() && colorKeys.isEmpty() && !inStock) {
                return cb.conjunction();
            }
            Subquery<Long> sq = query.subquery(Long.class);
            List<Predicate> ps = new ArrayList<>();
            if (inStock) {
                Root<Inventory> inv = sq.from(Inventory.class);
                Join<Inventory, ProductVariant> v = inv.join("variant");
                ps.add(cb.greaterThan(cb.diff(inv.<Integer>get("onHand"), inv.<Integer>get("reserved")), 0));
                sq.select(cb.literal(1L));
                addVariantConditions(cb, root, v, sizeKeys, colorKeys, ps);
            } else {
                Root<ProductVariant> v = sq.from(ProductVariant.class);
                sq.select(cb.literal(1L));
                addVariantConditions(cb, root, v, sizeKeys, colorKeys, ps);
            }
            sq.where(ps.toArray(new Predicate[0]));
            return cb.exists(sq);
        };
    }

    private static void addVariantConditions(CriteriaBuilder cb, Root<Product> product,
            jakarta.persistence.criteria.From<?, ProductVariant> v, List<String> sizeKeys, List<String> colorKeys,
            List<Predicate> ps) {
        ps.add(cb.equal(v.get("product").get("id"), product.get("id")));
        ps.add(cb.isTrue(v.get("active")));
        if (!sizeKeys.isEmpty()) {
            ps.add(cb.lower(v.get("size").<String>get("label")).in(sizeKeys));
        }
        if (!colorKeys.isEmpty()) {
            ps.add(cb.lower(v.get("color").<String>get("name")).in(colorKeys));
        }
    }

    /** Admin search: product name, slug, sku base, or the SKU of any of its variants (pattern is lower-case). */
    public static Specification<Product> adminTextSearch(String pattern) {
        return (root, query, cb) -> {
            Subquery<Long> sq = query.subquery(Long.class);
            Root<ProductVariant> v = sq.from(ProductVariant.class);
            sq.select(cb.literal(1L)).where(
                    cb.equal(v.get("product").get("id"), root.get("id")),
                    cb.like(cb.lower(v.<String>get("sku")), pattern));
            return cb.or(
                    cb.like(cb.lower(root.<String>get("name")), pattern),
                    cb.like(cb.lower(root.<String>get("slug")), pattern),
                    cb.like(cb.lower(root.<String>get("skuBase")), pattern),
                    cb.exists(sq));
        };
    }

    /**
     * Text search: every token must occur in the name or the description (LIKE, case-insensitive, so partial words
     * and short tokens work; served by the pg_trgm GIN indexes on lower(name) / lower(description), a NULL
     * description simply does not match). When {@code ranked} is true the (non-count) query is ordered by
     * relevance: name contains the whole phrase first, then full-text hits ({@code fullTextIds}, tsvector), then
     * the rest, then best sellers.
     */
    public static Specification<Product> textSearch(String phrase, List<String> tokens, Collection<Long> fullTextIds,
            boolean ranked) {
        return (root, query, cb) -> {
            List<Predicate> perToken = new ArrayList<>(tokens.size());
            for (String token : tokens) {
                String pattern = likePattern(token);
                perToken.add(cb.or(
                        cb.like(cb.lower(root.<String>get("name")), pattern),
                        cb.like(cb.lower(root.<String>get("description")), pattern)));
            }
            if (ranked && !isCountQuery(query)) {
                Expression<Integer> rank;
                if (fullTextIds == null || fullTextIds.isEmpty()) {
                    rank = cb.<Integer>selectCase()
                            .when(cb.like(cb.lower(root.<String>get("name")), likePattern(phrase)), 0)
                            .otherwise(2);
                } else {
                    rank = cb.<Integer>selectCase()
                            .when(cb.like(cb.lower(root.<String>get("name")), likePattern(phrase)), 0)
                            .when(root.get("id").in(fullTextIds), 1)
                            .otherwise(2);
                }
                query.orderBy(cb.asc(rank), cb.desc(root.get("soldCount")), cb.desc(root.get("id")));
            }
            return cb.and(perToken.toArray(new Predicate[0]));
        };
    }

    private static boolean isCountQuery(CriteriaQuery<?> query) {
        Class<?> type = query.getResultType();
        return Long.class.equals(type) || long.class.equals(type);
    }

    /** Builds a lower-case contains pattern with LIKE wildcards escaped by backslash (the PostgreSQL default escape). */
    public static String likePattern(String raw) {
        String s = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        s = s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + s + "%";
    }

    private static List<String> lower(List<String> values) {
        if (values == null) {
            return List.of();
        }
        return values.stream()
                .filter(v -> v != null && !v.isBlank())
                .map(v -> v.trim().toLowerCase(Locale.ROOT))
                .distinct()
                .toList();
    }
}
