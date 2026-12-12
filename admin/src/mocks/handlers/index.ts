/** Every mock handler, in matching order: literal sub-paths are registered before their `:id` siblings, the catch-all is last. */
import { authHandlers } from './auth'
import { categoryHandlers, inventoryHandlers, productHandlers, sizeColorHandlers } from './catalog'
import {
  bannerHandlers,
  collectionHandlers,
  menuHandlers,
  pageHandlers,
  sectionHandlers,
  settingsHandlers,
  siteHandlers,
  testimonialHandlers,
} from './cms'
import { mediaFileHandler, mediaHandlers } from './media'
import { orderHandlers, refundHandlers, returnHandlers } from './orders'
import { couponHandlers, customerHandlers, dashboardHandlers, newsletterHandlers, reviewHandlers } from './ops'
import { unhandledApi } from '../mockHttp'

export const mockHandlers = [
  ...authHandlers,
  ...dashboardHandlers,
  ...categoryHandlers,
  ...sizeColorHandlers,
  ...productHandlers,
  ...inventoryHandlers,
  ...mediaHandlers,
  ...orderHandlers,
  ...returnHandlers,
  ...refundHandlers,
  ...customerHandlers,
  ...couponHandlers,
  ...reviewHandlers,
  ...newsletterHandlers,
  ...settingsHandlers,
  ...bannerHandlers,
  ...sectionHandlers,
  ...collectionHandlers,
  ...testimonialHandlers,
  ...pageHandlers,
  ...menuHandlers,
  ...siteHandlers,
  mediaFileHandler,
  unhandledApi,
]
