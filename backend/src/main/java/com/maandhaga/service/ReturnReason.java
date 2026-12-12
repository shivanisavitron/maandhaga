package com.maandhaga.service;

/** The fixed list of reasons a customer can give for a return or exchange (stored as the code in {@code returns.reason}). */
public enum ReturnReason {
    WRONG_SIZE("Size or fit is not right"),
    DAMAGED_OR_DEFECTIVE("Item is damaged or defective"),
    WRONG_ITEM_RECEIVED("I received a different item"),
    NOT_AS_DESCRIBED("Not as described or shown"),
    COLOUR_DIFFERENT("Colour looks different"),
    QUALITY_ISSUE("Quality is not what I expected"),
    CHANGED_MIND("I changed my mind"),
    OTHER("Other (please explain in the comments)");

    private final String label;

    ReturnReason(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
