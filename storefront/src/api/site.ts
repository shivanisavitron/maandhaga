import type { CmsPage, NewsletterResult, SiteConfig } from '../types/site'
import { api } from './client'

export const siteApi = {
  config: (signal?: AbortSignal) => api.get<SiteConfig>('/site/config', undefined, signal),
  page: (slug: string, signal?: AbortSignal) => api.get<CmsPage>(`/pages/${encodeURIComponent(slug)}`, undefined, signal),
  subscribe: (email: string) => api.post<NewsletterResult>('/newsletter/subscribe', { email }),
}
