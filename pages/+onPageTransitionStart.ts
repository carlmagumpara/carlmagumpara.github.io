import type { PageContextClient } from 'vike/types'
import { beginPageTransition } from '../lib/page-transition'

export async function onPageTransitionStart(_pageContext: Partial<PageContextClient>) {
  await beginPageTransition()
}
