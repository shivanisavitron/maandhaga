package com.maandhaga.storage;

import java.io.IOException;

import org.springframework.web.multipart.MultipartFile;

import com.maandhaga.exception.BadRequestException;

/**
 * Stores uploaded images. Only JPEG, PNG, WebP and GIF whose bytes match their declared type are accepted
 * (SVG and everything else is rejected with a {@link BadRequestException}); maximum 5 MB by default.
 */
public interface ImageStorage {

    /**
     * @param bytes           file content
     * @param declaredContentType content type declared by the client; may be null, otherwise it must match the bytes
     * @param originalFilename original file name, used only to check that the extension is consistent; may be null
     * @param folder          logical folder such as {@code products} or {@code banners} (lower-case letters, digits, - and _, up to 3 levels)
     */
    StoredImage store(byte[] bytes, String declaredContentType, String originalFilename, String folder);

    default StoredImage store(MultipartFile file, String folder) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("IMAGE_EMPTY", "No image file was provided");
        }
        try {
            return store(file.getBytes(), file.getContentType(), file.getOriginalFilename(), folder);
        } catch (IOException e) {
            throw new StorageException("Could not read the uploaded file", e);
        }
    }

    /** Deletes a previously stored image. Returns false when it did not exist or the id is not valid. Never throws for bad ids. */
    boolean delete(String publicId);
}
