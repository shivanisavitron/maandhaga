package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import jakarta.persistence.EntityManager;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.CheckoutQuoteRequest;
import com.maandhaga.dto.request.CheckoutRequest;
import com.maandhaga.dto.request.PricingLine;
import com.maandhaga.dto.response.CheckoutQuoteDto;
import com.maandhaga.dto.response.OrderDto;
import com.maandhaga.dto.response.PricingResult;
import com.maandhaga.entity.Address;
import com.maandhaga.entity.Cart;
import com.maandhaga.entity.CartItem;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.ProductImage;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.PaymentStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.exception.UnauthorizedException;
import com.maandhaga.mapper.CatalogMapper;
import com.maandhaga.payment.PaymentGateway;
import com.maandhaga.payment.PaymentService;
import com.maandhaga.payment.PaymentSetup;
import com.maandhaga.repository.AddressRepository;
import com.maandhaga.repository.CartItemRepository;
import com.maandhaga.repository.CartRepository;
import com.maandhaga.repository.CouponRepository;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.OrderIdempotencyRepository;
import com.maandhaga.repository.OrderItemRepository;
import com.maandhaga.repository.OrderRepository;
import com.maandhaga.repository.ProductImageRepository;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.repository.UserLockRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.CartService;
import com.maandhaga.service.CheckoutService;
import com.maandhaga.service.CouponService;
import com.maandhaga.service.InventoryService;
import com.maandhaga.service.OrderMailData;
import com.maandhaga.service.OrderNumberGenerator;
import com.maandhaga.service.OrderService;
import com.maandhaga.service.PricingService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.util.MoneyUtil;

@Service
public class CheckoutServiceImpl implements CheckoutService {

    public static final String CART_EMPTY = "CART_EMPTY";
    public static final String COD_LIMIT_EXCEEDED = "COD_LIMIT_EXCEEDED";
    public static final String ADDRESS_NOT_FOUND = "ADDRESS_NOT_FOUND";

    private static final Pattern IDEMPOTENCY_KEY = Pattern.compile("^[A-Za-z0-9._:\\-]{1,100}$");

    /** What the server-side cart holds: the lines to price and the code of the applied coupon (may be null). */
    private record CartLines(List<PricingLine> lines, String couponCode) {
    }

    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final AddressRepository addressRepository;
    private final UserLockRepository userLockRepository;
    private final PricingService pricingService;
    private final CouponService couponService;
    private final CouponRepository couponRepository;
    private final InventoryService inventoryService;
    private final SiteSettingsService settings;
    private final PaymentService paymentService;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderIdempotencyRepository idempotencyRepository;
    private final OrderNumberGenerator numberGenerator;
    private final OrderService orderService;
    private final OrderAssembler assembler;
    private final OrderNotifier notifier;
    private final CartService cartService;
    private final ProductImageRepository imageRepository;
    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final InventoryRepository inventoryRepository;
    private final EntityManager entityManager;

    public CheckoutServiceImpl(CartRepository cartRepository, CartItemRepository cartItemRepository,
            AddressRepository addressRepository, UserLockRepository userLockRepository,
            PricingService pricingService, CouponService couponService, CouponRepository couponRepository,
            InventoryService inventoryService, SiteSettingsService settings, PaymentService paymentService,
            OrderRepository orderRepository, OrderItemRepository orderItemRepository,
            OrderIdempotencyRepository idempotencyRepository, OrderNumberGenerator numberGenerator,
            OrderService orderService, OrderAssembler assembler, OrderNotifier notifier, CartService cartService,
            ProductImageRepository imageRepository, ProductRepository productRepository,
            ProductVariantRepository variantRepository, InventoryRepository inventoryRepository,
            EntityManager entityManager) {
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.addressRepository = addressRepository;
        this.userLockRepository = userLockRepository;
        this.pricingService = pricingService;
        this.couponService = couponService;
        this.couponRepository = couponRepository;
        this.inventoryService = inventoryService;
        this.settings = settings;
        this.paymentService = paymentService;
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.numberGenerator = numberGenerator;
        this.orderService = orderService;
        this.assembler = assembler;
        this.notifier = notifier;
        this.cartService = cartService;
        this.imageRepository = imageRepository;
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
        this.inventoryRepository = inventoryRepository;
        this.entityManager = entityManager;
    }

