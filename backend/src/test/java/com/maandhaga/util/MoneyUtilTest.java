package com.maandhaga.util;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

class MoneyUtilTest {

    private static BigDecimal bd(String s) {
        return new BigDecimal(s);
    }

    @Test
    void ofNormalizesToScaleTwoHalfUp() {
        assertThat(MoneyUtil.of(bd("10"))).isEqualTo(bd("10.00"));
        assertThat(MoneyUtil.of(bd("10.005"))).isEqualTo(bd("10.01"));
        assertThat(MoneyUtil.of(bd("10.004"))).isEqualTo(bd("10.00"));
        assertThat(MoneyUtil.of(bd("-10.005"))).isEqualTo(bd("-10.01"));
        assertThat(MoneyUtil.of((BigDecimal) null)).isEqualTo(bd("0.00"));
        assertThat(MoneyUtil.of("1999")).isEqualTo(bd("1999.00"));
        assertThat(MoneyUtil.of(1999L).scale()).isEqualTo(2);
    }

    @Test
    void addAndSubtractIgnoreNulls() {
        assertThat(MoneyUtil.add(bd("1.10"), bd("2.205"), null)).isEqualTo(bd("3.31"));
        assertThat(MoneyUtil.add()).isEqualTo(bd("0.00"));
        assertThat(MoneyUtil.subtract(bd("10"), bd("0.01"))).isEqualTo(bd("9.99"));
    }

    @Test
    void multiplyByQuantity() {
        assertThat(MoneyUtil.multiply(bd("799.50"), 3)).isEqualTo(bd("2398.50"));
        assertThat(MoneyUtil.multiply(bd("0.335"), 3)).isEqualTo(bd("1.01"));
    }

    @Test
    void percentOfRoundsOnceAtTheEnd() {
        assertThat(MoneyUtil.percentOf(bd("1999"), bd("10"))).isEqualTo(bd("199.90"));
        assertThat(MoneyUtil.percentOf(bd("999.99"), bd("15"))).isEqualTo(bd("150.00"));
        assertThat(MoneyUtil.percentOf(bd("0.50"), bd("5"))).isEqualTo(bd("0.03"));
        assertThat(MoneyUtil.percentOf(null, bd("5"))).isEqualTo(bd("0.00"));
    }

    @Test
    void taxIncludedForInclusivePrices() {
        // 1050 incl. 5% GST: tax = 1050 * 5 / 105 = 50
        assertThat(MoneyUtil.taxIncluded(bd("1050"), bd("5"))).isEqualTo(bd("50.00"));
        assertThat(MoneyUtil.taxIncluded(bd("1999"), bd("5"))).isEqualTo(bd("95.19"));
    }

    @Test
    void discountPercent() {
        assertThat(MoneyUtil.discountPercent(bd("2000"), bd("1500"))).isEqualTo(bd("25.00"));
        assertThat(MoneyUtil.discountPercent(bd("1999"), bd("1999"))).isEqualTo(bd("0.00"));
        assertThat(MoneyUtil.discountPercent(bd("0"), bd("10"))).isEqualTo(bd("0.00"));
        assertThat(MoneyUtil.discountPercent(bd("999"), bd("1200"))).isEqualTo(bd("0.00"));
    }

    @Test
    void minMaxAndClamp() {
        assertThat(MoneyUtil.min(bd("5"), bd("7.5"))).isEqualTo(bd("5.00"));
        assertThat(MoneyUtil.max(bd("5"), bd("7.5"))).isEqualTo(bd("7.50"));
        assertThat(MoneyUtil.nonNegative(bd("-3"))).isEqualTo(bd("0.00"));
        assertThat(MoneyUtil.nonNegative(bd("3"))).isEqualTo(bd("3.00"));
    }

    @Test
    void comparisonsIgnoreScale() {
        assertThat(MoneyUtil.gte(bd("1999"), bd("1999.00"))).isTrue();
        assertThat(MoneyUtil.gt(bd("1999"), bd("1999.00"))).isFalse();
        assertThat(MoneyUtil.isPositive(bd("0.01"))).isTrue();
        assertThat(MoneyUtil.isPositive(null)).isFalse();
    }
}
