package com.maandhaga.schema;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;

import com.maandhaga.service.SiteSettingKeys;

/** Proves migrations V1..V10 and V800 applied to a clean database and that the schema has the structure PLAN section 8 asks for. */
class MigrationsTest extends AbstractSchemaTest {

    private static final Set<String> EXPECTED_TABLES = Set.of(
            "users", "roles", "user_roles", "addresses", "refresh_tokens", "password_reset_tokens",
            "categories", "products", "product_images", "product_sizes", "product_colors", "product_variants",
            "inventory", "inventory_movements",
            "carts", "cart_items", "wishlists", "wishlist_items",
            "coupons", "coupon_usage",
            "orders", "order_items", "order_status_history", "payments", "payment_events", "shipments",
            "reviews", "returns", "refunds", "newsletter_subscribers",
            "site_settings", "media_assets", "banners", "homepage_sections", "collections", "collection_products",
            "testimonials", "cms_pages", "menu_items");

    private List<String> tables() {
        return jdbc.queryForList("select table_name from information_schema.tables where table_schema = current_schema() "
                + "and table_type = 'BASE TABLE' and table_name <> 'flyway_schema_history'", String.class);
    }

    @Test
    void allMigrationsAppliedSuccessfullyInOrder() {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select version, success from flyway_schema_history where version is not null "
                        + "and cast(version as integer) < 100 order by cast(version as integer)");
        assertThat(rows).extracting(r -> r.get("version")).containsExactly("1", "2", "3", "4", "5", "6", "7", "8", "9", "10");
        assertThat(rows).allSatisfy(r -> assertThat(String.valueOf(r.get("success"))).isIn("true", "1"));
    }

    @Test
    void hardeningMigrationV800Applied() {
        Boolean ok = jdbc.queryForObject("select success from flyway_schema_history where version = '800'", Boolean.class);
        assertThat(ok).isTrue();
    }

    @Test
    void everyPlannedTableExists() {
        assertThat(tables()).containsAll(EXPECTED_TABLES);
    }

    @Test
    void databaseEncodingIsUtf8() {
        String enc = jdbc.queryForObject("select pg_encoding_to_char(encoding) from pg_database where datname = current_database()",
                String.class);
        assertThat(enc).isEqualTo("UTF8");
    }

    @Test
    void everyTableHasCreatedAtAndUpdatedAtAsTimestamptz3() {
        for (String table : EXPECTED_TABLES) {
            List<String> cols = jdbc.queryForList("select column_name from information_schema.columns where table_schema = current_schema() "
                    + "and table_name = ? and data_type = 'timestamp with time zone' and datetime_precision = 3 "
                    + "and column_name in ('created_at', 'updated_at')", String.class, table);
            assertThat(cols).as("audit columns of %s", table).containsExactlyInAnyOrder("created_at", "updated_at");
        }
    }

    @Test
    void everyTableWithUpdatedAtHasTheSharedUpdatedAtTrigger() {
        List<String> missing = jdbc.queryForList("select c.table_name from information_schema.columns c "
                + "where c.table_schema = current_schema() and c.column_name = 'updated_at' "
                + "and c.table_name <> 'flyway_schema_history' and not exists ("
                + "  select 1 from pg_trigger tg join pg_class cl on cl.oid = tg.tgrelid join pg_proc pr on pr.oid = tg.tgfoid "
                + "  where not tg.tgisinternal and cl.relname = c.table_name and pr.proname = 'set_updated_at' "
                + "  and (tg.tgtype & 2) = 2 and (tg.tgtype & 16) = 16)", String.class);
        assertThat(missing).as("tables without a BEFORE UPDATE set_updated_at trigger").isEmpty();
    }

    @Test
    void updatedAtIsBumpedByPlainSqlUpdatesButExplicitValuesAreKept() {
        Long id = newProduct().getId();
        jdbc.update("update products set updated_at = timestamptz '2020-01-01 00:00:00+00' where id = ?", id);
        assertThat(jdbc.queryForObject("select extract(year from updated_at at time zone 'UTC')::int from products where id = ?",
                Integer.class, id)).as("explicitly set value is preserved").isEqualTo(2020);
        jdbc.update("update products set fabric = 'cotton' where id = ?", id);
        assertThat(jdbc.queryForObject("select extract(year from updated_at at time zone 'UTC')::int from products where id = ?",
                Integer.class, id)).as("plain update bumps updated_at").isGreaterThan(2020);
    }

    @Test
    void everyForeignKeyColumnIsIndexed() {
        Integer fkCount = jdbc.queryForObject("select count(*) from pg_constraint where contype = 'f' "
                + "and connamespace = current_schema()::regnamespace", Integer.class);
        assertThat(fkCount).isGreaterThan(30);
        List<String> unindexed = jdbc.queryForList("select c.conrelid::regclass::text || '.' || a.attname "
                + "from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] "
                + "where c.contype = 'f' and c.connamespace = current_schema()::regnamespace "
                + "and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])", String.class);
        assertThat(unindexed).as("foreign key columns without a leading index").isEmpty();
    }

    @Test
    void moneyColumnsAreNumeric12_2() {
        List<String> wrong = jdbc.queryForList("select table_name || '.' || column_name from information_schema.columns "
                + "where table_schema = current_schema() and column_name in ('mrp', 'sale_price', 'price_override', 'subtotal', "
                + "'discount_amount', 'shipping_amount', 'cod_fee', 'total_amount', 'tax_included', 'unit_price', 'line_total', "
                + "'amount', 'max_discount', 'min_order_amount') "
                + "and not (data_type = 'numeric' and numeric_precision = 12 and numeric_scale = 2)", String.class);
        assertThat(wrong).isEmpty();
    }

    @Test
    void idsAreIdentityColumnsAndFlagsAreBooleans() {
        List<String> notIdentity = jdbc.queryForList("select table_name from information_schema.columns "
                + "where table_schema = current_schema() and column_name = 'id' and table_name <> 'flyway_schema_history' "
                + "and is_identity = 'NO'", String.class);
        assertThat(notIdentity).isEmpty();
        List<String> badFlags = jdbc.queryForList("select table_name || '.' || column_name from information_schema.columns "
                + "where table_schema = current_schema() and column_name in ('active', 'is_default', 'is_featured', 'published', "
                + "'visible', 'email_verified', 'show_on_home', 'open_in_new_tab') and data_type <> 'boolean'", String.class);
        assertThat(badFlags).isEmpty();
    }

    @Test
    void jsonColumnsAreJsonb() {
        List<String> types = jdbc.queryForList("select data_type from information_schema.columns where table_schema = current_schema() "
                + "and ((table_name = 'homepage_sections' and column_name = 'config') "
                + "or (table_name = 'payment_events' and column_name = 'payload'))", String.class);
        assertThat(types).containsExactly("jsonb", "jsonb");
    }

    @Test
    void productsHasSearchIndexesAndCheckConstraints() {
        List<String> gin = jdbc.queryForList("select indexname from pg_indexes where schemaname = current_schema() "
                + "and tablename = 'products' and indexdef like '%USING gin%'", String.class);
        assertThat(gin).contains("idx_products_search_vector", "idx_products_name_trgm", "idx_products_description_trgm");
        List<String> checks = jdbc.queryForList("select constraint_name from information_schema.table_constraints "
                + "where table_schema = current_schema() and constraint_type = 'CHECK'", String.class);
        assertThat(checks).contains("ck_products_sale_price", "ck_inventory_stock", "ck_reviews_rating", "ck_cart_items_quantity");
    }

    @Test
    void caseInsensitiveUniquenessIsEnforcedByLowerIndexes() {
        List<String> lowerUnique = jdbc.queryForList("select indexname from pg_indexes where schemaname = current_schema() "
                + "and indexdef like 'CREATE UNIQUE INDEX%' and indexdef like '%lower(%'", String.class);
        assertThat(lowerUnique).contains("uq_users_email", "uq_coupons_code", "uq_newsletter_subscribers_email",
                "uq_products_slug", "uq_product_variants_sku");
    }

    @Test
    void seedRoles() {
        List<String> roles = jdbc.queryForList("select name from roles", String.class);
        assertThat(roles).containsExactlyInAnyOrder("CUSTOMER", "ADMIN", "SUPER_ADMIN");
    }

    @Test
    void seedSizesAndColours() {
        List<String> sizes = jdbc.queryForList("select label from product_sizes order by sort_order", String.class);
        assertThat(sizes).containsExactly("XS", "S", "M", "L", "XL", "XXL", "3XL", "FREE");
        assertThat(jdbc.queryForObject("select count(*) from product_colors", Integer.class)).isGreaterThanOrEqualTo(15);
    }

    @Test
    void seedTopLevelCategories() {
        List<String> names = jdbc.queryForList("select name from categories where parent_id is null order by sort_order", String.class);
        assertThat(names).containsSubsequence("Kurtis", "Ethnic Suits", "Dresses", "Co-ord Sets", "Sarees",
                "Festive Collection", "Everyday Ethnic Wear");
        assertThat(names).doesNotContain("Accessories & Jewellery");
    }

    @Test
    void seedSiteSettingsMatchJavaDefaultsForEveryKey() {
        Map<String, String> stored = jdbc.query("select setting_key, setting_value from site_settings", rs -> {
            Map<String, String> m = new java.util.HashMap<>();
            while (rs.next()) {
                m.put(rs.getString(1), rs.getString(2));
            }
            return m;
        });
        assertThat(stored.keySet()).containsAll(SiteSettingKeys.DEFAULTS.keySet());
        SiteSettingKeys.DEFAULTS.forEach((k, v) -> assertThat(stored.get(k)).as("seed value of %s", k).isEqualTo(v));
        assertThat(stored.keySet()).containsAll(Set.of("shipping.freeThreshold", "cod.maxOrderAmount", "theme.colors",
                "announcement.text", "newsletter.subtitle", "seo.defaultTitle", "brand.faviconUrl"));
    }

    @Test
    void seedHomepageSectionsMenusAndPages() {
        List<String> keys = jdbc.queryForList("select section_key from homepage_sections order by sort_order", String.class);
        assertThat(keys).containsExactly("categories", "new_arrivals", "best_sellers", "collections", "festive", "testimonials", "newsletter");

        Set<String> menus = jdbc.queryForList("select distinct menu from menu_items", String.class).stream().collect(Collectors.toSet());
        assertThat(menus).contains("HEADER", "FOOTER_SHOP", "FOOTER_HELP", "FOOTER_COMPANY");

        List<String> pages = jdbc.queryForList("select slug from cms_pages", String.class);
        assertThat(pages).contains("shipping-policy", "return-policy", "privacy-policy", "terms", "about", "contact");
        Integer notMarked = jdbc.queryForObject("select count(*) from cms_pages where body_html not like '%PLACEHOLDER%'", Integer.class);
        assertThat(notMarked).isZero();
    }

    @Test
    void homepageConfigIsValidJson() {
        Integer invalid = jdbc.queryForObject("select count(*) from homepage_sections "
                + "where config is not null and jsonb_typeof(config) <> 'object'", Integer.class);
        assertThat(invalid).isZero();
        assertThat(jdbc.queryForObject("select (config ->> 'limit')::int from homepage_sections where section_key = 'categories'",
                Integer.class)).isEqualTo(8);
    }
}
