package com.maandhaga.service.adminops;

import java.time.Instant;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.adminops.AdminNewsletterDto;
import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.repository.NewsletterSubscriberRepository;

/** Admin view of the newsletter list and its CSV export. */
@Service
public class AdminNewsletterService {

    static final String[] CSV_HEADER = {"email", "status", "subscribed_at", "unsubscribed_at"};
    private static final int EXPORT_CHUNK = 1000;

    private final NewsletterSubscriberRepository repository;

    public AdminNewsletterService(NewsletterSubscriberRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminNewsletterDto> list(String q, NewsletterStatus status, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), AdminCustomerService.clampSize(size),
                Sort.by(Sort.Order.desc("subscribedAt"), Sort.Order.desc("id")));
        Page<NewsletterSubscriber> result = repository.search(
                CustomerSpecifications.containsPattern(q, true), status, pageable);
        return PageResponse.of(result, AdminNewsletterService::toDto);
    }

    /** CSV (RFC 4180, CRLF) of the subscribers matching the optional filters, oldest first, read in chunks. */
    @Transactional(readOnly = true)
    public String exportCsv(String q, NewsletterStatus status) {
        String pattern = CustomerSpecifications.containsPattern(q, true);
        StringBuilder out = new StringBuilder(4096);
        CsvUtil.row(out, CSV_HEADER);
        int page = 0;
        Page<NewsletterSubscriber> chunk;
        do {
            chunk = repository.search(pattern, status,
                    PageRequest.of(page++, EXPORT_CHUNK, Sort.by(Sort.Order.asc("id"))));
            for (NewsletterSubscriber s : chunk.getContent()) {
                CsvUtil.row(out, s.getEmail(), s.getStatus().name(), iso(s.getSubscribedAt()),
                        iso(s.getUnsubscribedAt()));
            }
        } while (chunk.hasNext());
        return out.toString();
    }

    private static String iso(Instant i) {
        return i == null ? "" : i.toString();
    }

    private static AdminNewsletterDto toDto(NewsletterSubscriber s) {
        return new AdminNewsletterDto(s.getId(), s.getEmail(), s.getStatus(), s.getSubscribedAt(),
                s.getUnsubscribedAt());
    }
}
