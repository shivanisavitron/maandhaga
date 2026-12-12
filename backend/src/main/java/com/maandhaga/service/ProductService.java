package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.ProductSearchCriteria;
import com.maandhaga.dto.response.FilterOptionsDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductDetailDto;
import com.maandhaga.dto.response.ProductSuggestionDto;

/** Public (storefront) product reads. Only ACTIVE products are visible. */
public interface ProductService {

    PageResponse<ProductCardDto> list(ProductSearchCriteria criteria);

    /** Full detail by slug; 404 for unknown, DRAFT or ARCHIVED products. */
    ProductDetailDto getBySlug(String slug);

    List<ProductCardDto> related(String slug, int limit);

    List<ProductSuggestionDto> suggest(String q);

    FilterOptionsDto filterOptions();
}
