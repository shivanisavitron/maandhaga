package com.maandhaga.adminops;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.maandhaga.service.adminops.CsvUtil;

class AdminOpsCsvUtilTest {

    @Test
    void plainFieldsAreNotQuoted() {
        assertThat(CsvUtil.field("a@b.com")).isEqualTo("a@b.com");
        assertThat(CsvUtil.field(null)).isEmpty();
        assertThat(CsvUtil.field("")).isEmpty();
    }

    @Test
    void commasQuotesAndLineBreaksAreQuotedAndQuotesDoubled() {
        assertThat(CsvUtil.field("a,b")).isEqualTo("\"a,b\"");
        assertThat(CsvUtil.field("say \"hi\"")).isEqualTo("\"say \"\"hi\"\"\"");
        assertThat(CsvUtil.field("line1\nline2")).isEqualTo("\"line1\nline2\"");
        assertThat(CsvUtil.field("line1\r\nline2")).isEqualTo("\"line1\r\nline2\"");
    }

    @Test
    void formulaPrefixesAreNeutralised() {
        assertThat(CsvUtil.field("=1+1")).isEqualTo("'=1+1");
        assertThat(CsvUtil.field("+x@y.com")).isEqualTo("'+x@y.com");
        assertThat(CsvUtil.field("-x")).isEqualTo("'-x");
        assertThat(CsvUtil.field("@SUM(A1)")).isEqualTo("'@SUM(A1)");
        assertThat(CsvUtil.field("\t=cmd")).isEqualTo("'\t=cmd");
        // neutralised and still quoted when it also contains a comma
        assertThat(CsvUtil.field("=a,b")).isEqualTo("\"'=a,b\"");
        // only a LEADING character matters
        assertThat(CsvUtil.field("a=b")).isEqualTo("a=b");
    }

    @Test
    void rowsAreJoinedWithCommasAndEndWithCrlf() {
        StringBuilder sb = new StringBuilder();
        CsvUtil.row(sb, "email", "a,b", null, "x\"y");
        assertThat(sb.toString()).isEqualTo("email,\"a,b\",,\"x\"\"y\"\r\n");
    }
}
