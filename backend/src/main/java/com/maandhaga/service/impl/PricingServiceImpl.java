package com.maandhaga.service.impl;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.PricingLine;
import com.maandhaga.dto.response.PricingResult;
import com.maandhaga.dto.response.PricingResult.AppliedCoupon;
import com.maandhaga.dto.response.PricingResult.Warning;
import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.Inventory;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.repository.InventoryRepository;
import com.maandhaga.repository.ProductVariantRepository;
import com.maandhaga.service.CouponService;
import com.maandhaga.service.PricingService;
import com.maandhaga.service.SiteSettingKeys;
import com.maandhaga.service.SiteSettingsService;
import com.maandhaga.util.MoneyUtil;

@Service
@Transactional(readOnly = true)
public class PricingServiceImpl implements PricingService {

    private final ProductVariantRepository variantRepository;
    private final InventoryRepository inventoryRepository;
    private final SiteSettingsService settings;
    private final CouponService couponService;

    public PricingServiceImpl(ProductVariantRepository variantRepository, InventoryRepository inventoryRepository,
            SiteSettingsService settings, CouponService couponService) {
        this.variantRepository = variantRepository;
        this.inventoryRepository = inventoryRepository;
        this.settings = settings;
        this.couponService = couponService;
    }

    @Override
    public PricingResult price(List<PricingLine> lines, String couponCode, Long userId, PaymentMethod paymentMethod) {
        return calculate(lines, couponCode, userId, paymentMethod, true);
    }

    @Override
    public PricingResult priceLenient(List<PricingLine> lines, String couponCode, Long userId,
            PaymentMethod paymentMethod) {
        return calculate(lines, couponCode, userId, paymentMethod, false);
    }

    private PricingResult calculate(List<PricingLine> inputLines, String couponCode, Long userId,
            PaymentMethod paymentMethod, boolean strict) {
        Map<Long, Integer> quantities = mergeLines(inputLines);
        Map<Long, ProductVariant> variants = new HashMap<>();
        Map<Long, Inventory> inventories = new HashMap<>();
        if (!quantities.isEmpty()) {
            for (ProductVariant v : variantRepository.findWithDetailsByIdIn(quantities.keySet())) {
                variants.put(v.getId(), v);
            }
            if (!variants.isEmpty()) {
                for (Inventory inv : inventoryRepository.findByVariantIdIn(variants.keySet())) {
                    inventories.put(inv.getVariant().getId(), inv);
                }
            }
        }

        int maxQty = Math.max(1, Math.min(settings.getInt(SiteSettingKeys.CHECKOUT_MAX_QTY_PER_ITEM), 99));
        int defaultLowStock = settings.getInt(SiteSettingKeys.INVENTORY_LOW_STOCK_THRESHOLD);

        List<PricingResult.Line> resultLines = new ArrayList<>(quantities.size());
        BigDecimal subtotal = BigDecimal.ZERO;
        boolean counted = false;
        boolean issues = false;
        for (Map.Entry<Long, Integer> e : quantities.entrySet()) {
            PricingResult.Line line = buildLine(e.getKey(), e.getValue(), variants.get(e.getKey()),
                    inventories.get(e.getKey()), maxQty, defaultLowStock);
            resultLines.add(line);
            if (line.purchasable()) {
                subtotal = subtotal.add(line.lineTotal());
                counted = true;
            }
            issues |= !line.warnings().isEmpty();
        }
        subtotal = MoneyUtil.of(subtotal);

        Coupon coupon = null;
        AppliedCoupon couponInfo = null;
        String code = CouponService.normalizeCode(couponCode);
        if (!code.isEmpty()) {
            try {
                coupon = couponService.validate(code, userId, subtotal);
            } catch (BusinessRuleException ex) {
                if (strict) {
                    throw ex;
                }
                couponInfo = new AppliedCoupon(null, code, null, null, null, MoneyUtil.ZERO, false, ex.getCode(),
                        ex.getMessage());
            }
        }

        PricingCalculator.Rates rates = new PricingCalculator.Rates(
                settings.getBigDecimal(SiteSettingKeys.SHIPPING_FREE_THRESHOLD),
                settings.getBigDecimal(SiteSettingKeys.SHIPPING_FLAT_RATE),
                settings.getBigDecimal(SiteSettingKeys.COD_FEE),
                settings.getBoolean(SiteSettingKeys.TAX_PRICES_INCLUSIVE),
                settings.getBigDecimal(SiteSettingKeys.TAX_GST_RATE_PERCENT));
        PricingCalculator.Totals t = PricingCalculator.compute(subtotal, counted, coupon, paymentMethod, rates);

        if (coupon != null) {
            couponInfo = new AppliedCoupon(coupon.getId(), coupon.getCode(), coupon.getDescription(),
                    coupon.getType(), MoneyUtil.of(coupon.getDiscountValue()), t.discount(), true, null, null);
        }
        return new PricingResult(List.copyOf(resultLines), t.subtotal(), t.discount(), t.shipping(), t.codFee(),
                t.taxIncluded(), t.total(), couponInfo, MoneyUtil.of(rates.freeShippingThreshold()),
                t.amountToFreeShipping(), issues);
    }

