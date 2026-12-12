package com.maandhaga.dto.response;

/** Result of deleting a product: hard-deleted, or archived because it was ordered before. */
public record DeleteResultDto(Long id, boolean deleted, boolean archived) {
}
