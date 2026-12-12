package com.maandhaga.controller.admin;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.adminops.AdminNewsletterDto;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.service.adminops.AdminNewsletterService;
import com.maandhaga.service.adminops.DashboardService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/admin/newsletter")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - newsletter", description = "Newsletter subscribers (ADMIN)")
public class AdminNewsletterController {

    private static final MediaType CSV = new MediaType("text", "csv", StandardCharsets.UTF_8);

    private final AdminNewsletterService newsletter;

    public AdminNewsletterController(AdminNewsletterService newsletter) {
        this.newsletter = newsletter;
    }

    @GetMapping
    @Operation(summary = "List subscribers (q on e-mail, optional status SUBSCRIBED|UNSUBSCRIBED, paged, newest first)")
    public ApiResponse<PageResponse<AdminNewsletterDto>> list(@RequestParam(required = false) String q,
            @RequestParam(required = false) NewsletterStatus status, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(newsletter.list(q, status, page, size));
    }

    @GetMapping("/export")
    @Operation(summary = "CSV download (email,status,subscribed_at,unsubscribed_at) of all matching subscribers; not wrapped in the JSON envelope")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) String q,
            @RequestParam(required = false) NewsletterStatus status) {
        byte[] body = newsletter.exportCsv(q, status).getBytes(StandardCharsets.UTF_8);
        String filename = "newsletter-subscribers-" + LocalDate.now(DashboardService.IST) + ".csv";
        return ResponseEntity.ok()
                .contentType(CSV)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename).build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(body);
    }
}
