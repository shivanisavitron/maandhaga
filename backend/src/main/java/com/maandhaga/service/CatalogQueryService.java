package com.maandhaga.service;

import java.util.Collection;
import java.util.List;

import com.maandhaga.dto.request.ProductSearchCriteria;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductSuggestionDto;
import com.maandhaga.entity.Product;

/**
 * Product-card queries shared by the product listing, the home aggregate and related products. Cards are built
 * with a fixed number of queries (page, categories, images, variants, inventory), never per product. Only ACTIVE
 * products are ever returned.
 */
public interface CatalogQueryService {

    /** Filtered, sorted, paged listing (see {@link ProductSearchCriteria}). */
    PageResponse<ProductCardDto> search(ProductSearchCriteria criteria);

    /** Products flagged as new arrivals, newest first, topped up with the newest products up to {@code limit}. */
    List<ProductCardDto> newArrivals(int limit);

    List<ProductCardDto> newest(int limit);

    /** Best sellers: highest sold_count first (products that sold at least one unit). */
    List<ProductCardDto> bestSellers(int limit);

    /** Products flagged as festive. */
    List<ProductCardDto> festive(int limit);

    /** Same-category products first (best selling), topped up with other popular products. */
    List<ProductCardDto> related(Long productId, Long categoryId, int limit);

    /** Cards for the given products, keeping their order, skipping the ones that are not ACTIVE. */
    List<ProductCardDto> toCards(Collection<Product> products);

    List<ProductSuggestionDto> suggest(String q, int limit);
}
