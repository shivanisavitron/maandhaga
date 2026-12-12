package com.maandhaga.service;

/** What an admin can do to a return request ({@code PATCH admin/returns/{id}}). */
public enum ReturnAction {
    APPROVE, REJECT, MARK_PICKED_UP, MARK_RECEIVED, CLOSE
}
