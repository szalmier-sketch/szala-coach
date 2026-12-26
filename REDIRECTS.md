# Redirect migration map

The existing Wix site could not be accessed from the implementation environment, so its indexed paths have not been inferred. Crawl/export Search Console and Wix URLs before launch, then map every indexed URL below.

| Old URL | New URL | Status |
| --- | --- | --- |
| `/` | `/pl/` | Proposed default Polish home |
| `/kalkulator-paliwa/` | `/pl/kalkulator-paliwa/` | Public alias for Instagram bios and stories |
| _Add exported Wix URL_ | _New bilingual target_ | Pending |

Implement approved 301 redirects in Cloudflare Pages (`public/_redirects`) only after this table is complete. Do not redirect removed pages to the homepage unless their content is genuinely equivalent.
