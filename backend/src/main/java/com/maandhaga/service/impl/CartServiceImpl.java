package com.maandhaga.service.impl;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.CartItemRequest;
import com.maandhaga.dto.request.PricingLine;
import com.maandhaga.dto.response.CartDto;
import com.maandhaga.dto.response.CartMergeResultDto;
import com.maandhaga.dto.response.PricingResult;
import com.maandhaga.entity.Cart;
import com.maandhaga.entity.CartItem;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.exception.UnauthorizedException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.repository.CartItemRepository;
import com.maandhaga.repository.CartRepository;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.UserLockRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.CartService;
import com.maandhaga.service.PricingService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;

@Service
@Transactional
public class CartServiceImpl implements CartService {

    /** The cart_items.quantity CHECK of the schema (1..99) is a hard ceiling above the business setting. */
    private static final int HARD_MAX_QTY = 99;

    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final UserLockRepository userLockRepository;
    private final UserRepository userRepository;
    private final ProductVariantRepository variantRepository;
    private final InventoryRepository inventoryRepository;
    private final ProductImageRepository imageRepository;
    private final CouponRepository couponRepository;
    private final PricingService pricingService;
    private final SiteSettingsService settings;

    public CartServiceImpl(CartRepository cartRepository, CartItemRepository cartItemRepository,
            UserLockRepository userLockRepository, UserRepository userRepository,
            ProductVariantRepository variantRepository, InventoryRepository inventoryRepository,
            ProductImageRepository imageRepository, CouponRepository couponRepository,
            PricingService pricingService, SiteSettingsService settings) {
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.userLockRepository = userLockRepository;
        this.userRepository = userRepository;
        this.variantRepository = variantRepository;
        this.inventoryRepository = inventoryRepository;
        this.imageRepository = imageRepository;
        this.couponRepository = couponRepository;
        this.pricingService = pricingService;
        this.settings = settings;
    }

