package com.maandhaga.storage;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

import com.maandhaga.exception.BadRequestException;

/**
 * Content-based image validation shared by all storages. The type is determined from the magic bytes, never
 * from the client; a declared content type or file extension that disagrees is rejected. SVG is never accepted.
 */
public final class ImageValidator {

    /** What was detected in the bytes. */
    public record Inspected(String contentType, String extension, int width, int height) {
    }

    public static final long DEFAULT_MAX_BYTES = 5L * 1024 * 1024;
    static final int MAX_DIMENSION = 12_000;
    static final long MAX_PIXELS = 60_000_000L;

    private static final Map<String, String> EXT_TO_TYPE = Map.of(
            "jpg", "image/jpeg", "jpeg", "image/jpeg", "png", "image/png", "webp", "image/webp", "gif", "image/gif");
    private static final Map<String, String> TYPE_TO_EXT = Map.of(
            "image/jpeg", "jpg", "image/png", "png", "image/webp", "webp", "image/gif", "gif");
    private static final Pattern FOLDER = Pattern.compile("^[a-z0-9][a-z0-9_-]{0,39}(/[a-z0-9][a-z0-9_-]{0,39}){0,2}$");

    private ImageValidator() {
    }

    public static Inspected inspect(byte[] bytes, String declaredContentType, String originalFilename, long maxBytes) {
        if (bytes == null || bytes.length == 0) {
            throw new BadRequestException("IMAGE_EMPTY", "No image file was provided");
        }
        if (bytes.length > maxBytes) {
            throw new BadRequestException("IMAGE_TOO_LARGE",
                    "Image is too large (maximum " + (maxBytes / (1024 * 1024)) + " MB)");
        }
        String detected = sniff(bytes);
        if (detected == null) {
            throw new BadRequestException("IMAGE_INVALID_TYPE", "Only JPEG, PNG, WebP and GIF images are allowed");
        }
        String declared = normalizeType(declaredContentType);
        if (declared != null && !declared.equals(detected)) {
            throw new BadRequestException("IMAGE_TYPE_MISMATCH", "The file content does not match its declared type");
        }
        String ext = extensionOf(originalFilename);
        if (ext != null && !detected.equals(EXT_TO_TYPE.get(ext))) {
            throw new BadRequestException("IMAGE_TYPE_MISMATCH", "The file extension does not match its content");
        }
        int[] dims = dimensions(bytes, detected);
        if (dims == null || dims[0] <= 0 || dims[1] <= 0) {
            throw new BadRequestException("IMAGE_CORRUPT", "The image could not be read");
        }
        if (dims[0] > MAX_DIMENSION || dims[1] > MAX_DIMENSION || (long) dims[0] * dims[1] > MAX_PIXELS) {
            throw new BadRequestException("IMAGE_DIMENSIONS_TOO_LARGE", "Image dimensions are too large");
        }
        return new Inspected(detected, TYPE_TO_EXT.get(detected), dims[0], dims[1]);
    }

    /** Lower-case, trimmed, validated folder; null/blank becomes "general". */
    public static String sanitizeFolder(String folder) {
        if (folder == null || folder.isBlank()) {
            return "general";
        }
        String f = folder.trim().toLowerCase(Locale.ROOT);
        while (f.startsWith("/")) {
            f = f.substring(1);
        }
        while (f.endsWith("/")) {
            f = f.substring(0, f.length() - 1);
        }
        if (!FOLDER.matcher(f).matches()) {
            throw new BadRequestException("INVALID_FOLDER", "Invalid storage folder");
        }
        return f;
    }

    static String sniff(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return "image/png";
        }
        if (b.length >= 6 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8'
                && (b[4] == '7' || b[4] == '9') && b[5] == 'a') {
            return "image/gif";
        }
        if (b.length >= 16 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        return null;
    }

    private static String normalizeType(String declared) {
        if (declared == null || declared.isBlank()) {
            return null;
        }
        String t = declared.trim().toLowerCase(Locale.ROOT);
        int semi = t.indexOf(';');
        if (semi >= 0) {
            t = t.substring(0, semi).trim();
        }
        if (t.equals("image/jpg") || t.equals("image/pjpeg")) {
            return "image/jpeg";
        }
        // Unknown or forbidden types (e.g. image/svg+xml, text/html, application/octet-stream) can never equal a detected type.
        return t;
    }

    private static String extensionOf(String filename) {
        if (filename == null) {
            return null;
        }
        String name = filename.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).trim();
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) {
            return null;
        }
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        // Unknown extensions map to no type, so the mismatch check rejects them (".svg", ".php", ...).
        return EXT_TO_TYPE.containsKey(ext) ? ext : "!" + ext;
    }

    private static int[] dimensions(byte[] bytes, String type) {
        if ("image/webp".equals(type)) {
            return webpDimensions(bytes);
        }
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) {
                return null;
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                return new int[] { reader.getWidth(0), reader.getHeight(0) };
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    /** Reads the canvas size from the VP8, VP8L or VP8X header (ImageIO has no WebP reader). */
    static int[] webpDimensions(byte[] b) {
        if (b.length < 30) {
            return null;
        }
        String chunk = new String(b, 12, 4, java.nio.charset.StandardCharsets.US_ASCII);
        switch (chunk) {
            case "VP8 ":
                if ((b[23] & 0xFF) != 0x9D || b[24] != 0x01 || b[25] != 0x2A) {
                    return null;
                }
                return new int[] { le16(b, 26) & 0x3FFF, le16(b, 28) & 0x3FFF };
            case "VP8L":
                if ((b[20] & 0xFF) != 0x2F) {
                    return null;
                }
                int w = 1 + (((b[22] & 0x3F) << 8) | (b[21] & 0xFF));
                int h = 1 + (((b[24] & 0x0F) << 10) | ((b[23] & 0xFF) << 2) | ((b[22] & 0xC0) >> 6));
                return new int[] { w, h };
            case "VP8X":
                return new int[] { 1 + le24(b, 24), 1 + le24(b, 27) };
            default:
                return null;
        }
    }

    private static int le16(byte[] b, int o) {
        return (b[o] & 0xFF) | ((b[o + 1] & 0xFF) << 8);
    }

    private static int le24(byte[] b, int o) {
        return (b[o] & 0xFF) | ((b[o + 1] & 0xFF) << 8) | ((b[o + 2] & 0xFF) << 16);
    }
}
