package com.maandhaga.storage;

/**
 * Result of storing an image.
 *
 * @param publicId    storage-specific identifier to pass back to {@link ImageStorage#delete(String)}
 *                    (relative path for local storage, Cloudinary public id otherwise)
 * @param url         server-relative path ({@code /media/...}) for local storage, absolute {@code https://} URL for Cloudinary
 * @param width       pixels
 * @param height      pixels
 * @param contentType detected type: image/jpeg, image/png, image/webp or image/gif
 * @param size        bytes of the stored file
 */
public record StoredImage(String publicId, String url, int width, int height, String contentType, long size) {
}
