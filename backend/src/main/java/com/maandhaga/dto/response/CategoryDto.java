package com.maandhaga.dto.response;

import java.util.List;

/** Category as returned by the public tree (active only, nested) and the admin list (flat, children empty). */
public record CategoryDto(
        Long id,
        String name,
        String slug,
        Long parentId,
        String imageUrl,
        String description,
        int sortOrder,
        boolean active,
        boolean showOnHome,
        long productCount,
        List<CategoryDto> children) {
}
