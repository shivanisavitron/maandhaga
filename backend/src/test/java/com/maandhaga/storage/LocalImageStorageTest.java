package com.maandhaga.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import com.maandhaga.exception.BadRequestException;

class LocalImageStorageTest {

    @TempDir
    Path tmp;

    Path root;
    LocalImageStorage storage;

    @BeforeEach
    void setUp() throws IOException {
        root = tmp.resolve("uploads");
        StorageProperties props = new StorageProperties();
        props.setUploadDir(root.toString());
        storage = new LocalImageStorage(props);
    }

    private static String code(Throwable t) {
        return t instanceof BadRequestException b ? b.getCode() : t.getClass().getSimpleName();
    }

    private List<Path> filesUnderTmp() throws IOException {
        try (Stream<Path> s = Files.walk(tmp)) {
            return s.filter(Files::isRegularFile).toList();
        }
    }

    @Test
    void storesPngWithRandomNameAndReadsDimensions() throws IOException {
        byte[] png = ImageTestData.png(40, 30);
        StoredImage img = storage.store(png, "image/png", "My Photo.PNG", "products");

        assertThat(img.contentType()).isEqualTo("image/png");
        assertThat(img.width()).isEqualTo(40);
        assertThat(img.height()).isEqualTo(30);
        assertThat(img.size()).isEqualTo(png.length);
        assertThat(img.publicId()).matches("products/[0-9a-f]{32}\\.png");
        assertThat(img.url()).isEqualTo("/media/" + img.publicId());
        assertThat(img.publicId()).doesNotContain("Photo");
        assertThat(Files.readAllBytes(root.resolve(img.publicId()))).isEqualTo(png);
    }

    @Test
    void namesAreUniquePerUpload() {
        byte[] png = ImageTestData.png(8, 8);
        StoredImage a = storage.store(png, "image/png", "a.png", "products");
        StoredImage b = storage.store(png, "image/png", "a.png", "products");
        assertThat(a.publicId()).isNotEqualTo(b.publicId());
    }

    @Test
    void acceptsJpegGifAndWebp() {
        StoredImage jpg = storage.store(ImageTestData.jpeg(20, 10), "image/jpeg", "x.jpg", "banners");
        assertThat(jpg.publicId()).endsWith(".jpg");
        assertThat(jpg.width()).isEqualTo(20);

        StoredImage jpeg = storage.store(ImageTestData.jpeg(20, 10), "image/jpg", "x.jpeg", "banners");
        assertThat(jpeg.contentType()).isEqualTo("image/jpeg");

        StoredImage gif = storage.store(ImageTestData.gif(12, 6), "image/gif", "x.gif", "banners");
        assertThat(gif.publicId()).endsWith(".gif");
        assertThat(gif.height()).isEqualTo(6);

        StoredImage webp = storage.store(ImageTestData.webp(640, 480), "image/webp", "x.webp", "media/2026");
        assertThat(webp.publicId()).matches("media/2026/[0-9a-f]{32}\\.webp");
        assertThat(webp.width()).isEqualTo(640);
        assertThat(webp.height()).isEqualTo(480);
    }

    @Test
    void nullDeclaredTypeAndNameAreAllowedWhenBytesAreAnImage() {
        StoredImage img = storage.store(ImageTestData.png(5, 5), null, null, null);
        assertThat(img.publicId()).matches("general/[0-9a-f]{32}\\.png");
    }

