'use client'

import { Icon as IconifyIcon } from '@iconify/react'
import { useState } from 'react'
import { cn } from '../../lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/primitives/tooltip'
import { PlanViewModal } from './PlanViewModal'

const TOOLBAR_BTN =
  'flex items-center justify-center w-8 text-muted-foreground/80 transition-colors hover:bg-white/8 hover:text-foreground/90'

export function PlanViewToggle() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            className={cn(TOOLBAR_BTN)}
            data-testid="plan-open"
            onClick={() => setOpen(true)}
            type="button"
          >
            <IconifyIcon height={14} icon="mdi:floor-plan" width={14} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">平面図</TooltipContent>
      </Tooltip>
      <PlanViewModal onClose={() => setOpen(false)} open={open} />
    </>
  )
}
