package com.maandhaga.repository;

import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.enums.ProductStatus;

/**
 * Read-only lookups of the catalog task that span several entities (the schema-owned repositories are not edited).
 * Declared on {@link Product} only because Spring Data needs a domain type; each query names its own entities.
 */
public interface CatalogLookupRepository extends Repository<Product, Long> {

    /** Number of products per category id (rows are [categoryId, count]) for products with the given status. */
    @Query("select p.category.id, count(p) from Product p where p.status = :status group by p.category.id")
    List<Object[]> countByCategoryForStatus(@Param("status") ProductStatus status);

    /** Number of products per category id regardless of status (admin). */
    @Query("select p.category.id, count(p) from Product p group by p.category.id")
    List<Object[]> countByCategory();

    @Query("select count(oi) from OrderItem oi where oi.product.id = :productId")
    long countOrderLinesOfProduct(@Param("productId") Long productId);

    @Query("select count(oi) from OrderItem oi where oi.variant.id = :variantId")
    long countOrderLinesOfVariant(@Param("variantId") Long variantId);

    /** Lines of the product that the user bought in an order whose status is DELIVERED, newest first. */
    @Query("select oi from OrderItem oi where oi.order.user.id = :userId and oi.product.id = :productId "
            + "and oi.order.status = com.maandhaga.entity.enums.OrderStatus.DELIVERED "
            + "order by oi.order.deliveredAt desc, oi.id desc")
    List<OrderItem> findDeliveredLines(@Param("userId") Long userId, @Param("productId") Long productId,
            Pageable pageable);

    /** Sizes used by active variants of products with the given status, in display order. */
    @Query("select s from ProductSize s where s.id in (select v.size.id from ProductVariant v "
            + "where v.active = true and v.product.status = :status) order by s.sortOrder asc, s.id asc")
    List<ProductSize> findSizesInUse(@Param("status") ProductStatus status);

    @Query("select c from ProductColor c where c.id in (select v.color.id from ProductVariant v "
            + "where v.active = true and v.product.status = :status) order by c.name asc")
    List<ProductColor> findColorsInUse(@Param("status") ProductStatus status);

    /**
     * Bulk delete of a product row; the database cascades to variants, inventory, images, wishlist and cart items,
     * reviews and collection links. A bulk statement is used because the loaded children would otherwise still
     * reference the removed entity at flush time. The persistence context is cleared afterwards.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Product p where p.id = :id")
    int deleteProductById(@Param("id") Long id);

    /** Admin inventory list. pattern is a lower-case LIKE pattern ("%" for everything). */
    @Query(value = "select i from Inventory i join fetch i.variant v join fetch v.product p join fetch v.size s "
            + "join fetch v.color c where (lower(p.name) like :pattern or lower(v.sku) like :pattern "
            + "or lower(p.skuBase) like :pattern) "
            + "and (:lowOnly = false or (i.onHand - i.reserved) <= coalesce(i.lowStockThreshold, :defaultThreshold)) "
            + "order by p.name asc, v.id asc",
            countQuery = "select count(i) from Inventory i join i.variant v join v.product p "
            + "where (lower(p.name) like :pattern or lower(v.sku) like :pattern or lower(p.skuBase) like :pattern) "
            + "and (:lowOnly = false or (i.onHand - i.reserved) <= coalesce(i.lowStockThreshold, :defaultThreshold))")
    Page<Inventory> searchInventory(@Param("pattern") String pattern, @Param("lowOnly") boolean lowOnly,
            @Param("defaultThreshold") int defaultThreshold, Pageable pageable);

    /** Inventory of one variant with variant, product, size and colour loaded. */
    @Query("select i from Inventory i join fetch i.variant v join fetch v.product join fetch v.size join fetch v.color "
            + "where v.id = :variantId")
    java.util.Optional<Inventory> findDetailedByVariantId(@Param("variantId") Long variantId);

    // ---- media usage (how many places still use a file) ----

    @Query("select count(i) from ProductImage i where i.mediaAsset.id = :assetId or i.url = :url")
    long countProductImagesUsing(@Param("assetId") Long assetId, @Param("url") String url);

    @Query("select count(c) from Category c where c.imageUrl = :url")
    long countCategoriesUsing(@Param("url") String url);

    @Query("select count(b) from Banner b where b.imageUrl = :url or b.mobileImageUrl = :url")
    long countBannersUsing(@Param("url") String url);

    @Query("select count(c) from ProductCollection c where c.imageUrl = :url")
    long countCollectionsUsing(@Param("url") String url);

    @Query("select count(t) from Testimonial t where t.avatarUrl = :url")
    long countTestimonialsUsing(@Param("url") String url);

    @Query("select count(s) from SiteSetting s where s.settingValue = :url")
    long countSettingsUsing(@Param("url") String url);
}