    @Test
    void rejectsSvgInAnyDisguise() throws IOException {
        byte[] svg = ImageTestData.svg();
        assertThatThrownBy(() -> storage.store(svg, "image/svg+xml", "logo.svg", "products"))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> storage.store(svg, "image/png", "logo.png", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_INVALID_TYPE"));
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/svg+xml", "logo.svg", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_TYPE_MISMATCH"));
        assertThat(filesUnderTmp()).isEmpty();
    }

    @Test
    void rejectsFakeExtensionsAndMismatchingDeclaredTypes() throws IOException {
        // real PNG bytes, hostile names
        for (String name : List.of("shell.php", "x.html", "x.svg", "x.jpg", "x.gif", "x.png.exe", "x.js")) {
            assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/png", name, "products"))
                    .as(name).isInstanceOf(BadRequestException.class);
        }
        // declared type does not match the bytes
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/jpeg", "x.png", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_TYPE_MISMATCH"));
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "text/html", "x.png", "products"))
                .isInstanceOf(BadRequestException.class);
        // not an image at all but pretending
        byte[] text = "<?php system($_GET['c']); ?>".getBytes(StandardCharsets.UTF_8);
        assertThatThrownBy(() -> storage.store(text, "image/png", "x.png", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_INVALID_TYPE"));
        assertThat(filesUnderTmp()).isEmpty();
    }

    @Test
    void rejectsTruncatedOrCorruptImages() {
        byte[] png = ImageTestData.png(50, 50);
        byte[] corrupt = Arrays.copyOf(png, 20); // valid signature, broken header
        assertThatThrownBy(() -> storage.store(corrupt, "image/png", "x.png", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_CORRUPT"));
        byte[] magicOnly = new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0, 0, 0, 0, 0 };
        assertThatThrownBy(() -> storage.store(magicOnly, "image/jpeg", "x.jpg", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_CORRUPT"));
    }

    @Test
    void rejectsEmptyAndOversizedFiles() {
        assertThatThrownBy(() -> storage.store(new byte[0], "image/png", "x.png", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_EMPTY"));
        assertThatThrownBy(() -> storage.store(null, "image/png", "x.png", "products"))
                .isInstanceOf(BadRequestException.class);

        byte[] png = ImageTestData.png(5, 5);
        byte[] big = Arrays.copyOf(png, 5 * 1024 * 1024 + 1); // valid header, too big
        assertThatThrownBy(() -> storage.store(big, "image/png", "x.png", "products"))
                .satisfies(t -> assertThat(code(t)).isEqualTo("IMAGE_TOO_LARGE"));
    }

    @Test
    void exactlyFiveMegabytesIsAllowed() {
        byte[] png = ImageTestData.png(5, 5);
        byte[] atLimit = Arrays.copyOf(png, 5 * 1024 * 1024); // PNG decoders ignore trailing bytes for header reads
        assertThat(storage.store(atLimit, "image/png", "x.png", "products").size()).isEqualTo(5 * 1024 * 1024);
    }

    @Test
    void rejectsPathTraversalInFolder() throws IOException {
        byte[] png = ImageTestData.png(5, 5);
        for (String folder : List.of("../escape", "..", "a/../../escape", "products/..", "..\\escape",
                "C:\\temp", "a//b", "a/b/c/d", "Pro ducts", "pro%2e%2e/x", "a/./b", ".hidden", "x".repeat(41))) {
            assertThatThrownBy(() -> storage.store(png, "image/png", "x.png", folder))
                    .as(folder).isInstanceOf(BadRequestException.class);
        }
        assertThat(filesUnderTmp()).isEmpty();
    }

    @Test
    void clientFilenameNeverInfluencesStoragePath() throws IOException {
        byte[] png = ImageTestData.png(5, 5);
        StoredImage img = storage.store(png, "image/png", "../../../../evil.png", "products");
        assertThat(img.publicId()).matches("products/[0-9a-f]{32}\\.png");
        List<Path> files = filesUnderTmp();
        assertThat(files).hasSize(1);
        assertThat(files.get(0).toAbsolutePath().normalize()).startsWith(root.toAbsolutePath().normalize());
    }

    @Test
    void folderIsNormalizedToLowerCaseWithoutSlashes() {
        StoredImage img = storage.store(ImageTestData.png(5, 5), "image/png", "x.png", "/Products/");
        assertThat(img.publicId()).startsWith("products/");
    }

    @Test
    void storesMultipartFiles() {
        MockMultipartFile file = new MockMultipartFile("file", "photo.jpg", "image/jpeg", ImageTestData.jpeg(16, 16));
        StoredImage img = storage.store(file, "products");
        assertThat(img.contentType()).isEqualTo("image/jpeg");
        assertThat(img.url()).startsWith("/media/products/");

        MockMultipartFile empty = new MockMultipartFile("file", "photo.jpg", "image/jpeg", new byte[0]);
        assertThatThrownBy(() -> storage.store(empty, "products")).isInstanceOf(BadRequestException.class);

        MockMultipartFile svg = new MockMultipartFile("file", "a.svg", "image/svg+xml", ImageTestData.svg());
        assertThatThrownBy(() -> storage.store(svg, "products")).isInstanceOf(BadRequestException.class);
    }

    @Test
    void deleteRemovesStoredFileOnce() {
        StoredImage img = storage.store(ImageTestData.png(5, 5), "image/png", "x.png", "products");
        assertThat(Files.exists(root.resolve(img.publicId()))).isTrue();
        assertThat(storage.delete(img.publicId())).isTrue();
        assertThat(Files.exists(root.resolve(img.publicId()))).isFalse();
        assertThat(storage.delete(img.publicId())).isFalse();
    }

    @Test
    void deleteRefusesTraversalAndForeignPaths() throws IOException {
        Path outside = tmp.resolve("secret.png");
        Files.write(outside, ImageTestData.png(5, 5));
        Path inRoot = root.resolve("keep.png");
        Files.createDirectories(root);
        Files.write(inRoot, ImageTestData.png(5, 5));

        for (String id : new String[] { "../secret.png", "products/../../secret.png", "/secret.png", "..", "",
                "keep.png", "products/not-hex.png", "products/" + "a".repeat(32) + ".svg", null,
                "..\\secret.png", "products/" + "a".repeat(32) + ".png/../../../secret.png" }) {
            assertThat(storage.delete(id)).as(String.valueOf(id)).isFalse();
        }
        assertThat(outside).exists();
        assertThat(inRoot).exists();
    }
}
