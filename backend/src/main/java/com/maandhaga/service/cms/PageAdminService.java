package com.maandhaga.service.cms;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.cms.CmsPageRequest;
import com.maandhaga.dto.response.cms.CmsAdminDtos.PageDto;
import com.maandhaga.dto.response.cms.PublicPageDto;
import com.maandhaga.entity.CmsPage;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.CmsPageRepository;

/** CMS pages: admin CRUD (HTML sanitised on every write) and the public published-page lookup. */
@Service
@Transactional(readOnly = true)
public class PageAdminService {

    private final CmsPageRepository repository;
    private final HtmlSanitizer sanitizer;
    private final SiteConfigService siteConfig;

    public PageAdminService(CmsPageRepository repository, HtmlSanitizer sanitizer, SiteConfigService siteConfig) {
        this.repository = repository;
        this.sanitizer = sanitizer;
        this.siteConfig = siteConfig;
    }

    /** The published page with this slug; 404 when it does not exist or is a draft. */
    public PublicPageDto published(String slug) {
        CmsPage p = repository.findBySlugAndPublishedTrue(slug == null ? "" : slug.trim().toLowerCase())
                .orElseThrow(() -> new NotFoundException("Page not found"));
        return new PublicPageDto(p.getSlug(), p.getTitle(), p.getBodyHtml(), p.getSeoTitle(), p.getSeoDescription(),
                p.getUpdatedAt());
    }

    public List<PageDto> list() {
        return repository.findAllByOrderByTitleAsc().stream().map(PageDto::from).toList();
    }

    public PageDto get(Long id) {
        return PageDto.from(find(id));
    }

    @Transactional
    public PageDto create(CmsPageRequest request) {
        if (repository.existsBySlug(request.slug())) {
            throw new ConflictException("SLUG_TAKEN", "A page with this slug already exists");
        }
        CmsPage p = new CmsPage();
        p.setSlug(request.slug());
        apply(p, request);
        p = repository.save(p);
        siteConfig.evict();
        return PageDto.from(p);
    }

    @Transactional
    public PageDto update(Long id, CmsPageRequest request) {
        CmsPage p = find(id);
        if (!request.slug().equals(p.getSlug())) {
            if (repository.existsBySlugAndIdNot(request.slug(), id)) {
                throw new ConflictException("SLUG_TAKEN", "A page with this slug already exists");
            }
            p.setSlug(request.slug());
        }
        apply(p, request);
        p = repository.save(p);
        siteConfig.evict();
        return PageDto.from(p);
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(find(id));
        siteConfig.evict();
    }

    private CmsPage find(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Page not found"));
    }

    private void apply(CmsPage p, CmsPageRequest r) {
        p.setTitle(r.title().trim());
        p.setBodyHtml(sanitizer.sanitize(r.bodyHtml()));
        p.setSeoTitle(Texts.trimToNull(r.seoTitle()));
        p.setSeoDescription(Texts.trimToNull(r.seoDescription()));
        if (r.published() != null) {
            p.setPublished(r.published());
        }
    }
}
