-- V10: SEED reference data (roles, sizes, colours, default settings, homepage sections, menus, CMS pages,
-- top-level categories). Every value here is an editable default or an explicit placeholder: edit it from
-- the admin panel. Sample products, banners and testimonials are NOT seeded here (see DevDataSeeder).

-- Roles -------------------------------------------------------------------------------------------------
INSERT INTO roles (name) VALUES ('CUSTOMER'), ('ADMIN'), ('SUPER_ADMIN');

-- Sizes -------------------------------------------------------------------------------------------------
INSERT INTO product_sizes (label, sort_order) VALUES
    ('XS', 10), ('S', 20), ('M', 30), ('L', 40), ('XL', 50), ('XXL', 60), ('3XL', 70), ('FREE', 80);

-- Colours -----------------------------------------------------------------------------------------------
INSERT INTO product_colors (name, hex_code) VALUES
    ('Ivory', '#FFFFF0'),
    ('Beige', '#F5F0E8'),
    ('Nude', '#D8C3B0'),
    ('Black', '#1A1A1A'),
    ('White', '#FFFFFF'),
    ('Maroon', '#800000'),
    ('Red', '#C0392B'),
    ('Pink', '#E8A0B4'),
    ('Peach', '#F6C6A8'),
    ('Mustard', '#D4A017'),
    ('Yellow', '#F2D15C'),
    ('Orange', '#E08A3C'),
    ('Green', '#3F7D4E'),
    ('Olive', '#6B6B2F'),
    ('Teal', '#2A7F80'),
    ('Navy', '#1F2A44'),
    ('Blue', '#3A6EA5'),
    ('Purple', '#6C4A8C'),
    ('Lavender', '#B9A7D6'),
    ('Grey', '#8A8A8A'),
    ('Gold', '#C9A24B');

-- Default business / site settings (PLAN section 4). Scalars are stored raw ("1999", "true", text);
-- structured values (theme.colors) are stored as JSON text. SiteSettingsService supplies the same defaults
-- when a key is missing.
INSERT INTO site_settings (setting_key, setting_value, setting_group) VALUES
    ('shipping.freeThreshold', '1999', 'shipping'),
    ('shipping.flatRate', '99', 'shipping'),
    ('cod.enabled', 'true', 'cod'),
    ('cod.fee', '49', 'cod'),
    ('cod.maxOrderAmount', '10000', 'cod'),
    ('payments.online.enabled', 'false', 'payments'),
    ('returns.windowDays', '7', 'returns'),
    ('cancellation.customerAllowedUntil', 'PROCESSING', 'cancellation'),
    ('tax.pricesInclusive', 'true', 'tax'),
    ('tax.gstRatePercent', '5', 'tax'),
    ('checkout.maxQtyPerItem', '10', 'checkout'),
    ('inventory.lowStockThreshold', '5', 'inventory'),
    ('brand.name', 'MAANDHAGA', 'brand'),
    ('brand.tagline', 'Elegance Woven in Tradition.', 'brand'),
    ('brand.logoUrl', '/placeholders/logo.svg', 'brand'),
    ('brand.faviconUrl', '/placeholders/favicon.svg', 'brand'),
    ('theme.colors', '{"white":"#FFFFFF","beige":"#F5F0E8","nude":"#D8C3B0","charcoal":"#252525","muted":"#777777"}', 'theme'),
    ('announcement.text', 'Free shipping on orders above ₹1,999', 'announcement'),
    ('announcement.link', '/shop', 'announcement'),
    ('announcement.enabled', 'true', 'announcement'),
    ('contact.email', 'care@maandhaga.example', 'contact'),
    ('contact.phone', '+91 00000 00000', 'contact'),
    ('contact.address', 'Placeholder address - update under Admin > Settings', 'contact'),
    ('social.instagram', '', 'social'),
    ('social.facebook', '', 'social'),
    ('social.pinterest', '', 'social'),
    ('social.youtube', '', 'social'),
    ('social.whatsapp', '', 'social'),
    ('seo.defaultTitle', 'MAANDHAGA | Elegance Woven in Tradition', 'seo'),
    ('seo.defaultDescription', 'Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.', 'seo'),
    ('newsletter.title', 'Join the MAANDHAGA circle', 'newsletter'),
    ('newsletter.subtitle', 'Be the first to know about new arrivals and festive edits.', 'newsletter');

-- Homepage sections (order = sort_order). config is section-specific JSON read by HomeService.
INSERT INTO homepage_sections (section_key, title, subtitle, sort_order, visible, config) VALUES
    ('categories',   'Shop by Category',    'Find your perfect style',                    10, TRUE, '{"limit": 8}'),
    ('new_arrivals', 'New Arrivals',        'Fresh from our latest collection',           20, TRUE, '{"limit": 8}'),
    ('best_sellers', 'Best Sellers',        'Loved by our customers',                     30, TRUE, '{"limit": 8}'),
    ('collections',  'Curated Collections', 'Thoughtfully put together for you',          40, TRUE, '{"limit": 4}'),
    ('festive',      'Festive Edit',        'Celebrate every occasion in style',          50, TRUE, '{"limit": 8}'),
    ('testimonials', 'Words from Our Customers', 'What our customers say',                60, TRUE, '{"limit": 6}'),
    ('newsletter',   'Stay in Touch',       'Subscribe for new arrivals and offers',      70, TRUE, '{}');

