// The app's link grammar for a surface that takes links as text: a pasted `@file:…` or
// `localix://…` becomes the target a drag of that thing carries (`contextLinks.ts` says why).
export { linksInText } from '@/shared/lib/contextLinks'
export type { TextLinks } from '@/shared/lib/contextLinks'
