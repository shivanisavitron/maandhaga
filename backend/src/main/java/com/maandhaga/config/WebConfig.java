package com.maandhaga.config;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.maandhaga.storage.StorageProperties;

/**
 * Serves locally stored uploads at {@code /media/**} from the upload directory. File names are random and never
 * reused, so responses are cacheable for a long time. Bundled placeholders under {@code static/placeholders}
 * are served at {@code /placeholders/**} by Spring Boot's default static resource handling.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final StorageProperties storage;

    public WebConfig(StorageProperties storage) {
        this.storage = storage;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path root = Paths.get(storage.getUploadDir()).toAbsolutePath().normalize();
        String location = root.toUri().toString();
        if (!location.endsWith("/")) {
            location += "/";
        }
        registry.addResourceHandler("/media/**")
                .addResourceLocations(location)
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic().immutable());
    }
}
