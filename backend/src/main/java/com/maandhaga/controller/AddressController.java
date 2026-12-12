package com.maandhaga.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.AddressRequest;
import com.maandhaga.dto.response.AddressDto;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.AddressService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/me/addresses")
@Tag(name = "Addresses", description = "The signed-in user's saved delivery addresses")
public class AddressController {

    private final AddressService addressService;

    public AddressController(AddressService addressService) {
        this.addressService = addressService;
    }

    @Operation(summary = "List my addresses (default first)")
    @GetMapping
    public ApiResponse<List<AddressDto>> list() {
        return ApiResponse.ok(addressService.list(CurrentUser.requireId()));
    }

    @Operation(summary = "Add an address (the first one becomes the default)")
    @PostMapping
    public ResponseEntity<ApiResponse<AddressDto>> create(@Valid @RequestBody AddressRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(addressService.create(CurrentUser.requireId(), request)));
    }

    @Operation(summary = "Update an address")
    @PutMapping("/{id}")
    public ApiResponse<AddressDto> update(@PathVariable long id, @Valid @RequestBody AddressRequest request) {
        return ApiResponse.ok(addressService.update(CurrentUser.requireId(), id, request));
    }

    @Operation(summary = "Delete an address (the newest remaining one becomes the default if needed)")
    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable long id) {
        addressService.delete(CurrentUser.requireId(), id);
        return ApiResponse.ok();
    }

    @Operation(summary = "Make an address the default")
    @PatchMapping("/{id}/default")
    public ApiResponse<AddressDto> setDefault(@PathVariable long id) {
        return ApiResponse.ok(addressService.setDefault(CurrentUser.requireId(), id));
    }
}
