package com.maandhaga.service.adminops;

/**
 * Minimal RFC 4180 CSV writer helpers. Fields containing a comma, double quote, CR or LF are quoted with internal
 * quotes doubled; records end with CRLF. Values that a spreadsheet would interpret as a formula (leading
 * {@code = + - @}, tab or CR) get a leading apostrophe so a malicious subscriber e-mail cannot execute in Excel.
 */
public final class CsvUtil {

    public static final String EOL = "\r\n";

    private CsvUtil() {
    }

    /** One escaped field; null becomes an empty field. */
    public static String field(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        String v = value;
        char first = v.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
            v = "'" + v;
        }
        boolean quote = v.indexOf(',') >= 0 || v.indexOf('"') >= 0 || v.indexOf('\n') >= 0 || v.indexOf('\r') >= 0;
        if (!quote) {
            return v;
        }
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }

    /** Appends one record (escaped fields joined by commas, terminated by CRLF). */
    public static void row(StringBuilder out, String... fields) {
        for (int i = 0; i < fields.length; i++) {
            if (i > 0) {
                out.append(',');
            }
            out.append(field(fields[i]));
        }
        out.append(EOL);
    }
}
