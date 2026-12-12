package com.maandhaga.controller.admin;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.MediaAssetDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.service.MediaService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/admin/media")
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
@Tag(name = "Admin - media", description = "Media library (ADMIN)")
public class AdminMediaController {

    private final MediaService mediaService;

    public AdminMediaController(MediaService mediaService) {
        this.mediaService = mediaService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Upload an image to the media library (multipart field 'file', optional 'altText')")
    public ApiResponse<MediaAssetDto> upload(@RequestParam("file") MultipartFile file,
            @RequestParam(required = false) String altText) {
        return ApiResponse.ok(mediaService.upload(file, altText));
    }

    @GetMapping
    @Operation(summary = "Media library, newest first (paged)")
    public ApiResponse<PageResponse<MediaAssetDto>> list(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return ApiResponse.ok(mediaService.list(page, size));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a media asset (409 MEDIA_IN_USE while it is still referenced)")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        mediaService.delete(id);
        return ApiResponse.ok();
    }
}
