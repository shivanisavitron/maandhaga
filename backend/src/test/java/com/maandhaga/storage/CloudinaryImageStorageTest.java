package com.maandhaga.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.maandhaga.exception.BadRequestException;

/**
 * Cloudinary behaviour is exercised against mocks only: no credentials are available here, so nothing in this
 * class talks to the real service.
 */
class CloudinaryImageStorageTest {

    Cloudinary cloudinary;
    Uploader uploader;
    CloudinaryImageStorage storage;

    @BeforeEach
    void setUp() {
        cloudinary = mock(Cloudinary.class);
        uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);
        StorageProperties props = new StorageProperties();
        props.getCloudinary().setFolder("maandhaga");
        storage = new CloudinaryImageStorage(cloudinary, props);
    }

    @SuppressWarnings({ "unchecked", "rawtypes" })
    @Test
    void validatesThenUploadsAndMapsTheResult() throws IOException {
        Map<String, Object> result = new HashMap<>();
        result.put("public_id", "maandhaga/products/abc123");
        result.put("secure_url", "https://res.cloudinary.com/demo/image/upload/v1/maandhaga/products/abc123.png");
        result.put("width", 40);
        result.put("height", 30);
        result.put("bytes", 1234);
        when(uploader.upload(any(), anyMap())).thenReturn((Map) result);

        byte[] png = ImageTestData.png(40, 30);
        StoredImage img = storage.store(png, "image/png", "photo.png", "products");

        assertThat(img.publicId()).isEqualTo("maandhaga/products/abc123");
        assertThat(img.url()).startsWith("https://");
        assertThat(img.width()).isEqualTo(40);
        assertThat(img.height()).isEqualTo(30);
        assertThat(img.size()).isEqualTo(1234);
        assertThat(img.contentType()).isEqualTo("image/png");

        ArgumentCaptor<Map> options = ArgumentCaptor.forClass(Map.class);
        verify(uploader).upload(eq(png), options.capture());
        assertThat(options.getValue()).containsEntry("folder", "maandhaga/products")
                .containsEntry("resource_type", "image")
                .containsEntry("overwrite", false)
                .containsEntry("use_filename", false);
    }

    @Test
    void invalidImagesNeverReachCloudinary() {
        assertThatThrownBy(() -> storage.store(ImageTestData.svg(), "image/svg+xml", "a.svg", "products"))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/jpeg", "a.png", "products"))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/png", "a.png", "../x"))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(uploader);
    }

    @SuppressWarnings({ "unchecked", "rawtypes" })
    @Test
    void uploadFailuresBecomeStorageExceptions() throws IOException {
        when(uploader.upload(any(), anyMap())).thenThrow(new IOException("network down"));
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/png", "a.png", "products"))
                .isInstanceOf(StorageException.class);

        doReturn(Map.of("width", 5)).when(uploader).upload(any(), anyMap());
        assertThatThrownBy(() -> storage.store(ImageTestData.png(5, 5), "image/png", "a.png", "products"))
                .isInstanceOf(StorageException.class);
    }

    @SuppressWarnings({ "unchecked", "rawtypes" })
    @Test
    void deleteDestroysTheAsset() throws IOException {
        when(uploader.destroy(eq("maandhaga/products/abc123"), anyMap())).thenReturn((Map) Map.of("result", "ok"));
        when(uploader.destroy(eq("maandhaga/products/gone"), anyMap())).thenReturn((Map) Map.of("result", "not found"));

        assertThat(storage.delete("maandhaga/products/abc123")).isTrue();
        assertThat(storage.delete("maandhaga/products/gone")).isFalse();
        assertThat(storage.delete(null)).isFalse();
        assertThat(storage.delete("../etc")).isFalse();
    }

    @Test
    void realCloudinaryClientLoadsItsHttpStrategyOnTheBootClasspath() {
        // No network call: only constructs the client and uploader (checks httpclient5 compatibility).
        assertThat(new Cloudinary("cloudinary://key:secret@demo").uploader()).isNotNull();
    }

    @Test
    void storageConfigSelectsBeanByProperty() {
        ApplicationContextRunner runner = new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(StorageConfig.class));

        runner.run(ctx -> assertThat(ctx.getBean(ImageStorage.class)).isInstanceOf(LocalImageStorage.class));

        runner.withPropertyValues("maandhaga.storage.type=local")
                .run(ctx -> assertThat(ctx.getBean(ImageStorage.class)).isInstanceOf(LocalImageStorage.class));

        runner.withPropertyValues("maandhaga.storage.type=cloudinary",
                        "maandhaga.storage.cloudinary.cloud-name=demo",
                        "maandhaga.storage.cloudinary.api-key=key",
                        "maandhaga.storage.cloudinary.api-secret=secret")
                .run(ctx -> {
                    assertThat(ctx.getBeansOfType(ImageStorage.class)).hasSize(1);
                    assertThat(ctx.getBean(ImageStorage.class)).isInstanceOf(CloudinaryImageStorage.class);
                });

        // cloudinary selected without credentials must fail fast at startup
        runner.withPropertyValues("maandhaga.storage.type=cloudinary")
                .run(ctx -> assertThat(ctx).hasFailed());
    }
}
