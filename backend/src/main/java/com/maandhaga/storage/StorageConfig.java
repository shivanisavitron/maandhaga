package com.maandhaga.storage;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;

/** Selects the {@link ImageStorage} bean by {@code maandhaga.storage.type} (local, the default, or cloudinary). */
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class StorageConfig {

    @Bean
    @ConditionalOnProperty(name = "maandhaga.storage.type", havingValue = "local", matchIfMissing = true)
    ImageStorage localImageStorage(StorageProperties properties) {
        return new LocalImageStorage(properties);
    }

    @Bean
    @ConditionalOnProperty(name = "maandhaga.storage.type", havingValue = "cloudinary")
    Cloudinary cloudinaryClient(StorageProperties properties) {
        StorageProperties.Cloudinary c = properties.getCloudinary();
        if (isBlank(c.getCloudName()) || isBlank(c.getApiKey()) || isBlank(c.getApiSecret())) {
            throw new IllegalStateException("IMAGE_STORAGE=cloudinary requires CLOUDINARY_CLOUD_NAME, "
                    + "CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET");
        }
        return new Cloudinary(ObjectUtils.asMap(
                "cloud_name", c.getCloudName(),
                "api_key", c.getApiKey(),
                "api_secret", c.getApiSecret(),
                "secure", true));
    }

    @Bean
    @ConditionalOnProperty(name = "maandhaga.storage.type", havingValue = "cloudinary")
    ImageStorage cloudinaryImageStorage(Cloudinary cloudinary, StorageProperties properties) {
        return new CloudinaryImageStorage(cloudinary, properties);
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
