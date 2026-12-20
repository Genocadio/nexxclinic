"use client"

import React from "react"
import { IntelDatePicker } from "@/components/ui/intel-date-picker"

interface DatePickerGridProps {
  value?: string // ISO YYYY-MM-DD
  onChange?: (isoDate: string) => void
  className?: string
}

/**
 * Legacy wrapper kept for backward compatibility; delegates to IntelDatePicker.
 */
export function DatePickerGrid({ value = "", onChange, className }: DatePickerGridProps) {
  return <IntelDatePicker value={value} onChange={onChange} className={className} />
}