    // ---- quote ----------------------------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public CheckoutQuoteDto quote(CheckoutQuoteRequest request) {
        long userId = CurrentUser.requireId();
        PaymentMethod method = request == null || request.paymentMethod() == null
                ? PaymentMethod.COD : request.paymentMethod();
        if (request != null && request.addressId() != null) {
            loadAddress(userId, request.addressId()); // 404 for a missing / foreign address
        }
        CartLines cart = loadCart(userId);
        // lenient on purpose: a quote must still price the cart when the applied coupon went bad (reported below)
        PricingResult r = pricingService.priceLenient(cart.lines(), cart.couponCode(), userId, method);

        List<CheckoutQuoteDto.Blocker> blockers = new ArrayList<>();
        if (cart.lines().isEmpty()) {
            blockers.add(new CheckoutQuoteDto.Blocker(CART_EMPTY, "Your cart is empty"));
        }
        for (PricingResult.Line line : r.lines()) {
            for (PricingResult.Warning w : line.warnings()) {
                blockers.add(new CheckoutQuoteDto.Blocker(w.code(), lineMessage(line, w)));
            }
        }
        PricingResult.AppliedCoupon coupon = r.appliedCoupon();
        if (coupon != null && !coupon.valid()) {
            blockers.add(new CheckoutQuoteDto.Blocker(coupon.reasonCode(), coupon.reasonMessage()));
        }
        BusinessRuleException unavailable = paymentService.unavailability(method);
        if (unavailable != null) {
            blockers.add(new CheckoutQuoteDto.Blocker(unavailable.getCode(), unavailable.getMessage()));
        } else if (method == PaymentMethod.COD && exceedsCodLimit(r.total())) {
            blockers.add(new CheckoutQuoteDto.Blocker(COD_LIMIT_EXCEEDED, codLimitMessage()));
        }

