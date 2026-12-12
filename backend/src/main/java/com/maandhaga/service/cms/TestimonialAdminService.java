package com.maandhaga.service.cms;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.cms.ReorderRequest;
import com.maandhaga.dto.request.cms.TestimonialRequest;
import com.maandhaga.dto.response.cms.CmsAdminDtos.TestimonialDto;
import com.maandhaga.entity.Testimonial;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.TestimonialRepository;

@Service
@Transactional(readOnly = true)
public class TestimonialAdminService {

    private final TestimonialRepository repository;
    private final SiteConfigService siteConfig;

    public TestimonialAdminService(TestimonialRepository repository, SiteConfigService siteConfig) {
        this.repository = repository;
        this.siteConfig = siteConfig;
    }

    public List<TestimonialDto> list() {
        return repository.findAllByOrderBySortOrderAscIdAsc().stream().map(TestimonialDto::from).toList();
    }

    public TestimonialDto get(Long id) {
        return TestimonialDto.from(find(id));
    }

    @Transactional
    public TestimonialDto create(TestimonialRequest request) {
        Testimonial t = new Testimonial();
        apply(t, request);
        t.setSortOrder(request.sortOrder() != null ? request.sortOrder()
                : Ordering.nextAfter(repository.findAll(), Testimonial::getSortOrder));
        t = repository.save(t);
        siteConfig.evict();
        return TestimonialDto.from(t);
    }

    @Transactional
    public TestimonialDto update(Long id, TestimonialRequest request) {
        Testimonial t = find(id);
        apply(t, request);
        if (request.sortOrder() != null) {
            t.setSortOrder(request.sortOrder());
        }
        t = repository.save(t);
        siteConfig.evict();
        return TestimonialDto.from(t);
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(find(id));
        siteConfig.evict();
    }

    @Transactional
    public List<TestimonialDto> reorder(ReorderRequest request) {
        List<Testimonial> arranged = Ordering.arrange(repository.findAllByOrderBySortOrderAscIdAsc(), request.ids());
        for (int i = 0; i < arranged.size(); i++) {
            arranged.get(i).setSortOrder((i + 1) * Ordering.STEP);
        }
        repository.saveAll(arranged);
        siteConfig.evict();
        return list();
    }

    private Testimonial find(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Testimonial not found"));
    }

    private static void apply(Testimonial t, TestimonialRequest r) {
        t.setCustomerName(r.customerName().trim());
        t.setLocation(Texts.trimToNull(r.location()));
        t.setQuote(r.quote().trim());
        t.setRating(r.rating());
        t.setAvatarUrl(Texts.trimToNull(r.avatarUrl()));
        if (r.active() != null) {
            t.setActive(r.active());
        }
    }
}