    // ---- queries ----------------------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public CartDto get() {
        long userId = CurrentUser.requireId();
        return cartRepository.findWithCouponByUserId(userId).map(c -> build(c, userId))
                .orElseGet(() -> emptyCart(userId));
    }

    // ---- mutations --------------------------------------------------------------------------------------

    @Override
    public CartDto addItem(CartItemRequest request) {
        long userId = CurrentUser.requireId();
        Cart cart = lockedCart(userId);
        ProductVariant variant = variantRepository.findWithDetailsById(request.variantId())
                .orElseThrow(() -> new NotFoundException("VARIANT_NOT_FOUND", "This item does not exist"));
        requireSellable(variant);
        CartItem item = cartItemRepository.findByCartIdAndVariantId(cart.getId(), variant.getId()).orElse(null);
        int newQuantity = (item == null ? 0 : item.getQuantity()) + request.quantity();
        requireQuantityAllowed(newQuantity, availableOf(variant.getId()));
        if (item == null) {
            item = new CartItem();
            item.setCart(cart);
            item.setVariant(variant);
        }
        item.setQuantity(newQuantity);
        cartItemRepository.saveAndFlush(item);
        return build(cart, userId);
    }

    @Override
    public CartDto updateItem(long itemId, int quantity) {
        long userId = CurrentUser.requireId();
        lockUser(userId);
        CartItem item = ownedItem(itemId, userId);
        if (quantity > item.getQuantity()) {
            ProductVariant variant = variantRepository.findWithDetailsById(item.getVariant().getId())
                    .orElseThrow(() -> new NotFoundException("VARIANT_NOT_FOUND", "This item does not exist"));
            requireSellable(variant);
            requireQuantityAllowed(quantity, availableOf(variant.getId()));
        }
        item.setQuantity(quantity);
        cartItemRepository.saveAndFlush(item);
        return buildFor(userId);
    }

    @Override
    public CartDto removeItem(long itemId) {
        long userId = CurrentUser.requireId();
        lockUser(userId);
        CartItem item = ownedItem(itemId, userId);
        cartItemRepository.delete(item);
        cartItemRepository.flush();
        return buildFor(userId);
    }

    @Override
    public CartDto applyCoupon(String code) {
        long userId = CurrentUser.requireId();
        Cart cart = lockedCart(userId);
        List<PricingLine> lines = pricingLines(cartItemRepository.findByCartIdOrderByIdAsc(cart.getId()));
        PricingResult priced = pricingService.price(lines, code, userId, null); // strict: throws COUPON_*
        cart.setCoupon(couponRepository.getReferenceById(priced.appliedCoupon().couponId()));
        cartRepository.saveAndFlush(cart);
        return build(cart, userId);
    }

    @Override
    public CartDto removeCoupon() {
        long userId = CurrentUser.requireId();
        Cart cart = lockedCart(userId);
        cart.setCoupon(null);
        cartRepository.saveAndFlush(cart);
        return build(cart, userId);
    }

    @Override
    public CartMergeResultDto merge(List<CartItemRequest> guestItems) {
        long userId = CurrentUser.requireId();
        Cart cart = lockedCart(userId);

        // One entry per variant; the largest guest quantity wins (a repeated payload therefore changes nothing).
        Map<Long, Integer> wanted = new LinkedHashMap<>();
        for (CartItemRequest r : guestItems == null ? List.<CartItemRequest>of() : guestItems) {
            wanted.merge(r.variantId(), r.quantity(), Math::max);
        }
        Map<Long, ProductVariant> variants = new HashMap<>();
        Map<Long, Integer> available = new HashMap<>();
        if (!wanted.isEmpty()) {
            for (ProductVariant v : variantRepository.findWithDetailsByIdIn(wanted.keySet())) {
                variants.put(v.getId(), v);
            }
            if (!variants.isEmpty()) {
                for (Inventory inv : inventoryRepository.findByVariantIdIn(variants.keySet())) {
                    available.put(inv.getVariant().getId(), Math.max(0, inv.available()));
                }
            }
        }
        Map<Long, CartItem> existing = cartItemRepository.findByCartIdOrderByIdAsc(cart.getId()).stream()
                .collect(Collectors.toMap(ci -> ci.getVariant().getId(), ci -> ci));
        int cap = maxQuantityPerItem();

        List<CartMergeResultDto.Entry> merged = new ArrayList<>();
        List<CartMergeResultDto.Entry> skipped = new ArrayList<>();
        for (Map.Entry<Long, Integer> w : wanted.entrySet()) {
            Long variantId = w.getKey();
            int guestQty = w.getValue();
            ProductVariant v = variants.get(variantId);
            if (v == null) {
                skipped.add(new CartMergeResultDto.Entry(variantId, guestQty, 0, "VARIANT_NOT_FOUND"));
                continue;
            }
            if (!isSellable(v)) {
                skipped.add(new CartMergeResultDto.Entry(variantId, guestQty, 0, "PRODUCT_UNAVAILABLE"));
                continue;
            }
            int stock = available.getOrDefault(variantId, 0);
            if (stock <= 0) {
                skipped.add(new CartMergeResultDto.Entry(variantId, guestQty, 0, "OUT_OF_STOCK"));
                continue;
            }
            CartItem item = existing.get(variantId);
            int current = item == null ? 0 : item.getQuantity();
            if (guestQty <= current) {
                merged.add(new CartMergeResultDto.Entry(variantId, guestQty, current, null)); // idempotent no-op
                continue;
            }
            int allowed = Math.min(cap, stock);
            int finalQty = Math.max(current, Math.min(guestQty, allowed));
            String reason = null;
            if (finalQty < guestQty) {
                reason = stock <= cap ? "INSUFFICIENT_STOCK" : "MAX_QUANTITY_EXCEEDED";
            }
            if (finalQty > current) {
                if (item == null) {
                    item = new CartItem();
                    item.setCart(cart);
                    item.setVariant(v);
                }
                item.setQuantity(finalQty);
                cartItemRepository.save(item);
            }
            merged.add(new CartMergeResultDto.Entry(variantId, guestQty, finalQty, reason));
        }
        cartItemRepository.flush();
        return new CartMergeResultDto(build(cart, userId), merged, skipped);
    }

    @Override
    public void clear(long userId) {
        cartRepository.findByUserId(userId).ifPresent(cart -> {
            cartItemRepository.deleteAll(cartItemRepository.findByCartIdOrderByIdAsc(cart.getId()));
            cart.setCoupon(null);
            cartRepository.saveAndFlush(cart);
        });
    }

    // ---- helpers ----------------------------------------------------------------------------------------

    /** Serializes this user's cart/wishlist mutations (row lock on the user). */
    private void lockUser(long userId) {
        userLockRepository.lockById(userId)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));
    }

    /** Locks the user, then finds or creates the cart (coupon loaded). */
    private Cart lockedCart(long userId) {
        lockUser(userId);
        return cartRepository.findWithCouponByUserId(userId).orElseGet(() -> {
            Cart cart = new Cart();
            cart.setUser(userRepository.getReferenceById(userId));
            return cartRepository.saveAndFlush(cart);
        });
    }

    private CartItem ownedItem(long itemId, long userId) {
        return cartItemRepository.findByIdAndCartUserId(itemId, userId)
                .orElseThrow(() -> new NotFoundException("CART_ITEM_NOT_FOUND", "Cart item not found"));
    }

    private int maxQuantityPerItem() {
        return Math.max(1, Math.min(settings.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM), HARD_MAX_QTY));
    }

    private int availableOf(Long variantId) {
        return inventoryRepository.findByVariantId(variantId).map(i -> Math.max(0, i.available())).orElse(0);
    }

    private static boolean isSellable(ProductVariant v) {
        return v.isActive() && v.getProduct().getStatus() == ProductStatus.ACTIVE;
    }

    private static void requireSellable(ProductVariant v) {
        if (!isSellable(v)) {
            throw new BusinessRuleException("PRODUCT_UNAVAILABLE", "This item is no longer available");
        }
    }

    private void requireQuantityAllowed(int quantity, int available) {
        if (available <= 0) {
            throw new BusinessRuleException("OUT_OF_STOCK", "This item is out of stock");
        }
        if (quantity > available) {
            throw new BusinessRuleException("INSUFFICIENT_STOCK", "Only " + available + " left in stock");
        }
        int max = maxQuantityPerItem();
        if (quantity > max) {
            throw new BusinessRuleException("MAX_QUANTITY_EXCEEDED",
                    "You can buy at most " + max + " of this item per order");
        }
    }

    private static List<PricingLine> pricingLines(List<CartItem> items) {
        return items.stream().map(ci -> new PricingLine(ci.getVariant().getId(), ci.getQuantity())).toList();
    }

    private CartDto buildFor(long userId) {
        return cartRepository.findWithCouponByUserId(userId).map(c -> build(c, userId))
                .orElseGet(() -> emptyCart(userId));
    }

    private CartDto emptyCart(long userId) {
        PricingResult priced = pricingService.priceLenient(List.of(), null, userId, null);
        return new CartDto(null, List.of(), 0, summary(priced));
    }

    private CartDto build(Cart cart, long userId) {
        List<CartItem> items = cartItemRepository.findByCartIdOrderByIdAsc(cart.getId());
        String couponCode = cart.getCoupon() == null ? null : cart.getCoupon().getCode();
        PricingResult priced = pricingService.priceLenient(pricingLines(items), couponCode, userId, null);
        Map<Long, PricingResult.Line> lines = priced.lines().stream()
                .collect(Collectors.toMap(PricingResult.Line::variantId, l -> l, (a, b) -> a));

        List<Long> productIds = items.stream().map(ci -> ci.getVariant().getProduct().getId()).distinct().toList();
        Map<Long, List<ProductImage>> imagesByProduct = new HashMap<>();
        if (!productIds.isEmpty()) {
            imageRepository.findByProductIds(productIds)
                    .forEach(i -> imagesByProduct.computeIfAbsent(i.getProduct().getId(), k -> new ArrayList<>()).add(i));
        }
        int maxQty = maxQuantityPerItem();

        List<CartDto.Item> dtoItems = new ArrayList<>(items.size());
        int itemCount = 0;
        for (CartItem ci : items) {
            ProductVariant v = ci.getVariant();
            Product p = v.getProduct();
            PricingResult.Line line = lines.get(v.getId());
            itemCount += ci.getQuantity();
            String status;
            int maxQuantity;
            if (!line.purchasable()) {
                status = "UNAVAILABLE";
                maxQuantity = 0;
            } else if (line.availableQty() <= 0) {
                status = "OUT_OF_STOCK";
                maxQuantity = 0;
            } else {
                status = line.lowStock() ? "LOW_STOCK" : "IN_STOCK";
                maxQuantity = Math.min(line.availableQty(), maxQty);
            }
            dtoItems.add(new CartDto.Item(ci.getId(), v.getId(), p.getId(), p.getName(), p.getSlug(),
                    imageFor(imagesByProduct.getOrDefault(p.getId(), List.of()), v), v.getSku(),
                    v.getSize().getLabel(), v.getColor().getName(), v.getColor().getHexCode(), ci.getQuantity(),
                    line.unitPrice(), line.mrp(), line.lineTotal(), status, maxQuantity, line.purchasable(),
                    line.warnings()));
        }
        return new CartDto(cart.getId(), List.copyOf(dtoItems), itemCount, summary(priced));
    }

    /** The image of the variant's colour when there is one, else the product's primary / first image. */
    private static String imageFor(List<ProductImage> images, ProductVariant variant) {
        if (images.isEmpty()) {
            return null;
        }
        List<ProductImage> ordered = CatalogMapper.orderImages(images);
        Long colorId = variant.getColor().getId();
        return ordered.stream()
                .filter(i -> i.getColor() != null && colorId.equals(i.getColor().getId()))
                .findFirst().orElse(ordered.get(0)).getUrl();
    }

    private static CartDto.Summary summary(PricingResult r) {
        return new CartDto.Summary(r.subtotal(), r.discount(), r.shipping(), r.codFee(), r.taxIncluded(), r.total(),
                r.freeShippingThreshold(), r.amountToFreeShipping(), r.appliedCoupon(), r.hasIssues());
    }
}
