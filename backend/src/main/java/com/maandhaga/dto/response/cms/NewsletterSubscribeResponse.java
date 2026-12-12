package com.maandhaga.dto.response.cms;

/** Identical for new, repeated and re-subscriptions so the endpoint reveals nothing about existing addresses. */
public record NewsletterSubscribeResponse(boolean subscribed, String message) {
}
