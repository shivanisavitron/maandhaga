package com.maandhaga.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ReturnCreateRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.ReturnDto;
import com.maandhaga.dto.response.ReturnOptionsDto;
import com.maandhaga.dto.response.ReturnReasonDto;
import com.maandhaga.service.ReturnService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Returns", description = "The signed-in customer's own return and exchange requests")
public class ReturnController {

    private final ReturnService returnService;

    public ReturnController(ReturnService returnService) {
        this.returnService = returnService;
    }

    @PostMapping("/orders/{orderNumber}/returns")
    @Operation(summary = "Request a return or exchange for one line of my delivered order (inside the return window)")
    public ResponseEntity<ApiResponse<ReturnDto>> create(@PathVariable String orderNumber,
            @Valid @RequestBody ReturnCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(returnService.create(orderNumber, request)));
    }

    @GetMapping("/orders/{orderNumber}/return-options")
    @Operation(summary = "What can still be returned from my order, how many units, and until when")
    public ApiResponse<ReturnOptionsDto> options(@PathVariable String orderNumber) {
        return ApiResponse.ok(returnService.options(orderNumber));
    }

    @GetMapping("/returns/reasons")
    @Operation(summary = "The fixed list of return reasons")
    public ApiResponse<List<ReturnReasonDto>> reasons() {
        return ApiResponse.ok(returnService.reasons());
    }

    @GetMapping("/returns")
    @Operation(summary = "My return requests, newest first (paged, own requests only)")
    public ApiResponse<PageResponse<ReturnDto>> list(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.ok(returnService.listMine(page, size));
    }

    @GetMapping("/returns/{id}")
    @Operation(summary = "One of my return requests (404 for other people's requests)")
    public ApiResponse<ReturnDto> get(@PathVariable long id) {
        return ApiResponse.ok(returnService.getMine(id));
    }
}
