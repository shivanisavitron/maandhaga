package com.maandhaga.cart;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.maandhaga.entity.Coupon;
import com.maandhaga.entity.enums.CouponType;
import com.maandhaga.entity.enums.PaymentMethod;
import com.maandhaga.service.impl.PricingCalculator;
import com.maandhaga.service.impl.PricingCalculator.Rates;
import com.maandhaga.service.impl.PricingCalculator.Totals;
import com.maandhaga.util.MoneyUtil;

/** Table-driven checks of the pricing arithmetic (PLAN section 5). Rates: free from 1999, flat 99, COD fee 49, GST 5% inclusive. */
class PricingCalculatorTest {

    private static final Rates RATES = new Rates(new BigDecimal("1999"), new BigDecimal("99"),
            new BigDecimal("49"), true, new BigDecimal("5"));

    private static Coupon coupon(String type, String value, String maxDiscount) {
        if (type == null) {
            return null;
        }
        Coupon c = new Coupon();
        c.setType(CouponType.valueOf(type));
        c.setDiscountValue(new BigDecimal(value));
        c.setMaxDiscount(maxDiscount == null ? null : new BigDecimal(maxDiscount));
        return c;
    }

    @ParameterizedTest(name = "{0}: subtotal {1}, coupon {2} {3} (cap {4}), {5} -> disc {6}, ship {7}, cod {8}, tax {9}, total {10}")
    @CsvSource(nullValues = "-", delimiter = '|', value = {
            // case                         | subtotal | type    | value | cap | method | discount | shipping | cod   | tax    | total
            "no coupon, below threshold     | 1000.00  | -       | -     | -   | -      | 0.00     | 99.00    | 0.00  | 47.62  | 1099.00",
            "exactly at threshold is free   | 1999.00  | -       | -     | -   | -      | 0.00     | 0.00     | 0.00  | 95.19  | 1999.00",
            "one paisa below threshold      | 1998.99  | -       | -     | -   | -      | 0.00     | 99.00    | 0.00  | 95.19  | 2097.99",
            "percent, drops under threshold | 2000.00  | PERCENT | 10    | -   | -      | 200.00   | 99.00    | 0.00  | 85.71  | 1899.00",
            "percent capped by maxDiscount  | 5000.00  | PERCENT | 50    | 300 | -      | 300.00   | 0.00     | 0.00  | 223.81 | 4700.00",
            "percent cap not binding        | 1000.00  | PERCENT | 10    | 500 | -      | 100.00   | 99.00    | 0.00  | 42.86  | 999.00",
            "percent 100 pays only shipping | 1000.00  | PERCENT | 100   | -   | -      | 1000.00  | 99.00    | 0.00  | 0.00   | 99.00",
            "fixed larger than subtotal     | 500.00   | FIXED   | 800   | -   | -      | 500.00   | 99.00    | 0.00  | 0.00   | 99.00",
            "fixed smaller than subtotal    | 3000.00  | FIXED   | 250   | -   | -      | 250.00   | 0.00     | 0.00  | 130.95 | 2750.00",
            "discounted lands on threshold  | 2199.00  | FIXED   | 200   | -   | -      | 200.00   | 0.00     | 0.00  | 95.19  | 1999.00",
            "discounted just under threshold| 2198.99  | FIXED   | 200   | -   | -      | 200.00   | 99.00    | 0.00  | 95.19  | 2097.99",
            "COD adds the fee                | 1000.00  | -       | -     | -   | COD    | 0.00     | 99.00    | 49.00 | 47.62  | 1148.00",
            "COD with free shipping         | 2500.00  | -       | -     | -   | COD    | 0.00     | 0.00     | 49.00 | 119.05 | 2549.00",
            "online has no COD fee          | 1000.00  | -       | -     | -   | ONLINE | 0.00     | 99.00    | 0.00  | 47.62  | 1099.00",
            "percent rounding half up       | 333.33   | PERCENT | 15    | -   | -      | 50.00    | 99.00    | 0.00  | 13.49  | 382.33",
            "percent rounding 12.5 percent  | 99.99    | PERCENT | 12.5  | -   | -      | 12.50    | 99.00    | 0.00  | 4.17   | 186.49",
    })
    void table(String name, String subtotal, String type, String value, String cap, PaymentMethod method,
            String discount, String shipping, String cod, String tax, String total) {
        Totals t = PricingCalculator.compute(new BigDecimal(subtotal), true, coupon(type, value, cap), method, RATES);

        assertThat(t.subtotal()).isEqualByComparingTo(subtotal);
        assertThat(t.discount()).as("discount").isEqualByComparingTo(discount);
        assertThat(t.shipping()).as("shipping").isEqualByComparingTo(shipping);
        assertThat(t.codFee()).as("cod fee").isEqualByComparingTo(cod);
        assertThat(t.taxIncluded()).as("tax included").isEqualByComparingTo(tax);
        assertThat(t.total()).as("total").isEqualByComparingTo(total);
        // every amount is scale 2
        for (BigDecimal v : new BigDecimal[] {t.discount(), t.shipping(), t.codFee(), t.taxIncluded(), t.total()}) {
            assertThat(v.scale()).isEqualTo(2);
        }
    }

    @Test
    void emptyCartHasNoShippingNoCodFeeAndNoDiscount() {
        Totals t = PricingCalculator.compute(BigDecimal.ZERO, false, coupon("FIXED", "100", null),
                PaymentMethod.COD, RATES);
        assertThat(t.shipping()).isEqualByComparingTo("0");
        assertThat(t.codFee()).isEqualByComparingTo("0");
        assertThat(t.discount()).isEqualByComparingTo("0");
        assertThat(t.total()).isEqualByComparingTo("0");
    }

    @Test
    void amountToFreeShippingCountsDownToTheThreshold() {
        assertThat(PricingCalculator.compute(new BigDecimal("1500"), true, null, null, RATES).amountToFreeShipping())
                .isEqualByComparingTo("499.00");
        assertThat(PricingCalculator.compute(new BigDecimal("1999"), true, null, null, RATES).amountToFreeShipping())
                .isEqualByComparingTo("0");
    }

    @Test
    void taxIsZeroWhenPricesAreNotInclusive() {
        Rates exclusive = new Rates(RATES.freeShippingThreshold(), RATES.flatShippingRate(), RATES.codFee(), false,
                RATES.gstRatePercent());
        Totals t = PricingCalculator.compute(new BigDecimal("1000"), true, null, null, exclusive);
        assertThat(t.taxIncluded()).isEqualByComparingTo("0");
        assertThat(t.total()).isEqualByComparingTo("1099.00");
    }

    @Test
    void couponDiscountIsNeverNegativeAndNeverAboveTheSubtotal() {
        assertThat(PricingCalculator.couponDiscount(CouponType.FIXED, new BigDecimal("50"), null, MoneyUtil.ZERO))
                .isEqualByComparingTo("0");
        assertThat(PricingCalculator.couponDiscount(CouponType.PERCENT, new BigDecimal("100"), null,
                new BigDecimal("80"))).isEqualByComparingTo("80");
        assertThat(PricingCalculator.couponDiscount(CouponType.FIXED, new BigDecimal("50"), null,
                new BigDecimal("-10"))).isEqualByComparingTo("0");
    }
}
