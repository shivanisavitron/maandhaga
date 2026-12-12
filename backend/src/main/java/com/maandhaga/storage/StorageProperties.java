package com.maandhaga.storage;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Binds {@code maandhaga.storage.*}. */
@ConfigurationProperties(prefix = "maandhaga.storage")
public class StorageProperties {

    /** "local" (default) or "cloudinary". */
    private String type = "local";

    /** Directory for locally stored uploads (env UPLOAD_DIR). */
    private String uploadDir = "./uploads";

    /** Maximum accepted image size in bytes (default 5 MB). */
    private long maxFileSizeBytes = 5L * 1024 * 1024;

    private final Cloudinary cloudinary = new Cloudinary();

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getUploadDir() {
        return uploadDir;
    }

    public void setUploadDir(String uploadDir) {
        this.uploadDir = uploadDir;
    }

    public long getMaxFileSizeBytes() {
        return maxFileSizeBytes;
    }

    public void setMaxFileSizeBytes(long maxFileSizeBytes) {
        this.maxFileSizeBytes = maxFileSizeBytes;
    }

    public Cloudinary getCloudinary() {
        return cloudinary;
    }

    public static class Cloudinary {
        private String cloudName;
        private String apiKey;
        private String apiSecret;
        /** Root folder inside the Cloudinary account. */
        private String folder = "maandhaga";

        public String getCloudName() {
            return cloudName;
        }

        public void setCloudName(String cloudName) {
            this.cloudName = cloudName;
        }

        public String getApiKey() {
            return apiKey;
        }

        public void setApiKey(String apiKey) {
            this.apiKey = apiKey;
        }

        public String getApiSecret() {
            return apiSecret;
        }

        public void setApiSecret(String apiSecret) {
            this.apiSecret = apiSecret;
        }

        public String getFolder() {
            return folder;
        }

        public void setFolder(String folder) {
            this.folder = folder;
        }
    }
}
