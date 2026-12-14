// Карта сайта товаров.
// Раньше любая ошибка запроса молча превращалась в пустой список, и products.xml
// уходил в поисковики без единого URL. Теперь:
//  - запрос повторяет то, что делает витрина (GET /products?limit=100), без лишних параметров;
//  - если NUXT_BACKEND_ORIGIN не задан, берём публичный API (NUXT_PUBLIC_API_BASE);
//  - URL строится по id — так же, как ссылки в карточках (/product/:id);
//  - ошибки пишутся в лог, чтобы проблему было видно.
const PAGE_LIMIT = 100
const MAX_PAGES = 50

type ProductSitemapItem = {
  id?: string | number
  slug?: string | number
  updatedAt?: string
}

type ProductsResponse =
  | ProductSitemapItem[]
  | { data?: ProductSitemapItem[]; totalPages?: number; meta?: { totalPages?: number } }

function apiBase(): string {
  const origin = process.env.NUXT_BACKEND_ORIGIN?.replace(/\/$/, '')
  if (origin) return origin.endsWith('/api/v1') ? origin : `${origin}/api/v1`
  const publicBase = process.env.NUXT_PUBLIC_API_BASE?.replace(/\/$/, '')
  return publicBase || 'http://localhost:3001/api/v1'
}

export default defineEventHandler(async () => {
  const base = apiBase()
  const list: ProductSitemapItem[] = []

  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const query: Record<string, number> = { limit: PAGE_LIMIT }
      if (page > 1) query.page = page
      const res = await $fetch<ProductsResponse>(`${base}/products`, { query, timeout: 15000 })

      const batch = Array.isArray(res) ? res : (res?.data ?? [])
      list.push(...batch)

      const totalPages = Array.isArray(res) ? 1 : (res?.totalPages ?? res?.meta?.totalPages ?? 1)
      if (page >= totalPages || batch.length < PAGE_LIMIT) break
    }
  } catch (err) {
    console.error('[sitemap/products] не удалось получить товары:', (err as Error)?.message ?? err)
  }

  if (!list.length) console.warn(`[sitemap/products] пустой список товаров (API: ${base})`)

  const seen = new Set<string>()
  return list
    .map((p) => ({ p, key: String(p.id ?? p.slug ?? '') }))
    .filter(({ key }) => key && !seen.has(key) && seen.add(key))
    .map(({ p, key }) => ({
      loc: `/product/${encodeURIComponent(key)}`,
      priority: 0.8,
      changefreq: 'weekly' as const,
      ...(p.updatedAt ? { lastmod: p.updatedAt.slice(0, 10) } : {}),
    }))
})
