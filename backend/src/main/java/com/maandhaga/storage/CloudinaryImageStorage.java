package com.maandhaga.storage;

import java.io.IOException;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;

/**
 * Stores images in Cloudinary. The bytes are validated locally first (same rules as local storage), so SVG and
 * mismatching content never reach Cloudinary. Active only when {@code maandhaga.storage.type=cloudinary}.
 */
public class CloudinaryImageStorage implements ImageStorage {

    private static final Logger log = LoggerFactory.getLogger(CloudinaryImageStorage.class);

    private final Cloudinary cloudinary;
    private final String rootFolder;
    private final long maxBytes;

    public CloudinaryImageStorage(Cloudinary cloudinary, StorageProperties properties) {
        this.cloudinary = cloudinary;
        String f = properties.getCloudinary().getFolder();
        this.rootFolder = f == null || f.isBlank() ? "" : f.trim().replaceAll("^/+|/+$", "");
        this.maxBytes = properties.getMaxFileSizeBytes();
    }

    @Override
    @SuppressWarnings("unchecked")
    public StoredImage store(byte[] bytes, String declaredContentType, String originalFilename, String folder) {
        ImageValidator.Inspected info = ImageValidator.inspect(bytes, declaredContentType, originalFilename, maxBytes);
        String safeFolder = ImageValidator.sanitizeFolder(folder);
        String target = rootFolder.isEmpty() ? safeFolder : rootFolder + "/" + safeFolder;
        try {
            Map<String, Object> result = cloudinary.uploader().upload(bytes, ObjectUtils.asMap(
                    "folder", target,
                    "resource_type", "image",
                    "use_filename", false,
                    "unique_filename", true,
                    "overwrite", false,
                    "allowed_formats", "jpg,png,webp,gif"));
            String publicId = (String) result.get("public_id");
            String url = (String) result.get("secure_url");
            if (publicId == null || url == null) {
                throw new StorageException("Cloudinary returned an incomplete response");
            }
            int width = result.get("width") instanceof Number n ? n.intValue() : info.width();
            int height = result.get("height") instanceof Number n ? n.intValue() : info.height();
            long size = result.get("bytes") instanceof Number n ? n.longValue() : bytes.length;
            return new StoredImage(publicId, url, width, height, info.contentType(), size);
        } catch (IOException e) {
            throw new StorageException("Could not upload the image to Cloudinary", e);
        }
    }

    @Override
    @SuppressWarnings("unchecked")
    public boolean delete(String publicId) {
        if (publicId == null || publicId.isBlank() || publicId.contains("..")) {
            return false;
        }
        try {
            Map<String, Object> result = cloudinary.uploader().destroy(publicId,
                    ObjectUtils.asMap("resource_type", "image", "invalidate", true));
            return "ok".equals(result.get("result"));
        } catch (IOException e) {
            log.warn("Cloudinary delete failed for {}: {}", publicId, e.getMessage());
            throw new StorageException("Could not delete the image from Cloudinary", e);
        }
    }
}
