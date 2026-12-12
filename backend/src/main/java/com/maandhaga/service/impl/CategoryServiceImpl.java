package com.maandhaga.service.impl;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.CategoryRequest;
import com.maandhaga.dto.response.CategoryDto;
import com.maandhaga.entity.Category;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CatalogLookupRepository;
import com.maandhaga.repository.CategoryRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.service.CategoryService;
import com.maandhaga.util.SlugUtil;

@Service
public class CategoryServiceImpl implements CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final CatalogLookupRepository lookupRepository;
    private final CatalogMapper mapper;

    public CategoryServiceImpl(CategoryRepository categoryRepository, ProductRepository productRepository,
            CatalogLookupRepository lookupRepository, CatalogMapper mapper) {
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
        this.lookupRepository = lookupRepository;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryDto> tree() {
        List<Category> active = categoryRepository.findByActiveTrueOrderBySortOrderAscNameAsc();
        Map<Long, Long> direct = counts(lookupRepository.countByCategoryForStatus(ProductStatus.ACTIVE));
        Map<Long, List<Category>> byParent = new HashMap<>();
        List<Category> roots = new ArrayList<>();
        for (Category c : active) {
            if (c.getParent() == null) {
                roots.add(c);
            } else {
                byParent.computeIfAbsent(c.getParent().getId(), k -> new ArrayList<>()).add(c);
            }
        }
        return roots.stream().map(r -> node(r, byParent, direct)).toList();
    }

    private CategoryDto node(Category c, Map<Long, List<Category>> byParent, Map<Long, Long> direct) {
        List<CategoryDto> children = byParent.getOrDefault(c.getId(), List.of()).stream()
                .map(ch -> node(ch, byParent, direct)).toList();
        long total = direct.getOrDefault(c.getId(), 0L) + children.stream().mapToLong(CategoryDto::productCount).sum();
        return mapper.toCategory(c, total, children);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryDto> listAll() {
        Map<Long, Long> direct = counts(lookupRepository.countByCategory());
        return categoryRepository.findAllByOrderBySortOrderAscNameAsc().stream()
                .map(c -> mapper.toCategory(c, direct.getOrDefault(c.getId(), 0L), List.of()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public CategoryDto get(Long id) {
        Category c = find(id);
        return mapper.toCategory(c, productRepository.countByCategoryId(id), List.of());
    }

    @Override
    @Transactional
    public CategoryDto create(CategoryRequest r) {
        Category c = new Category();
        apply(c, r, true);
        c = categoryRepository.save(c);
        return mapper.toCategory(c, 0, List.of());
    }

    @Override
    @Transactional
    public CategoryDto update(Long id, CategoryRequest r) {
        Category c = find(id);
        apply(c, r, false);
        c = categoryRepository.save(c);
        return mapper.toCategory(c, productRepository.countByCategoryId(id), List.of());
    }

    @Override
    @Transactional
    public void delete(Long id) {
        Category c = find(id);
        if (productRepository.countByCategoryId(id) > 0) {
            throw new ConflictException("CATEGORY_IN_USE", "The category still has products; move or delete them first");
        }
        if (categoryRepository.existsByParentId(id)) {
            throw new ConflictException("CATEGORY_IN_USE", "The category still has sub-categories");
        }
        categoryRepository.delete(c);
    }

    private void apply(Category c, CategoryRequest r, boolean creating) {
        String name = r.name().trim();
        String slug = r.slug() == null || r.slug().isBlank() ? null : SlugUtil.slugify(r.slug());
        if (slug == null) {
            slug = creating ? SlugUtil.uniqueSlug(name, categoryRepository::existsBySlug) : c.getSlug();
        } else if (creating ? categoryRepository.existsBySlug(slug)
                : categoryRepository.existsBySlugAndIdNot(slug, c.getId())) {
            throw new ConflictException("SLUG_TAKEN", "Another category already uses the slug '" + slug + "'");
        }
        Category parent = null;
        if (r.parentId() != null) {
            parent = find(r.parentId());
            if (!creating) {
                assertNoCycle(c, parent);
            }
        }
        c.setName(name);
        c.setSlug(slug);
        c.setParent(parent);
        c.setImageUrl(blankToNull(r.imageUrl()));
        c.setDescription(blankToNull(r.description()));
        if (r.sortOrder() != null) {
            c.setSortOrder(r.sortOrder());
        }
        if (r.active() != null) {
            c.setActive(r.active());
        }
        if (r.showOnHome() != null) {
            c.setShowOnHome(r.showOnHome());
        }
    }

    private void assertNoCycle(Category category, Category newParent) {
        Category cursor = newParent;
        int guard = 0;
        while (cursor != null && guard++ < 100) {
            if (cursor.getId().equals(category.getId())) {
                throw new BadRequestException("INVALID_PARENT", "A category cannot be its own ancestor");
            }
            cursor = cursor.getParent();
        }
    }

    private Category find(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("CATEGORY_NOT_FOUND", "Category not found"));
    }

    private static Map<Long, Long> counts(List<Object[]> rows) {
        Map<Long, Long> map = new HashMap<>();
        for (Object[] row : rows) {
            map.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }
        return map;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
