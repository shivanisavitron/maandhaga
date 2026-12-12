package com.maandhaga.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Product;
import com.maandhaga.repository.MediaAssetRepository;

/** Product image upload/ordering/deletion and the media library (real LocalImageStorage under UPLOAD_DIR). */
class CatalogAdminMediaApiTest extends AbstractAdminCatalogTest {

    @Autowired MediaAssetRepository mediaAssetRepository;

    private MockMultipartFile image(String field, String name) {
        return new MockMultipartFile(field, name, "image/png", png(24, 24));
    }

    private JsonNode upload(Product p, String... names) throws Exception {
        var req = multipart("/api/v1/admin/products/" + p.getId() + "/images");
        for (String n : names) {
            req.file(image("files", n));
        }
        return data(mvc.perform(asAdmin(req)).andExpect(status().isCreated()).andReturn());
    }

    private void deleteAllImages(Product p) throws Exception {
        JsonNode product = data(mvc.perform(asAdmin(get("/api/v1/admin/products/" + p.getId()))).andReturn());
        List<Long> ids = new ArrayList<>();
        product.get("images").forEach(i -> ids.add(i.get("id").asLong()));
        for (Long id : ids) {
            mvc.perform(asAdmin(delete("/api/v1/admin/products/" + p.getId() + "/images/" + id)))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void uploadsSeveralImagesAndMakesTheFirstOnePrimary() throws Exception {
        Product p = newProduct(category, "Gallery " + tag, "1000", "800", null);
        long before = mediaAssetRepository.count();
        JsonNode result = upload(p, "front.png", "back.png");
        try {
            JsonNode images = result.get("images");
            assertThat(images).hasSize(2);
            assertThat(images.get(0).get("primary").asBoolean()).isTrue();
            assertThat(images.get(1).get("primary").asBoolean()).isFalse();
            assertThat(images.get(0).get("sortOrder").asInt()).isLessThan(images.get(1).get("sortOrder").asInt());
            assertThat(images.get(0).get("url").asText()).startsWith("/media/products/").endsWith(".png");
            assertThat(images.get(0).get("mediaAssetId").asLong()).isPositive();
            assertThat(mediaAssetRepository.count()).isEqualTo(before + 2);

            var asset = mediaAssetRepository.findById(images.get(0).get("mediaAssetId").asLong()).orElseThrow();
            assertThat(asset.getWidth()).isEqualTo(24);
            assertThat(asset.getContentType()).isEqualTo("image/png");
            assertThat(asset.getOriginalFilename()).isEqualTo("front.png");
            assertThat(asset.getUploadedBy().getId()).isEqualTo(admin.id());
        } finally {
            deleteAllImages(p);
        }
        assertThat(mediaAssetRepository.count()).as("assets and files are removed with their images").isEqualTo(before);
    }

    @Test
    void editsPrimaryColourReordersAndDeletesImages() throws Exception {
        Product p = newProduct(category, "Gallery2 " + tag, "1000", "800", null);
        JsonNode result = upload(p, "a.png", "b.png", "c.png");
        try {
            JsonNode images = result.get("images");
            long a = images.get(0).get("id").asLong();
            long b = images.get(1).get("id").asLong();
            long c = images.get(2).get("id").asLong();

            JsonNode afterPrimary = data(mvc.perform(jsonBody(patch("/api/v1/admin/products/" + p.getId()
                    + "/images/" + c), Map.of("primary", true, "colorId", colorRed, "altText", "Red back view")))
                    .andExpect(status().isOk()).andReturn());
            assertThat(afterPrimary.get("images").get(0).get("id").asLong()).as("primary comes first").isEqualTo(c);
            assertThat(afterPrimary.get("images").get(0).get("colorId").asLong()).isEqualTo(colorRed);
            assertThat(afterPrimary.get("images").get(0).get("altText").asText()).isEqualTo("Red back view");
            long primaries = 0;
            for (JsonNode n : afterPrimary.get("images")) {
                primaries += n.get("primary").asBoolean() ? 1 : 0;
            }
            assertThat(primaries).isEqualTo(1);

            mvc.perform(jsonBody(patch("/api/v1/admin/products/" + p.getId() + "/images/" + c),
                    Map.of("clearColor", true)))
                    .andExpect(status().isOk());
            assertThat(imageRepository.findById(c).orElseThrow().getColor()).isNull();

            JsonNode reordered = data(mvc.perform(jsonBody(put("/api/v1/admin/products/" + p.getId() + "/images/order"),
                    Map.of("imageIds", List.of(b, a, c)))).andExpect(status().isOk()).andReturn());
            List<Long> bySort = new ArrayList<>();
            reordered.get("images").forEach(n -> bySort.add(n.get("id").asLong()));
            assertThat(bySort).as("primary c first, then sort order b, a").containsExactly(c, b, a);

            mvc.perform(jsonBody(put("/api/v1/admin/products/" + p.getId() + "/images/order"),
                    Map.of("imageIds", List.of(b, a))))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_ORDER"));

            // deleting the primary promotes another image
            JsonNode afterDelete = data(mvc.perform(asAdmin(delete("/api/v1/admin/products/" + p.getId()
                    + "/images/" + c))).andExpect(status().isOk()).andReturn());
            assertThat(afterDelete.get("images")).hasSize(2);
            assertThat(afterDelete.get("images").get(0).get("primary").asBoolean()).isTrue();
            mvc.perform(asAdmin(delete("/api/v1/admin/products/" + p.getId() + "/images/" + c)))
                    .andExpect(status().isNotFound());
        } finally {
            deleteAllImages(p);
        }
    }

    @Test
    void rejectsNonImagesAndUnknownProducts() throws Exception {
        Product p = newProduct(category, "Gallery3 " + tag, "1000", "800", null);
        MockMultipartFile svg = new MockMultipartFile("files", "x.svg", "image/svg+xml",
                "<svg xmlns=\"http://www.w3.org/2000/svg\"/>".getBytes(StandardCharsets.UTF_8));
        mvc.perform(asAdmin(multipart("/api/v1/admin/products/" + p.getId() + "/images").file(svg)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("IMAGE_INVALID_TYPE"));
        MockMultipartFile fake = new MockMultipartFile("files", "x.png", "image/png", "not an image".getBytes());
        mvc.perform(asAdmin(multipart("/api/v1/admin/products/" + p.getId() + "/images").file(fake)))
                .andExpect(status().isBadRequest());
        mvc.perform(asAdmin(multipart("/api/v1/admin/products/" + p.getId() + "/images")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("IMAGE_EMPTY"));
        mvc.perform(asAdmin(multipart("/api/v1/admin/products/987654321/images").file(image("files", "a.png"))))
                .andExpect(status().isNotFound());
        mvc.perform(asAdmin(multipart("/api/v1/admin/products/" + p.getId() + "/images").file(image("files", "a.png"))
                .param("colorId", "987654321")))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("COLOR_NOT_FOUND"));
        assertThat(imageRepository.countByProductId(p.getId())).isZero();
    }

    @Test
    void mediaLibraryUploadListAndDelete() throws Exception {
        MvcResult up = mvc.perform(asAdmin(multipart("/api/v1/admin/media").file(image("file", "lib.png"))
                .param("altText", "Library image"))).andExpect(status().isCreated()).andReturn();
        JsonNode asset = data(up);
        long id = asset.get("id").asLong();
        assertThat(asset.get("url").asText()).startsWith("/media/library/");
        assertThat(asset.get("storage").asText()).isEqualTo("LOCAL");
        assertThat(asset.get("width").asInt()).isEqualTo(24);
        assertThat(asset.get("altText").asText()).isEqualTo("Library image");

        MvcResult list = mvc.perform(asAdmin(get("/api/v1/admin/media").param("size", "5")))
                .andExpect(status().isOk()).andReturn();
        assertThat(data(list).get("items").get(0).get("id").asLong()).as("newest first").isEqualTo(id);

        mvc.perform(asAdmin(delete("/api/v1/admin/media/" + id))).andExpect(status().isOk());
        assertThat(mediaAssetRepository.findById(id)).isEmpty();
        mvc.perform(asAdmin(delete("/api/v1/admin/media/" + id)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("MEDIA_NOT_FOUND"));
        mvc.perform(asAdmin(multipart("/api/v1/admin/media"))).andExpect(status().isBadRequest());
    }

    @Test
    void mediaInUseCannotBeDeleted() throws Exception {
        Product p = newProduct(category, "Gallery4 " + tag, "1000", "800", null);
        JsonNode asset = data(mvc.perform(asAdmin(multipart("/api/v1/admin/media").file(image("file", "use.png"))))
                .andExpect(status().isCreated()).andReturn());
        long assetId = asset.get("id").asLong();
        try {
            JsonNode attached = data(mvc.perform(jsonBody(post("/api/v1/admin/products/" + p.getId() + "/images/attach"),
                    Map.of("mediaAssetId", assetId, "altText", "From library")))
                    .andExpect(status().isCreated()).andReturn());
            assertThat(attached.get("images")).hasSize(1);
            assertThat(attached.get("images").get(0).get("url").asText()).isEqualTo(asset.get("url").asText());
            assertThat(attached.get("images").get(0).get("primary").asBoolean()).isTrue();

            mvc.perform(asAdmin(delete("/api/v1/admin/media/" + assetId)))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("MEDIA_IN_USE"));
            assertThat(mediaAssetRepository.findById(assetId)).isPresent();

            // used as a category image: still in use after the product image is removed
            var cat = newCategory("Pic", null, true);
            cat.setImageUrl(asset.get("url").asText());
            categoryRepository.saveAndFlush(cat);
            mvc.perform(asAdmin(delete("/api/v1/admin/products/" + p.getId() + "/images/"
                    + attached.get("images").get(0).get("id").asLong()))).andExpect(status().isOk());
            assertThat(mediaAssetRepository.findById(assetId)).as("category still references it").isPresent();
            mvc.perform(asAdmin(delete("/api/v1/admin/media/" + assetId))).andExpect(status().isConflict());

            cat.setImageUrl(null);
            categoryRepository.saveAndFlush(cat);
            mvc.perform(asAdmin(delete("/api/v1/admin/media/" + assetId))).andExpect(status().isOk());
        } finally {
            mediaAssetRepository.findById(assetId).ifPresent(a -> {
                try {
                    mvc.perform(asAdmin(delete("/api/v1/admin/media/" + assetId)));
                } catch (Exception ignored) {
                    // best effort cleanup of the stored file
                }
            });
        }
    }

    @Test
    void attachingAnUnknownAssetIs404() throws Exception {
        Product p = newProduct(category, "Gallery5 " + tag, "1000", "800", null);
        mvc.perform(jsonBody(post("/api/v1/admin/products/" + p.getId() + "/images/attach"),
                Map.of("mediaAssetId", 987654321L)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("MEDIA_NOT_FOUND"));
    }
}
