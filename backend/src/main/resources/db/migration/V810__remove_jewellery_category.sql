-- The shop no longer sells jewellery: drop the seeded "Accessories & Jewellery" category.
-- Guarded so a category that still has products or sub-categories is never deleted (and no product is ever orphaned).
DELETE FROM categories c
WHERE c.slug = 'accessories-jewellery'
  AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)
  AND NOT EXISTS (SELECT 1 FROM categories ch WHERE ch.parent_id = c.id);
