package com.maandhaga.storage;

/** Infrastructure failure while storing or deleting a file (shown to clients as a generic 500). */
public class StorageException extends RuntimeException {

    public StorageException(String message, Throwable cause) {
        super(message, cause);
    }

    public StorageException(String message) {
        super(message);
    }
}
