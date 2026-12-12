package com.maandhaga.controller.admin.cms;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.maandhaga.controller.admin.AdminSettingsController;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.service.cms.CmsValidationException;

/**
 * Renders {@link CmsValidationException} as 400 VALIDATION_FAILED with per-field messages. The shared
 * {@code GlobalExceptionHandler} cannot do this for its own ApiExceptions (they carry no field errors), so the CMS
 * controllers have this narrowly scoped advice that runs before it.
 */
@RestControllerAdvice(assignableTypes = {AdminSettingsController.class, AdminBannerController.class,
        AdminSectionController.class, AdminCollectionController.class, AdminTestimonialController.class,
        AdminPageController.class, AdminMenuController.class, AdminThemeController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CmsExceptionAdvice {

    @ExceptionHandler(CmsValidationException.class)
    public ResponseEntity<ApiResponse<Void>> handle(CmsValidationException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).contentType(MediaType.APPLICATION_JSON)
                .body(ApiResponse.error("VALIDATION_FAILED", "Validation failed", ex.getFieldErrors()));
    }
}
