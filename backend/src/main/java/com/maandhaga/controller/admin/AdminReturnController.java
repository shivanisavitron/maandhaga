package com.maandhaga.controller.admin;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.AdminReturnActionRequest;
import com.maandhaga.dto.response.AdminReturnDto;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.ReturnStatus;
import com.maandhaga.service.ReturnService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/returns")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - returns", description = "Return and exchange requests (ADMIN)")
public class AdminReturnController {

    private final ReturnService returnService;

    public AdminReturnController(ReturnService returnService) {
        this.returnService = returnService;
    }

    @GetMapping
    @Operation(summary = "Search return requests (status; q: order number, customer, phone, product), newest first")
    public ApiResponse<PageResponse<AdminReturnDto>> list(@RequestParam(required = false) ReturnStatus status,
            @RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(returnService.adminList(status, q, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Return request with customer, order, allowed actions, restock and refunds")
    public ApiResponse<AdminReturnDto> get(@PathVariable long id) {
        return ApiResponse.ok(returnService.adminGet(id));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "APPROVE, REJECT (note required), MARK_PICKED_UP, MARK_RECEIVED (optional restock) or CLOSE; "
            + "an illegal move is 422 INVALID_RETURN_TRANSITION")
    public ApiResponse<AdminReturnDto> act(@PathVariable long id, @Valid @RequestBody AdminReturnActionRequest request) {
        return ApiResponse.ok(returnService.adminAct(id, request.action(), request.note(),
                Boolean.TRUE.equals(request.restock())));
    }
}
