package com.maandhaga.service;

import com.maandhaga.dto.response.HomeDto;

/**
 * Builds the storefront home aggregate straight from the schema repositories (banners, homepage_sections,
 * categories, collections, testimonials) and the catalog product-card queries. It does not use the CMS services.
 */
public interface HomeService {

    HomeDto home();
}
