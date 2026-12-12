package com.maandhaga.storage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Stores images below the upload directory with random 128-bit file names; the client-supplied name is never
 * used. Files are served at {@code /media/<publicId>} by WebConfig.
 */
public class LocalImageStorage implements ImageStorage {

    public static final String URL_PREFIX = "/media/";

    private static final Logger log = LoggerFactory.getLogger(LocalImageStorage.class);
    private static final Pattern PUBLIC_ID = Pattern.compile(
            "^[a-z0-9][a-z0-9_-]{0,39}(/[a-z0-9][a-z0-9_-]{0,39}){0,2}/[0-9a-f]{32}\\.(jpg|png|webp|gif)$");

    private final SecureRandom random = new SecureRandom();
    private final Path root;
    private final long maxBytes;

    public LocalImageStorage(StorageProperties properties) {
        this.root = Paths.get(properties.getUploadDir()).toAbsolutePath().normalize();
        this.maxBytes = properties.getMaxFileSizeBytes();
    }

    public Path getRoot() {
        return root;
    }

    @Override
    public StoredImage store(byte[] bytes, String declaredContentType, String originalFilename, String folder) {
        ImageValidator.Inspected info = ImageValidator.inspect(bytes, declaredContentType, originalFilename, maxBytes);
        String safeFolder = ImageValidator.sanitizeFolder(folder);
        byte[] nameBytes = new byte[16];
        random.nextBytes(nameBytes);
        String publicId = safeFolder + "/" + HexFormat.of().formatHex(nameBytes) + "." + info.extension();

        Path target = resolveInsideRoot(publicId);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw new StorageException("Could not store the image", e);
        }
        return new StoredImage(publicId, URL_PREFIX + publicId, info.width(), info.height(), info.contentType(), bytes.length);
    }

    @Override
    public boolean delete(String publicId) {
        if (publicId == null || !PUBLIC_ID.matcher(publicId).matches()) {
            log.warn("Refusing to delete invalid image id");
            return false;
        }
        try {
            return Files.deleteIfExists(resolveInsideRoot(publicId));
        } catch (IOException e) {
            throw new StorageException("Could not delete the image", e);
        }
    }

    private Path resolveInsideRoot(String relative) {
        Path target = root.resolve(relative).normalize();
        if (!target.startsWith(root) || target.equals(root)) {
            throw new StorageException("Resolved path escapes the upload directory");
        }
        return target;
    }
}
