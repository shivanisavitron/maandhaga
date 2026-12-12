package com.maandhaga.storage;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import javax.imageio.ImageIO;

/** Builds small real images for storage tests. */
final class ImageTestData {

    private ImageTestData() {
    }

    static byte[] raster(String format, int w, int h) {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < w; x++) {
            for (int y = 0; y < h; y++) {
                img.setRGB(x, y, (x * 7 + y * 13) & 0xFFFFFF);
            }
        }
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (!ImageIO.write(img, format, out)) {
                throw new IllegalStateException("No writer for " + format);
            }
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    static byte[] png(int w, int h) {
        return raster("png", w, h);
    }

    static byte[] jpeg(int w, int h) {
        return raster("jpg", w, h);
    }

    static byte[] gif(int w, int h) {
        return raster("gif", w, h);
    }

    /** A minimal RIFF/WEBP container with a VP8X header (enough for header inspection). */
    static byte[] webp(int w, int h) {
        byte[] b = new byte[40];
        put(b, 0, "RIFF");
        le32(b, 4, b.length - 8);
        put(b, 8, "WEBP");
        put(b, 12, "VP8X");
        le32(b, 16, 10);
        le24(b, 24, w - 1);
        le24(b, 27, h - 1);
        return b;
    }

    static byte[] svg() {
        return "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"><script>alert(1)</script></svg>"
                .getBytes(StandardCharsets.UTF_8);
    }

    private static void put(byte[] b, int off, String s) {
        byte[] bytes = s.getBytes(StandardCharsets.US_ASCII);
        System.arraycopy(bytes, 0, b, off, bytes.length);
    }

    private static void le32(byte[] b, int off, int v) {
        for (int i = 0; i < 4; i++) {
            b[off + i] = (byte) (v >> (8 * i));
        }
    }

    private static void le24(byte[] b, int off, int v) {
        for (int i = 0; i < 3; i++) {
            b[off + i] = (byte) (v >> (8 * i));
        }
    }
}
