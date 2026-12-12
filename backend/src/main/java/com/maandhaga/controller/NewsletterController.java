package com.maandhaga.controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.cms.NewsletterSubscribeRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.cms.NewsletterSubscribeResponse;
import com.maandhaga.service.cms.NewsletterService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/newsletter")
@Tag(name = "Newsletter", description = "Public newsletter sign-up")
public class NewsletterController {

    private final NewsletterService newsletterService;

    public NewsletterController(NewsletterService newsletterService) {
        this.newsletterService = newsletterService;
    }

    @PostMapping("/subscribe")
    @Operation(summary = "Subscribe an e-mail address (idempotent; re-subscribes after unsubscribe; "
            + "429 when the client IP signs up too often)")
    public ApiResponse<NewsletterSubscribeResponse> subscribe(@Valid @RequestBody NewsletterSubscribeRequest request,
            HttpServletRequest http) {
        return ApiResponse.ok(newsletterService.subscribe(request.email(), http.getRemoteAddr()));
    }
}
