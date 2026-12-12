package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.CategoryRequest;
import com.maandhaga.dto.response.CategoryDto;

public interface CategoryService {

    /** Public tree: active categories only, nested, with product counts (ACTIVE products incl. descendants). */
    List<CategoryDto> tree();

    /** Admin: every category flat (inactive included) with the number of products directly in it. */
    List<CategoryDto> listAll();

    CategoryDto get(Long id);

    CategoryDto create(CategoryRequest request);

    CategoryDto update(Long id, CategoryRequest request);

    /** Fails with 409 CATEGORY_IN_USE when products or sub-categories still reference it. */
    void delete(Long id);
}
