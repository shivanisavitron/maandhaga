package com.maandhaga.service.cms;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.cms.CollectionProductsRequest;
import com.maandhaga.dto.request.cms.CollectionRequest;
import com.maandhaga.dto.request.cms.ReorderRequest;
import com.maandhaga.dto.response.cms.CmsAdminDtos.CollectionDto;
import com.maandhaga.dto.response.cms.CmsAdminDtos.CollectionProductDto;
import com.maandhaga.entity.CollectionProduct;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductCollection;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.CollectionProductRepository;
import com.maandhaga.repository.ProductCollectionRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.util.SlugUtil;

/** Collections and their (ordered) product membership. */
@Service
@Transactional(readOnly = true)
public class CollectionAdminService {

    private final ProductCollectionRepository repository;
    private final CollectionProductRepository memberRepository;
    private final ProductRepository productRepository;
    private final SiteConfigService siteConfig;

    public CollectionAdminService(ProductCollectionRepository repository,
            CollectionProductRepository memberRepository, ProductRepository productRepository,
            SiteConfigService siteConfig) {
        this.repository = repository;
        this.memberRepository = memberRepository;
        this.productRepository = productRepository;
        this.siteConfig = siteConfig;
    }

    public List<CollectionDto> list() {
        return repository.findAllByOrderBySortOrderAscIdAsc().stream().map(this::toDto).toList();
    }

    public CollectionDto get(Long id) {
        return toDto(find(id));
    }

    @Transactional
    public CollectionDto create(CollectionRequest request) {
        ProductCollection c = new ProductCollection();
        String requested = Texts.trimToNull(request.slug());
        if (requested == null) {
            c.setSlug(SlugUtil.uniqueSlug(request.name(), repository::existsBySlug));
        } else if (repository.existsBySlug(requested)) {
            throw new ConflictException("SLUG_TAKEN", "A collection with this slug already exists");
        } else {
            c.setSlug(requested);
        }
        apply(c, request);
        c.setSortOrder(request.sortOrder() != null ? request.sortOrder()
                : Ordering.nextAfter(repository.findAll(), ProductCollection::getSortOrder));
        c = repository.save(c);
        siteConfig.evict();
        return toDto(c);
    }

    @Transactional
    public CollectionDto update(Long id, CollectionRequest request) {
        ProductCollection c = find(id);
        String requested = Texts.trimToNull(request.slug());
        if (requested != null && !requested.equals(c.getSlug())) {
            if (repository.existsBySlugAndIdNot(requested, id)) {
                throw new ConflictException("SLUG_TAKEN", "A collection with this slug already exists");
            }
            c.setSlug(requested);
        }
        apply(c, request);
        if (request.sortOrder() != null) {
            c.setSortOrder(request.sortOrder());
        }
        c = repository.save(c);
        siteConfig.evict();
        return toDto(c);
    }

    @Transactional
    public void delete(Long id) {
        find(id);
        memberRepository.deleteByCollectionId(id);
        repository.deleteById(id);
        siteConfig.evict();
    }

    @Transactional
    public List<CollectionDto> reorder(ReorderRequest request) {
        List<ProductCollection> arranged = Ordering.arrange(repository.findAllByOrderBySortOrderAscIdAsc(),
                request.ids());
        for (int i = 0; i < arranged.size(); i++) {
            arranged.get(i).setSortOrder((i + 1) * Ordering.STEP);
        }
        repository.saveAll(arranged);
        siteConfig.evict();
        return list();
    }

    // ---- membership ------------------------------------------------------------------------------------------

    public List<CollectionProductDto> products(Long collectionId) {
        find(collectionId);
        return memberRepository.findByCollectionIdOrderBySortOrderAscIdAsc(collectionId).stream()
                .map(cp -> CollectionProductDto.from(cp.getProduct(), cp.getSortOrder())).toList();
    }

    /** Replaces the membership with exactly {@code productIds}, in that order. Unknown product id: 404. */
    @Transactional
    public List<CollectionProductDto> setProducts(Long collectionId, CollectionProductsRequest request) {
        find(collectionId);
        List<Long> ids = request.productIds();
        Set<Long> unique = new HashSet<>(ids);
        if (unique.size() != ids.size()) {
            throw new CmsValidationException("productIds", "Each product may appear only once");
        }
        Map<Long, Product> products = productRepository.findByIdIn(unique).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));
        for (Long id : ids) {
            if (!products.containsKey(id)) {
                throw new NotFoundException("Product not found: " + id);
            }
        }
        memberRepository.deleteByCollectionId(collectionId); // flushes and clears the persistence context
        ProductCollection collection = repository.getReferenceById(collectionId);
        for (int i = 0; i < ids.size(); i++) {
            CollectionProduct cp = new CollectionProduct();
            cp.setCollection(collection);
            cp.setProduct(productRepository.getReferenceById(ids.get(i)));
            cp.setSortOrder((i + 1) * Ordering.STEP);
            memberRepository.save(cp);
        }
        memberRepository.flush();
        siteConfig.evict();
        return products(collectionId);
    }

    private ProductCollection find(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Collection not found"));
    }

    private CollectionDto toDto(ProductCollection c) {
        return CollectionDto.from(c, memberRepository.countByCollectionId(c.getId()));
    }

    private static void apply(ProductCollection c, CollectionRequest r) {
        c.setName(r.name().trim());
        c.setDescription(Texts.trimToNull(r.description()));
        c.setImageUrl(Texts.trimToNull(r.imageUrl()));
        if (r.active() != null) {
            c.setActive(r.active());
        }
    }
}
