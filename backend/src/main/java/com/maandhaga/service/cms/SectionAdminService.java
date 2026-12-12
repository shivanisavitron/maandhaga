package com.maandhaga.service.cms;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.maandhaga.dto.request.cms.ReorderRequest;
import com.maandhaga.dto.request.cms.SectionRequest;
import com.maandhaga.dto.response.cms.CmsAdminDtos.SectionDto;
import com.maandhaga.entity.HomepageSection;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.HomepageSectionRepository;

/**
 * Homepage sections. The seven section keys are fixed (the storefront renders each by key), so sections can
 * only be edited and reordered, never created or deleted.
 */
@Service
@Transactional(readOnly = true)
public class SectionAdminService {

    /** Largest item limit the public home endpoint honours. */
    static final int MAX_LIMIT = 24;

    private final HomepageSectionRepository repository;
    private final SiteConfigService siteConfig;
    private final ObjectMapper objectMapper;

    public SectionAdminService(HomepageSectionRepository repository, SiteConfigService siteConfig,
            ObjectMapper objectMapper) {
        this.repository = repository;
        this.siteConfig = siteConfig;
        this.objectMapper = objectMapper;
    }

    public List<SectionDto> list() {
        return repository.findAllByOrderBySortOrderAscIdAsc().stream().map(this::toDto).toList();
    }

    public SectionDto get(Long id) {
        return toDto(find(id));
    }

    @Transactional
    public SectionDto update(Long id, SectionRequest request) {
        HomepageSection s = find(id);
        String config = validatedConfig(request.config());
        s.setTitle(Texts.trimToNull(request.title()));
        s.setSubtitle(Texts.trimToNull(request.subtitle()));
        if (request.visible() != null) {
            s.setVisible(request.visible());
        }
        if (request.sortOrder() != null) {
            s.setSortOrder(request.sortOrder());
        }
        if (config != null) {
            s.setConfig(config);
        }
        s = repository.save(s);
        siteConfig.evict();
        return toDto(s);
    }

    @Transactional
    public List<SectionDto> reorder(ReorderRequest request) {
        List<HomepageSection> arranged = Ordering.arrange(repository.findAllByOrderBySortOrderAscIdAsc(),
                request.ids());
        for (int i = 0; i < arranged.size(); i++) {
            arranged.get(i).setSortOrder((i + 1) * Ordering.STEP);
        }
        repository.saveAll(arranged);
        siteConfig.evict();
        return list();
    }

    private HomepageSection find(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Section not found"));
    }

    /** Null means "keep"; otherwise the config must be a JSON object whose optional {@code limit} is 1..24. */
    private String validatedConfig(JsonNode config) {
        if (config == null || config.isNull()) {
            return null;
        }
        if (!config.isObject()) {
            throw new CmsValidationException("config", "Must be a JSON object");
        }
        JsonNode limit = config.get("limit");
        if (limit != null && !(limit.isInt() && limit.intValue() >= 1 && limit.intValue() <= MAX_LIMIT)) {
            throw new CmsValidationException("config.limit", "Must be a whole number from 1 to " + MAX_LIMIT);
        }
        return config.toString();
    }

    private SectionDto toDto(HomepageSection s) {
        JsonNode config = JsonNodeFactory.instance.objectNode();
        if (s.getConfig() != null && !s.getConfig().isBlank()) {
            try {
                config = objectMapper.readTree(s.getConfig());
            } catch (Exception e) {
                // keep the empty object: a damaged config must not break the editor
            }
        }
        return SectionDto.from(s, config);
    }
}
