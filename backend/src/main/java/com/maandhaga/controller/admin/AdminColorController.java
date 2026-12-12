package com.maandhaga.controller.admin;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ColorRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.ColorDto;
import com.maandhaga.service.ProductAttributeService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/admin/colors")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - colours", description = "Colour catalog (ADMIN)")
public class AdminColorController {

    private final ProductAttributeService attributeService;

    public AdminColorController(ProductAttributeService attributeService) {
        this.attributeService = attributeService;
    }

    @GetMapping
    @Operation(summary = "All colours by name")
    public ApiResponse<List<ColorDto>> list() {
        return ApiResponse.ok(attributeService.listColors());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a colour")
    public ApiResponse<ColorDto> create(@Valid @RequestBody ColorRequest request) {
        return ApiResponse.ok(attributeService.createColor(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a colour")
    public ApiResponse<ColorDto> update(@PathVariable Long id, @Valid @RequestBody ColorRequest request) {
        return ApiResponse.ok(attributeService.updateColor(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a colour (409 COLOR_IN_USE when a variant uses it)")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        attributeService.deleteColor(id);
        return ApiResponse.ok();
    }
}