        Map<Long, List<ProductImage>> images = imagesByProduct(r.lines());
        Map<Long, ProductVariant> variants = variantsById(r.lines());
        List<CheckoutQuoteDto.Line> lines = new ArrayList<>(r.lines().size());
        int itemCount = 0;
        for (PricingResult.Line l : r.lines()) {
            ProductVariant v = variants.get(l.variantId());
            String image = v == null ? null : imageFor(images.getOrDefault(l.productId(), List.of()), v);
            lines.add(new CheckoutQuoteDto.Line(l.variantId(), l.productId(), l.productName(), l.productSlug(),
                    l.sku(), l.sizeLabel(), l.colorName(), image, l.unitPrice(), l.mrp(), l.quantity(),
                    l.lineTotal(), l.purchasable(), l.warnings()));
            itemCount += l.purchasable() ? l.quantity() : 0;
        }
        return new CheckoutQuoteDto(List.copyOf(lines), itemCount, r.subtotal(), r.discount(), r.shipping(),
                r.codFee(), r.taxIncluded(), r.total(), coupon, method, r.freeShippingThreshold(),
                r.amountToFreeShipping(), r.hasIssues(), blockers.isEmpty(), List.copyOf(blockers),
                paymentOptions(r));
    }

    private List<CheckoutQuoteDto.PaymentOption> paymentOptions(PricingResult r) {
        List<CheckoutQuoteDto.PaymentOption> options = new ArrayList<>(2);
        BigDecimal codFee = MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.COD_FEE));
        BigDecimal maxCod = MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.COD_MAX_ORDER_AMOUNT));
        BigDecimal codTotal = MoneyUtil.add(MoneyUtil.subtract(r.total(), r.codFee()), codFee);
        BusinessRuleException codProblem = paymentService.unavailability(PaymentMethod.COD);
        String code = null;
        String message = null;
        if (codProblem != null) {
            code = codProblem.getCode();
            message = codProblem.getMessage();
        } else if (exceedsCodLimit(codTotal)) {
            code = COD_LIMIT_EXCEEDED;
            message = codLimitMessage();
        }
        options.add(new CheckoutQuoteDto.PaymentOption(PaymentMethod.COD, "Cash on Delivery", code == null, code,
                message, codFee, maxCod));
        if (settings.getBoolean(SiteSettingKeys.PAYMENTS_ONLINE_ENABLED)) {
            BusinessRuleException online = paymentService.unavailability(PaymentMethod.ONLINE);
            options.add(new CheckoutQuoteDto.PaymentOption(PaymentMethod.ONLINE, "Pay online", online == null,
                    online == null ? null : online.getCode(), online == null ? null : online.getMessage(),
                    MoneyUtil.ZERO, null));
        }
        return List.copyOf(options);
    }

    // ---- checkout -------------------------------------------------------------------------------------------

    @Override
    @Transactional
    public CheckoutResult checkout(CheckoutRequest request, String idempotencyKey) {
        long userId = CurrentUser.requireId();
        String key = normalizeKey(idempotencyKey);

        // 1. serialize this user's checkouts (and cart edits): a double submit waits here for the first to commit
        User user = userLockRepository.lockById(userId)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));

        // 2. idempotent replay, BEFORE the cart is read (the first request emptied it)
        if (key != null) {
            Optional<Long> existing = idempotencyRepository.findOrderId(userId, key);
            if (existing.isPresent()) {
                Order first = orderRepository.findById(existing.get()).orElseThrow();
                return new CheckoutResult(assembler.toDto(first), true);
            }
        }

        // 3. cart
        Cart cart = cartRepository.findWithCouponByUserId(userId).orElse(null);
        List<CartItem> cartItems = cart == null ? List.of() : cartItemRepository.findByCartIdOrderByIdAsc(cart.getId());
        if (cartItems.isEmpty()) {
            throw new BusinessRuleException(CART_EMPTY, "Your cart is empty");
        }
        List<PricingLine> lines = cartItems.stream()
                .map(ci -> new PricingLine(ci.getVariant().getId(), ci.getQuantity())).toList();
        String couponCode = cart.getCoupon() == null ? null : cart.getCoupon().getCode();

        // 4. payment method (ONLINE_PAYMENTS_DISABLED / COD_DISABLED / PAYMENT_METHOD_UNAVAILABLE)
        PaymentMethod method = request.paymentMethod() == null ? PaymentMethod.COD : request.paymentMethod();
        PaymentGateway gateway = paymentService.gatewayFor(method);

        // 5. address of this user only
        Address address = loadAddress(userId, request.addressId());

        // 6. strict pricing: a COUPON_* exception here must propagate (it already marked the transaction rollback-only)
        PricingResult priced = pricingService.price(lines, couponCode, userId, method);
        if (priced.hasIssues()) {
            throw firstIssue(priced);
        }

        // 7. cash on delivery limit (the total includes the COD fee)
        if (method == PaymentMethod.COD && exceedsCodLimit(priced.total())) {
            throw new BusinessRuleException(COD_LIMIT_EXCEEDED, codLimitMessage());
        }

        // 8. build and persist the order (number check-then-insert; never retry after a unique violation)
        Order order = new Order();
        order.setOrderNumber(numberGenerator.next());
        order.setUser(user);
        order.setStatus(OrderStatus.PENDING_PAYMENT);   // provisional, replaced by the gateway's initial status below
        order.setPaymentStatus(PaymentStatus.CREATED);
        order.setPaymentMethod(method);
        order.setSubtotal(priced.subtotal());
        order.setDiscountAmount(priced.discount());
        order.setShippingAmount(priced.shipping());
        order.setCodFee(priced.codFee());
        order.setTaxIncluded(priced.taxIncluded());
        order.setTotalAmount(priced.total());
        order.setCouponCode(priced.appliedCoupon() == null ? null : priced.appliedCoupon().code());
        order.setShipFullName(address.getFullName());
        order.setShipPhone(address.getPhone());
        order.setShipLine1(address.getLine1());
        order.setShipLine2(address.getLine2());
        order.setShipLandmark(address.getLandmark());
        order.setShipCity(address.getCity());
        order.setShipState(address.getState());
        order.setShipPincode(address.getPincode());
        order.setCustomerEmail(user.getEmail());
        order.setCustomerPhone(user.getPhone() != null ? user.getPhone() : address.getPhone());
        order.setCustomerNote(blankToNull(request.customerNote()));
        order.setPlacedAt(Instant.now());
        order = orderRepository.saveAndFlush(order);

        List<OrderItem> items = snapshotItems(order, priced);

        // 9. payment row and the statuses the order starts with
        PaymentSetup setup = gateway.createPayment(order);
        order.setStatus(setup.initialOrderStatus());
        order.setPaymentStatus(setup.initialPaymentStatus());
        order = orderRepository.saveAndFlush(order);
        if (key != null) {
            idempotencyRepository.setKey(order.getId(), key);
        }

        // 10. stock under row lock (concurrent losers get OUT_OF_STOCK and roll back everything)
        Map<Long, Integer> quantities = new LinkedHashMap<>();
        priced.lines().forEach(l -> quantities.merge(l.variantId(), l.quantity(), Integer::sum));
        // Pricing loaded the Inventory rows into this persistence context. Hibernate re-validates the version of an
        // already-managed entity when a pessimistic-lock query returns it, so a concurrent checkout that committed
        // meanwhile would surface as a 409 optimistic-lock failure instead of OUT_OF_STOCK. Evict them first so the
        // lock query reads the committed row.
        entityManager.flush();
        inventoryRepository.findByVariantIdIn(quantities.keySet()).forEach(entityManager::detach);
        if (setup.placedImmediately()) {
            inventoryService.commitDirect(quantities, order.getOrderNumber());
        } else {
            inventoryService.reserve(quantities, order.getOrderNumber());
        }

        // 11. coupon: one use, atomically, after the order row exists
        if (priced.appliedCoupon() != null) {
            Coupon coupon = couponRepository.findById(priced.appliedCoupon().couponId()).orElseThrow(
                    () -> new BusinessRuleException("COUPON_NOT_FOUND", "This coupon code is not valid"));
            couponService.redeem(coupon, userId, order.getId(), priced.discount());
        }

        // 12. history, then the cart is emptied (and its coupon detached)
        orderService.recordHistory(order, null, order.getStatus(),
                "Order placed (" + methodLabel(method) + ")", userId);
        cartService.clear(userId);

        // 13. confirmation e-mail after commit; failures are swallowed by the notifier
        if (setup.placedImmediately()) {
            notifier.orderPlaced(mailData(order, user, items, address, method));
        }
        return new CheckoutResult(assembler.toDto(order, items, null), false);
    }

    // ---- helpers --------------------------------------------------------------------------------------------

    private List<OrderItem> snapshotItems(Order order, PricingResult priced) {
        Map<Long, ProductVariant> variants = variantsById(priced.lines());
        Map<Long, List<ProductImage>> images = imagesByProduct(priced.lines());
        List<OrderItem> items = new ArrayList<>(priced.lines().size());
        for (PricingResult.Line l : priced.lines()) {
            ProductVariant v = variants.get(l.variantId());
            OrderItem item = new OrderItem();
            item.setOrder(order);
            item.setVariant(v);
            item.setProduct(productRepository.getReferenceById(l.productId()));
            item.setProductName(l.productName());
            item.setSku(l.sku());
            item.setSizeLabel(l.sizeLabel());
            item.setColorName(l.colorName());
            item.setImageUrl(imageFor(images.getOrDefault(l.productId(), List.of()), v));
            item.setUnitPrice(l.unitPrice());
            item.setMrp(l.mrp());
            item.setQuantity(l.quantity());
            item.setLineTotal(l.lineTotal());
            items.add(item);
        }
        return orderItemRepository.saveAllAndFlush(items);
    }

    private OrderMailData mailData(Order o, User user, List<OrderItem> items, Address a, PaymentMethod method) {
        List<OrderMailData.Item> mailItems = items.stream()
                .map(i -> new OrderMailData.Item(i.getProductName(), i.getSizeLabel(), i.getColorName(),
                        i.getQuantity(), i.getUnitPrice(), i.getLineTotal()))
                .toList();
        return new OrderMailData(o.getOrderNumber(), user.getName(), o.getCustomerEmail(), mailItems,
                o.getSubtotal(), o.getDiscountAmount(), o.getShippingAmount(), o.getCodFee(), o.getTotalAmount(),
                methodLabel(method),
                new OrderMailData.Address(a.getFullName(), a.getPhone(), a.getLine1(), a.getLine2(),
                        a.getLandmark(), a.getCity(), a.getState(), a.getPincode()));
    }

    private CartLines loadCart(long userId) {
        Cart cart = cartRepository.findWithCouponByUserId(userId).orElse(null);
        if (cart == null) {
            return new CartLines(List.of(), null);
        }
        List<PricingLine> lines = cartItemRepository.findByCartIdOrderByIdAsc(cart.getId()).stream()
                .map(ci -> new PricingLine(ci.getVariant().getId(), ci.getQuantity())).toList();
        return new CartLines(lines, cart.getCoupon() == null ? null : cart.getCoupon().getCode());
    }

    private Address loadAddress(long userId, Long addressId) {
        return addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new NotFoundException(ADDRESS_NOT_FOUND, "Address not found"));
    }

    private boolean exceedsCodLimit(BigDecimal total) {
        return MoneyUtil.gt(total, settings.getBigDecimal(SiteSettingKeys.COD_MAX_ORDER_AMOUNT));
    }

    private String codLimitMessage() {
        return "Cash on delivery is available for orders up to Rs. "
                + MoneyUtil.of(settings.getBigDecimal(SiteSettingKeys.COD_MAX_ORDER_AMOUNT)).toPlainString();
    }

    /** The first problem of the priced cart as a business error whose code is the line warning's code. */
    private static BusinessRuleException firstIssue(PricingResult priced) {
        for (PricingResult.Line line : priced.lines()) {
            if (!line.warnings().isEmpty()) {
                PricingResult.Warning w = line.warnings().get(0);
                return new BusinessRuleException(w.code(), lineMessage(line, w));
            }
        }
        return new BusinessRuleException("CHECKOUT_BLOCKED", "Some items in your cart cannot be ordered");
    }

    private static String lineMessage(PricingResult.Line line, PricingResult.Warning w) {
        return line.productName() == null ? w.message() : line.productName() + ": " + w.message();
    }

    private Map<Long, ProductVariant> variantsById(List<PricingResult.Line> lines) {
        Map<Long, ProductVariant> map = new HashMap<>();
        List<Long> ids = lines.stream().map(PricingResult.Line::variantId).toList();
        if (!ids.isEmpty()) {
            variantRepository.findWithDetailsByIdIn(ids).forEach(v -> map.put(v.getId(), v));
        }
        return map;
    }

    private Map<Long, List<ProductImage>> imagesByProduct(List<PricingResult.Line> lines) {
        Map<Long, List<ProductImage>> map = new HashMap<>();
        List<Long> productIds = lines.stream().map(PricingResult.Line::productId)
                .filter(java.util.Objects::nonNull).distinct().toList();
        if (!productIds.isEmpty()) {
            imageRepository.findByProductIds(productIds)
                    .forEach(i -> map.computeIfAbsent(i.getProduct().getId(), k -> new ArrayList<>()).add(i));
        }
        return map;
    }

    /** The image of the variant's colour when there is one, else the product's primary / first image. */
    private static String imageFor(List<ProductImage> images, ProductVariant variant) {
        if (images.isEmpty() || variant == null) {
            return null;
        }
        List<ProductImage> ordered = CatalogMapper.orderImages(images);
        Long colorId = variant.getColor().getId();
        return ordered.stream()
                .filter(i -> i.getColor() != null && colorId.equals(i.getColor().getId()))
                .findFirst().orElse(ordered.get(0)).getUrl();
    }

    private static String normalizeKey(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String key = raw.trim();
        if (!IDEMPOTENCY_KEY.matcher(key).matches()) {
            throw new BadRequestException("INVALID_IDEMPOTENCY_KEY",
                    "Idempotency-Key must be 1-100 characters: letters, digits, '.', '_', ':' or '-'");
        }
        return key;
    }

    private static String methodLabel(PaymentMethod method) {
        return method == PaymentMethod.COD ? "Cash on Delivery" : "Online payment";
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
