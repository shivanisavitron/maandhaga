/** JSON for a <script type="application/ld+json">: `<` is escaped so CMS/product text can never close the tag. */
export function safeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
