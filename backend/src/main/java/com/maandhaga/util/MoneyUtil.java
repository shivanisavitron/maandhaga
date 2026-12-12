package com.maandhaga.util;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * All money math goes through here: INR, scale 2, {@link RoundingMode#HALF_UP}. Null arguments count as zero.
 */
public final class MoneyUtil {

    public static final int SCALE = 2;
    public static final RoundingMode ROUNDING = RoundingMode.HALF_UP;
    public static final BigDecimal ZERO = BigDecimal.ZERO.setScale(SCALE);
    public static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private MoneyUtil() {
    }

    /** Normalizes to scale 2 (HALF_UP); null becomes 0.00. */
    public static BigDecimal of(BigDecimal value) {
        return value == null ? ZERO : value.setScale(SCALE, ROUNDING);
    }

    public static BigDecimal of(long value) {
        return BigDecimal.valueOf(value).setScale(SCALE, ROUNDING);
    }

    /** Parses a decimal string such as "1999" or "1999.50". */
    public static BigDecimal of(String value) {
        return value == null || value.isBlank() ? ZERO : of(new BigDecimal(value.trim()));
    }

    public static BigDecimal add(BigDecimal... values) {
        BigDecimal sum = BigDecimal.ZERO;
        if (values != null) {
            for (BigDecimal v : values) {
                if (v != null) {
                    sum = sum.add(v);
                }
            }
        }
        return of(sum);
    }

    public static BigDecimal subtract(BigDecimal a, BigDecimal b) {
        return of(nz(a).subtract(nz(b)));
    }

    public static BigDecimal multiply(BigDecimal amount, int quantity) {
        return of(nz(amount).multiply(BigDecimal.valueOf(quantity)));
    }

    public static BigDecimal multiply(BigDecimal amount, BigDecimal factor) {
        return of(nz(amount).multiply(nz(factor)));
    }

    /** {@code amount * percent / 100}, rounded once at the end. */
    public static BigDecimal percentOf(BigDecimal amount, BigDecimal percent) {
        return of(nz(amount).multiply(nz(percent)).divide(HUNDRED, 10, ROUNDING));
    }

    /**
     * The tax portion contained in a tax-inclusive amount: {@code amount * rate / (100 + rate)}.
     */
    public static BigDecimal taxIncluded(BigDecimal inclusiveAmount, BigDecimal ratePercent) {
        BigDecimal rate = nz(ratePercent);
        return of(nz(inclusiveAmount).multiply(rate).divide(HUNDRED.add(rate), 10, ROUNDING));
    }

    /** Discount percentage between MRP and sale price, scale 2; 0 when mrp is not positive. */
    public static BigDecimal discountPercent(BigDecimal mrp, BigDecimal salePrice) {
        BigDecimal m = nz(mrp);
        if (m.signum() <= 0) {
            return ZERO;
        }
        BigDecimal off = m.subtract(nz(salePrice));
        if (off.signum() <= 0) {
            return ZERO;
        }
        return off.multiply(HUNDRED).divide(m, SCALE, ROUNDING);
    }

    public static BigDecimal min(BigDecimal a, BigDecimal b) {
        return of(nz(a).min(nz(b)));
    }

    public static BigDecimal max(BigDecimal a, BigDecimal b) {
        return of(nz(a).max(nz(b)));
    }

    /** Clamps negative values to zero. */
    public static BigDecimal nonNegative(BigDecimal value) {
        return max(value, ZERO);
    }

    public static boolean isPositive(BigDecimal value) {
        return value != null && value.signum() > 0;
    }

    /** Numeric comparison ignoring scale. */
    public static boolean gte(BigDecimal a, BigDecimal b) {
        return nz(a).compareTo(nz(b)) >= 0;
    }

    public static boolean gt(BigDecimal a, BigDecimal b) {
        return nz(a).compareTo(nz(b)) > 0;
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }
}
