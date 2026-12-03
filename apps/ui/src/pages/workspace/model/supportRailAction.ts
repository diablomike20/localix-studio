import { createElement } from 'react'
import { Coffee } from 'lucide-react'

import type { RailArea } from '@/widgets/workspace-shell'

/** The lab's tip page. */
export const SUPPORT_URL = 'https://buymeacoffee.com/localix'

/**
 * "Buy us a coffee": one more icon at the foot of the rail, beside Settings, drawn like its
 * neighbours (no colour, no badge), opening the lab's tip page in the browser. Customizable like
 * every rail entry, so a person can move it to the overflow menu.
 */
export function supportRailAction(open: (url: string) => void) {
  return {
    id: 'support',
    icon: createElement(Coffee, { className: 'size-4.5' }),
    label: 'Buy us a coffee',
    active: false,
    customizable: true,
    defaultArea: 'bottom' as RailArea,
    onClick: () => open(SUPPORT_URL),
  }
}