-- Top-level categories ----------------------------------------------------------------------------------
INSERT INTO categories (name, slug, parent_id, description, sort_order, active, show_on_home) VALUES
    ('Kurtis',                    'kurtis',                    NULL, 'Everyday and occasion kurtis.',                  10, TRUE, TRUE),
    ('Ethnic Suits',              'ethnic-suits',              NULL, 'Salwar suits, palazzo sets and more.',           20, TRUE, TRUE),
    ('Dresses',                   'dresses',                   NULL, 'Ethnic-inspired dresses.',                       30, TRUE, TRUE),
    ('Co-ord Sets',               'co-ord-sets',               NULL, 'Matching ethnic co-ord sets.',                   40, TRUE, TRUE),
    ('Sarees',                    'sarees',                    NULL, 'Sarees for every occasion.',                     50, TRUE, TRUE),
    ('Festive Collection',        'festive-collection',        NULL, 'Statement pieces for festivals and weddings.',   60, TRUE, TRUE),
    ('Everyday Ethnic Wear',      'everyday-ethnic-wear',      NULL, 'Comfortable ethnic wear for daily wear.',        70, TRUE, TRUE),
    ('Accessories & Jewellery',   'accessories-jewellery',     NULL, 'Jewellery and accessories to complete the look.',80, TRUE, TRUE);

-- Menus -------------------------------------------------------------------------------------------------
INSERT INTO menu_items (menu, label, url, sort_order, active, open_in_new_tab) VALUES
    ('HEADER', 'Shop',          '/shop',                                 10, TRUE, FALSE),
    ('HEADER', 'New Arrivals',  '/shop?sort=newest',                     20, TRUE, FALSE),
    ('HEADER', 'Kurtis',        '/shop?category=kurtis',                 30, TRUE, FALSE),
    ('HEADER', 'Sarees',        '/shop?category=sarees',                 40, TRUE, FALSE),
    ('HEADER', 'Festive',       '/shop?category=festive-collection',     50, TRUE, FALSE),
    ('HEADER', 'About',         '/pages/about',                          60, TRUE, FALSE),
    ('FOOTER_SHOP', 'All Products',         '/shop',                               10, TRUE, FALSE),
    ('FOOTER_SHOP', 'New Arrivals',         '/shop?sort=newest',                   20, TRUE, FALSE),
    ('FOOTER_SHOP', 'Kurtis',               '/shop?category=kurtis',               30, TRUE, FALSE),
    ('FOOTER_SHOP', 'Ethnic Suits',         '/shop?category=ethnic-suits',         40, TRUE, FALSE),
    ('FOOTER_SHOP', 'Sarees',               '/shop?category=sarees',               50, TRUE, FALSE),
    ('FOOTER_SHOP', 'Festive Collection',   '/shop?category=festive-collection',   60, TRUE, FALSE),
    ('FOOTER_HELP', 'Shipping Policy', '/pages/shipping-policy', 10, TRUE, FALSE),
    ('FOOTER_HELP', 'Return Policy',   '/pages/return-policy',   20, TRUE, FALSE),
    ('FOOTER_HELP', 'Contact Us',      '/pages/contact',         30, TRUE, FALSE),
    ('FOOTER_COMPANY', 'About Us',          '/pages/about',          10, TRUE, FALSE),
    ('FOOTER_COMPANY', 'Privacy Policy',    '/pages/privacy-policy', 20, TRUE, FALSE),
    ('FOOTER_COMPANY', 'Terms & Conditions','/pages/terms',          30, TRUE, FALSE);

-- CMS pages: PLACEHOLDER text only. It is not legal advice and must be replaced by the business owner
-- (Admin > CMS > Pages) before launch.
INSERT INTO cms_pages (slug, title, body_html, seo_title, seo_description, published) VALUES
    ('shipping-policy', 'Shipping Policy',
     '<p><strong>PLACEHOLDER CONTENT - replace before launch.</strong> This text is a temporary placeholder and is not a legal document.</p><p>Describe delivery timelines, shipping charges, serviceable pincodes and courier partners here.</p>',
     'Shipping Policy | MAANDHAGA', 'Shipping information for MAANDHAGA orders.', TRUE),
    ('return-policy', 'Return Policy',
     '<p><strong>PLACEHOLDER CONTENT - replace before launch.</strong> This text is a temporary placeholder and is not a legal document.</p><p>Describe the return window, eligible items, the return process and how refunds are issued here.</p>',
     'Return Policy | MAANDHAGA', 'Return and refund information for MAANDHAGA orders.', TRUE),
    ('privacy-policy', 'Privacy Policy',
     '<p><strong>PLACEHOLDER CONTENT - replace before launch.</strong> This text is a temporary placeholder and is not a legal document.</p><p>Describe what personal data you collect, how it is used and stored, and how customers can contact you about it.</p>',
     'Privacy Policy | MAANDHAGA', 'How MAANDHAGA handles your personal information.', TRUE),
    ('terms', 'Terms & Conditions',
     '<p><strong>PLACEHOLDER CONTENT - replace before launch.</strong> This text is a temporary placeholder and is not a legal document.</p><p>Describe the terms of use, ordering and payment terms, and liability here.</p>',
     'Terms & Conditions | MAANDHAGA', 'Terms and conditions for shopping at MAANDHAGA.', TRUE),
    ('about', 'About MAANDHAGA',
     '<p><strong>PLACEHOLDER CONTENT - replace before launch.</strong></p><p>MAANDHAGA offers timeless Indian ethnic wear, thoughtfully curated for every occasion. Tell your brand story here.</p>',
     'About Us | MAANDHAGA', 'About MAANDHAGA, premium Indian ethnic wear.', TRUE),
    ('contact', 'Contact Us',
     '<p><strong>PLACEHOLDER CONTENT - replace before launch.</strong></p><p>Add your customer-care e-mail, phone number, address and support hours here.</p>',
     'Contact Us | MAANDHAGA', 'Get in touch with MAANDHAGA customer care.', TRUE);
