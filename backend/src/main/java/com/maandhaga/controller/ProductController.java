package com.maandhaga.controller;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ProductSearchCriteria;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.FilterOptionsDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.ProductDetailDto;
import com.maandhaga.dto.response.ProductSuggestionDto;
import com.maandhaga.service.ProductService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/products")
@Tag(name = "Catalog - products", description = "Public product listing, detail, search and suggestions")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    @Operation(summary = "List ACTIVE products with filters, sorting and pagination",
            description = "size is the SIZE LABEL filter (e.g. size=M or size=M,L); the page size parameter of this "
                    + "endpoint is limit (default 12, max 100). sort: newest | price_asc | price_desc | popular; "
                    + "without sort, results are ordered by relevance when q is given, otherwise newest.")
    public ApiResponse<PageResponse<ProductCardDto>> list(
            @Parameter(description = "Search text (name/description)") @RequestParam(required = false) String q,
            @Parameter(description = "Category slug (includes sub-categories)") @RequestParam(required = false) String category,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @Parameter(description = "Size label(s), repeatable or comma separated") @RequestParam(required = false) List<String> size,
            @Parameter(description = "Colour name(s), repeatable or comma separated") @RequestParam(required = false) List<String> color,
            @RequestParam(required = false) Boolean inStock,
            @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Page size, 1-100") @RequestParam(defaultValue = "12") int limit) {
        return ApiResponse.ok(productService.list(
                new ProductSearchCriteria(q, category, minPrice, maxPrice, size, color, inStock, sort, page, limit)));
    }

    @GetMapping("/filters")
    @Operation(summary = "Filter options (sizes, colours, price range) of the ACTIVE catalog")
    public ApiResponse<FilterOptionsDto> filters() {
        return ApiResponse.ok(productService.filterOptions());
    }

    @GetMapping("/suggest")
    @Operation(summary = "Autosuggest product names (min 2 characters, max 8 results)")
    public ApiResponse<List<ProductSuggestionDto>> suggest(@RequestParam(name = "q", required = false) String q) {
        return ApiResponse.ok(productService.suggest(q));
    }

    @GetMapping("/{slug}")
    @Operation(summary = "Product detail by slug")
    public ApiResponse<ProductDetailDto> detail(@PathVariable String slug) {
        return ApiResponse.ok(productService.getBySlug(slug));
    }

    @GetMapping("/{slug}/related")
    @Operation(summary = "Related products (same category first, topped up with popular products)")
    public ApiResponse<List<ProductCardDto>> related(@PathVariable String slug,
            @RequestParam(defaultValue = "8") int limit) {
        return ApiResponse.ok(productService.related(slug, limit));
    }
}
