package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.maandhaga.dto.request.PricingLine;
import com.maandhaga.dto.response.PricingResult;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductColor;
import com.maandhaga.entity.ProductSize;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.CouponService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.service.impl.PricingServiceImpl;

/** Pure unit test of PricingServiceImpl line resolution, warnings and coupon modes (repositories are mocks). */
class PricingServiceTest {

    private ProductVariantRepository variants;
    private InventoryRepository inventories;
    private SiteSettingsService settings;
    private CouponService coupons;
    private PricingServiceImpl service;

    @BeforeEach
    void setUp() {
        variants = mock(ProductVariantRepository.class);
        inventories = mock(InventoryRepository.class);
        settings = mock(SiteSettingsService.class);
        coupons = mock(CouponService.class);
        when(settings.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD)).thenReturn(new BigDecimal("1999"));
        when(settings.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE)).thenReturn(new BigDecimal("99"));
        when(settings.getBigDecimal(SiteSettingKeys.COD_FEE)).thenReturn(new BigDecimal("49"));
        when(settings.getBigDecimal(SiteSettingKeys.TAX_GST_RATE_PERCENT)).thenReturn(new BigDecimal("5"));
        when(settings.getBoolean(SiteSettingKeys.TAX_PRICES_INCLUSIVE)).thenReturn(true);
        when(settings.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM)).thenReturn(10);
        when(settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD)).thenReturn(5);
        service = new PricingServiceImpl(variants, inventories, settings, coupons);
    }

    private ProductVariant variant(long id, String salePrice, String override, boolean active,
            ProductStatus productStatus) {
        Product p = new Product();
        p.setId(100 + id);
        p.setName("Kurti " + id);
        p.setSlug("kurti-" + id);
        p.setSalePrice(new BigDecimal(salePrice));
        p.setMrp(new BigDecimal(salePrice).add(new BigDecimal("300")));
        p.setStatus(productStatus);
        ProductSize size = new ProductSize();
        size.setLabel("M");
        ProductColor color = new ProductColor();
        color.setName("Red");
        ProductVariant v = new ProductVariant();
        v.setId(id);
        v.setProduct(p);
        v.setSize(size);
        v.setColor(color);
        v.setSku("SKU-" + id);
        v.setPriceOverride(override == null ? null : new BigDecimal(override));
        v.setActive(active);
        return v;
    }

    private Inventory stock(ProductVariant v, int onHand, int reserved) {
        Inventory inv = new Inventory();
        inv.setVariant(v);
        inv.setOnHand(onHand);
        inv.setReserved(reserved);
        return inv;
    }

    private void given(List<ProductVariant> vs, List<Inventory> invs) {
        when(variants.findWithDetailsByIdIn(anyCollection())).thenReturn(vs);
        when(inventories.findByVariantIdIn(anyCollection())).thenReturn(invs);
    }

    @Test
    void usesPriceOverrideElseSalePriceAndMergesDuplicateLines() {
        ProductVariant a = variant(1, "999.00", null, true, ProductStatus.ACTIVE);
        ProductVariant b = variant(2, "999.00", "1099.50", true, ProductStatus.ACTIVE);
        given(List.of(a, b), List.of(stock(a, 20, 0), stock(b, 20, 0)));

        PricingResult r = service.price(List.of(new PricingLine(1L, 1), new PricingLine(2L, 2), new PricingLine(1L, 1)),
                null, 7L, null);

        assertThat(r.lines()).hasSize(2);
        PricingResult.Line la = r.lines().get(0);
        assertThat(la.variantId()).isEqualTo(1L);
        assertThat(la.quantity()).isEqualTo(2);
        assertThat(la.unitPrice()).isEqualByComparingTo("999.00");
        assertThat(la.lineTotal()).isEqualByComparingTo("1998.00");
        PricingResult.Line lb = r.lines().get(1);
        assertThat(lb.unitPrice()).isEqualByComparingTo("1099.50");
        assertThat(lb.lineTotal()).isEqualByComparingTo("2199.00");
        assertThat(r.subtotal()).isEqualByComparingTo("4197.00");
        assertThat(r.shipping()).isEqualByComparingTo("0");
        assertThat(r.total()).isEqualByComparingTo("4197.00");
        assertThat(r.hasIssues()).isFalse();
        assertThat(r.appliedCoupon()).isNull();
        assertThat(r.freeShippingThreshold()).isEqualByComparingTo("1999.00");
    }

    @Test
    void codFeeOnlyForCod() {
        ProductVariant a = variant(1, "500", null, true, ProductStatus.ACTIVE);
        given(List.of(a), List.of(stock(a, 5, 0)));

        assertThat(service.price(List.of(new PricingLine(1L, 1)), null, 1L, PaymentMethod.COD).codFee())
                .isEqualByComparingTo("49.00");
        assertThat(service.price(List.of(new PricingLine(1L, 1)), null, 1L, PaymentMethod.ONLINE).codFee())
                .isEqualByComparingTo("0");
        assertThat(service.price(List.of(new PricingLine(1L, 1)), null, 1L, null).codFee()).isEqualByComparingTo("0");
    }

    @Test
    void unavailableLinesAreWarnedAndExcludedFromTotals() {
        ProductVariant ok = variant(1, "1000", null, true, ProductStatus.ACTIVE);
        ProductVariant inactive = variant(2, "5000", null, false, ProductStatus.ACTIVE);
        ProductVariant draft = variant(3, "5000", null, true, ProductStatus.DRAFT);
        given(List.of(ok, inactive, draft), List.of(stock(ok, 5, 0), stock(inactive, 5, 0), stock(draft, 5, 0)));

        PricingResult r = service.price(List.of(new PricingLine(1L, 1), new PricingLine(2L, 1),
                new PricingLine(3L, 1), new PricingLine(99L, 1)), null, 1L, null);

        assertThat(r.subtotal()).isEqualByComparingTo("1000.00");
        assertThat(r.hasIssues()).isTrue();
        assertThat(r.lines().get(1).purchasable()).isFalse();
        assertThat(r.lines().get(1).lineTotal()).isEqualByComparingTo("0");
        assertThat(r.lines().get(1).warnings()).extracting(PricingResult.Warning::code)
                .containsExactly("PRODUCT_UNAVAILABLE");
        assertThat(r.lines().get(2).warnings()).extracting(PricingResult.Warning::code)
                .containsExactly("PRODUCT_UNAVAILABLE");
        assertThat(r.lines().get(3).warnings()).extracting(PricingResult.Warning::code)
                .containsExactly("VARIANT_NOT_FOUND");
    }

    @Test
    void stockAndQuantityWarningsKeepTheLinePriced() {
        ProductVariant out = variant(1, "400", null, true, ProductStatus.ACTIVE);
        ProductVariant few = variant(2, "400", null, true, ProductStatus.ACTIVE);
        ProductVariant many = variant(3, "100", null, true, ProductStatus.ACTIVE);
        ProductVariant reservedAll = variant(4, "100", null, true, ProductStatus.ACTIVE);
        given(List.of(out, few, many, reservedAll), List.of(stock(out, 0, 0), stock(few, 2, 0), stock(many, 50, 0),
                stock(reservedAll, 3, 3)));

        PricingResult r = service.price(List.of(new PricingLine(1L, 1), new PricingLine(2L, 3),
                new PricingLine(3L, 11), new PricingLine(4L, 1)), null, 1L, null);

        assertThat(r.lines().get(0).warnings()).extracting(PricingResult.Warning::code).containsExactly("OUT_OF_STOCK");
        assertThat(r.lines().get(1).warnings()).extracting(PricingResult.Warning::code)
                .containsExactly("INSUFFICIENT_STOCK");
        assertThat(r.lines().get(2).warnings()).extracting(PricingResult.Warning::code)
                .containsExactly("MAX_QUANTITY_EXCEEDED");
        assertThat(r.lines().get(3).warnings()).extracting(PricingResult.Warning::code).containsExactly("OUT_OF_STOCK");
        assertThat(r.lines().get(1).availableQty()).isEqualTo(2);
        assertThat(r.lines().get(1).lowStock()).isTrue();
        assertThat(r.lines().get(2).lowStock()).isFalse();
        // 400 + 3*400 + 11*100 + 100 = 2800: still priced
        assertThat(r.subtotal()).isEqualByComparingTo("2800.00");
        assertThat(r.hasIssues()).isTrue();
    }

    @Test
    void emptyLinesPriceToZeroWithoutTouchingTheRepositories() {
        PricingResult r = service.price(List.of(), null, 1L, PaymentMethod.COD);
        assertThat(r.lines()).isEmpty();
        assertThat(r.shipping()).isEqualByComparingTo("0");
        assertThat(r.codFee()).isEqualByComparingTo("0");
        assertThat(r.total()).isEqualByComparingTo("0");
        assertThat(r.amountToFreeShipping()).isEqualByComparingTo("0");
    }

    @Test
    void quantityBelowOneIsRejected() {
        assertThatThrownBy(() -> service.price(List.of(new PricingLine(1L, 0)), null, 1L, null))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void validCouponIsAppliedAndReported() {
        ProductVariant a = variant(1, "1000", null, true, ProductStatus.ACTIVE);
        given(List.of(a), List.of(stock(a, 9, 0)));
        Coupon c = new Coupon();
        c.setId(55L);
        c.setCode("SAVE10");
        c.setDescription("Ten percent off");
        c.setType(CouponType.PERCENT);
        c.setDiscountValue(new BigDecimal("10"));
        when(coupons.validate(eq("SAVE10"), eq(3L), any())).thenReturn(c);

        PricingResult r = service.price(List.of(new PricingLine(1L, 2)), " save10 ", 3L, PaymentMethod.COD);

        assertThat(r.subtotal()).isEqualByComparingTo("2000.00");
        assertThat(r.discount()).isEqualByComparingTo("200.00");
        assertThat(r.shipping()).isEqualByComparingTo("99.00"); // 1800 < 1999
        assertThat(r.codFee()).isEqualByComparingTo("49.00");
        assertThat(r.total()).isEqualByComparingTo("1948.00");
        assertThat(r.appliedCoupon().valid()).isTrue();
        assertThat(r.appliedCoupon().couponId()).isEqualTo(55L);
        assertThat(r.appliedCoupon().discountAmount()).isEqualByComparingTo("200.00");
    }

    @Test
    void invalidCouponThrowsInStrictModeAndIsReportedInLenientMode() {
        ProductVariant a = variant(1, "1000", null, true, ProductStatus.ACTIVE);
        given(List.of(a), List.of(stock(a, 9, 0)));
        when(coupons.validate(any(), any(), any()))
                .thenThrow(new BusinessRuleException("COUPON_EXPIRED", "This coupon has expired"));

        assertThatThrownBy(() -> service.price(List.of(new PricingLine(1L, 1)), "OLD", 3L, null))
                .isInstanceOf(BusinessRuleException.class)
                .extracting(e -> ((BusinessRuleException) e).getCode()).isEqualTo("COUPON_EXPIRED");

        PricingResult r = service.priceLenient(List.of(new PricingLine(1L, 1)), "OLD", 3L, null);
        assertThat(r.discount()).isEqualByComparingTo("0");
        assertThat(r.total()).isEqualByComparingTo("1099.00");
        assertThat(r.appliedCoupon().valid()).isFalse();
        assertThat(r.appliedCoupon().code()).isEqualTo("OLD");
        assertThat(r.appliedCoupon().reasonCode()).isEqualTo("COUPON_EXPIRED");
        assertThat(Set.of(r.appliedCoupon().discountAmount().scale())).containsExactly(2);
    }
}
