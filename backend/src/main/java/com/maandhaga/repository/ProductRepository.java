package com.maandhaga.repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Product;
import com.maandhaga.entity.enums.ProductStatus;

public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {

    Optional<Product> findBySlug(String slug);

    @EntityGraph(attributePaths = "category")
    Optional<Product> findWithCategoryBySlugAndStatus(String slug, ProductStatus status);

    @EntityGraph(attributePaths = "category")
    Optional<Product> findWithCategoryById(Long id);

    boolean existsBySlug(String slug);

    boolean existsBySlugAndIdNot(String slug, Long id);

    boolean existsBySkuBase(String skuBase);

    boolean existsBySkuBaseAndIdNot(String skuBase, Long id);

    long countByCategoryId(Long categoryId);

    long countByStatus(ProductStatus status);

    List<Product> findByIdIn(Collection<Long> ids);

    Page<Product> findByStatus(ProductStatus status, Pageable pageable);

    Page<Product> findByStatusAndNewArrivalTrue(ProductStatus status, Pageable pageable);

    Page<Product> findByStatusAndFestiveTrue(ProductStatus status, Pageable pageable);

    Page<Product> findByStatusAndFeaturedTrue(ProductStatus status, Pageable pageable);

    /** Best sellers: pass a PageRequest sorted by soldCount descending. */
    Page<Product> findByStatusAndSoldCountGreaterThan(ProductStatus status, int minSold, Pageable pageable);

    /** Related products: same category, a different product. */
    Page<Product> findByCategoryIdAndStatusAndIdNot(Long categoryId, ProductStatus status, Long excludeId,
            Pageable pageable);

    /** Autosuggest by name (pattern is a pre-built lower-case LIKE pattern such as %kur%). */
    @Query("select p from Product p where p.status = :status and lower(p.name) like :pattern "
            + "order by p.soldCount desc, p.name asc")
    List<Product> suggestByName(@Param("status") ProductStatus status, @Param("pattern") String pattern,
            Pageable pageable);

    /**
     * Full-text search over name and description for ACTIVE products (PostgreSQL: generated
     * {@code products.search_vector} tsvector with the 'simple' configuration + GIN index, all words must match).
     * {@code websearch_to_tsquery} never raises a syntax error for user input. Returns ids by relevance
     * ({@code ts_rank}); load entities with {@link #findByIdIn(Collection)}. Used only to rank results: the
     * candidate set itself comes from the case-insensitive LIKE specification (partial words work there).
     */
    @Query(value = "select p.id from products p where p.status = 'ACTIVE' "
            + "and p.search_vector @@ websearch_to_tsquery('simple', :q) "
            + "order by ts_rank(p.search_vector, websearch_to_tsquery('simple', :q)) desc, p.id desc",
            countQuery = "select count(*) from products p where p.status = 'ACTIVE' "
            + "and p.search_vector @@ websearch_to_tsquery('simple', :q)",
            nativeQuery = true)
    Page<Long> searchFullTextIds(@Param("q") String q, Pageable pageable);

    @Query("select min(p.salePrice) from Product p where p.status = :status")
    BigDecimal minSalePrice(@Param("status") ProductStatus status);

    @Query("select max(p.salePrice) from Product p where p.status = :status")
    BigDecimal maxSalePrice(@Param("status") ProductStatus status);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Product p set p.soldCount = p.soldCount + :qty where p.id = :id")
    int incrementSoldCount(@Param("id") Long id, @Param("qty") int qty);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Product p set p.soldCount = case when p.soldCount >= :qty then p.soldCount - :qty else 0 end "
            + "where p.id = :id")
    int decrementSoldCount(@Param("id") Long id, @Param("qty") int qty);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Product p set p.avgRating = :avg, p.reviewCount = :count where p.id = :id")
    int updateRatingStats(@Param("id") Long id, @Param("avg") BigDecimal avg, @Param("count") int count);
}
