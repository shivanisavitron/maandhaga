-- The shop's real logo and favicon replace the bundled SVG placeholders. Only rows still on the old default are changed,
-- so a logo the owner already uploaded in the admin panel is never overwritten.
UPDATE site_settings SET setting_value = '/placeholders/logo.png'
WHERE setting_key = 'brand.logoUrl' AND setting_value = '/placeholders/logo.svg';
UPDATE site_settings SET setting_value = '/placeholders/favicon.png'
WHERE setting_key = 'brand.faviconUrl' AND setting_value = '/placeholders/favicon.svg';