    private static Map<Long, Integer> mergeLines(List<PricingLine> lines) {
        Map<Long, Integer> merged = new LinkedHashMap<>();
        if (lines == null) {
            return merged;
        }
        for (PricingLine l : lines) {
            if (l == null || l.variantId() == null) {
                throw new BadRequestException("INVALID_VARIANT", "A line without a variant id was supplied");
            }
            if (l.quantity() < 1) {
                throw new BadRequestException("INVALID_QUANTITY", "Quantity must be at least 1");
            }
            merged.merge(l.variantId(), l.quantity(), Integer::sum);
        }
        return merged;
    }

    private static PricingResult.Line buildLine(Long variantId, int quantity, ProductVariant v, Inventory inv,
            int maxQty, int defaultLowStock) {
        if (v == null) {
            return new PricingResult.Line(variantId, null, null, null, null, null, null, MoneyUtil.ZERO,
                    MoneyUtil.ZERO, quantity, MoneyUtil.ZERO, false, 0, false,
                    List.of(new Warning("VARIANT_NOT_FOUND", "This item no longer exists")));
        }
        Product p = v.getProduct();
        BigDecimal unit = MoneyUtil.of(v.getPriceOverride() != null ? v.getPriceOverride() : p.getSalePrice());
        int available = inv == null ? 0 : Math.max(0, inv.available());
        int threshold = inv != null && inv.getLowStockThreshold() != null ? inv.getLowStockThreshold()
                : defaultLowStock;
        boolean purchasable = v.isActive() && p.getStatus() == ProductStatus.ACTIVE;
        List<Warning> warnings = new ArrayList<>(2);
        if (!purchasable) {
            warnings.add(new Warning("PRODUCT_UNAVAILABLE", "This item is no longer available"));
        } else {
            if (available <= 0) {
                warnings.add(new Warning("OUT_OF_STOCK", "This item is out of stock"));
            } else if (quantity > available) {
                warnings.add(new Warning("INSUFFICIENT_STOCK", "Only " + available + " left in stock"));
            }
            if (quantity > maxQty) {
                warnings.add(new Warning("MAX_QUANTITY_EXCEEDED",
                        "You can buy at most " + maxQty + " of this item per order"));
            }
        }
        BigDecimal lineTotal = purchasable ? MoneyUtil.multiply(unit, quantity) : MoneyUtil.ZERO;
        return new PricingResult.Line(v.getId(), p.getId(), p.getName(), p.getSlug(), v.getSku(),
                v.getSize().getLabel(), v.getColor().getName(), unit, MoneyUtil.of(p.getMrp()), quantity, lineTotal,
                purchasable, available, purchasable && available > 0 && available <= threshold,
                List.copyOf(warnings));
    }
}
