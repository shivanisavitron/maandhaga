package com.maandhaga.dto.request.cms;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** The e-mail is trimmed before validation, so pasted leading/trailing spaces are harmless. */
public record NewsletterSubscribeRequest(
        @NotBlank @Size(max = 190)
        @Pattern(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "must be a well-formed email address") String email) {

    public NewsletterSubscribeRequest {
        email = email == null ? null : email.trim();
    }
}
