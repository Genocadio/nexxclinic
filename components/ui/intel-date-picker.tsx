"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react"
import { cn } from "@/lib/utils"

const MONTHS = [
  { num: "01", short: "Jan", full: "January" },
  { num: "02", short: "Feb", full: "February" },
  { num: "03", short: "Mar", full: "March" },
  { num: "04", short: "Apr", full: "April" },
  { num: "05", short: "May", full: "May" },
  { num: "06", short: "Jun", full: "June" },
  { num: "07", short: "Jul", full: "July" },
  { num: "08", short: "Aug", full: "August" },
  { num: "09", short: "Sep", full: "September" },
  { num: "10", short: "Oct", full: "October" },
  { num: "11", short: "Nov", full: "November" },
  { num: "12", short: "Dec", full: "December" },
] as const

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

type DateSegment = "day" | "month" | "year"

function daysInMonth(month: number, year: number): number {
  if (!month || month < 1 || month > 12) return 31
  const y = year && year >= 1900 ? year : 2000
  return new Date(y, month, 0).getDate()
}

function isoToParts(iso?: string): { day: string; month: string; year: string } {
  if (!iso) return { day: "", month: "", year: "" }
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return { day: "", month: "", year: "" }
  return { day: m[3], month: m[2], year: m[1] }
}

function partsToDisplay(day: string, month: string, year: string): string {
  if (!day && !month && !year) return ""
  if (!month && !year) return day
  if (!year) return `${day}/${month}`
  return `${day}/${month}/${year}`
}

function nextEmptySegment(
  current: DateSegment,
  dStr: string,
  mStr: string,
  yStr: string,
): DateSegment | null {
  const order: Record<DateSegment, DateSegment[]> = {
    day: ["month", "year"],
    month: ["year", "day"],
    year: ["month", "day"],
  }
  const incomplete: Record<DateSegment, boolean> = {
    day: dStr.length < 2,
    month: mStr.length < 2,
    year: yStr.length < 4,
  }
  for (const seg of order[current]) {
    if (incomplete[seg]) return seg
  }
  return null
}

function parseSlashSegments(raw: string): { day: string; month: string; year: string } {
  // Accept ISO paste/input (YYYY-MM-DD)
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) return { day: iso[3], month: iso[2], year: iso[1] }

  if (raw.includes("/")) {
    const parts = raw.split("/")
    const day = (parts[0] || "").replace(/\D/g, "").slice(0, 2)
    const monthRaw = (parts[1] || "").replace(/\D/g, "")
    const yearRaw = (parts[2] || "").replace(/\D/g, "")

    // Handle "DD/MMYYYY" typed without a second slash (year digits spill into month segment).
    if (parts.length === 2 && monthRaw.length > 2) {
      return {
        day,
        month: monthRaw.slice(0, 2),
        year: monthRaw.slice(2, 6),
      }
    }

    return {
      day,
      month: monthRaw.slice(0, 2),
      year: yearRaw.slice(0, 4),
    }
  }

  const clean = raw.replace(/\D/g, "").slice(0, 8)
  return {
    day: clean.slice(0, 2),
    month: clean.slice(2, 4),
    year: clean.slice(4, 8),
  }
}

function detectSegmentAtCursor(text: string, cursorPos: number | null): DateSegment {
  if (cursorPos === null || cursorPos === undefined) return "day"

  const firstSlash = text.indexOf("/")
  if (firstSlash === -1) {
    // No slashes: infer from digit position (DDMMYYYY).
    const digits = text.replace(/\D/g, "")
    const pos = Math.min(cursorPos, digits.length)
    if (pos <= 2 && digits.length <= 2) return "day"
    if (pos <= 4) return "month"
    return "year"
  }

  if (cursorPos <= firstSlash) return "day"

  const secondSlash = text.indexOf("/", firstSlash + 1)
  if (secondSlash !== -1) {
    return cursorPos <= secondSlash ? "month" : "year"
  }

  // No second slash yet (e.g. "DD/MM"): if month is complete and cursor is at/past end,
  // treat as year so typing continues into the year segment.
  const monthPart = text.slice(firstSlash + 1).replace(/\D/g, "")
  if (monthPart.length >= 2 && cursorPos >= firstSlash + 1 + monthPart.length) return "year"
  return "month"
}

function cursorPosForSegment(seg: DateSegment, d: string, m: string, y: string): number {
  if (seg === "day") return d.length
  if (seg === "month") return d.length + 1 + m.length
  return d.length + 1 + m.length + 1 + y.length
}

interface IntelDatePickerProps {
  value?: string // ISO YYYY-MM-DD
  onChange?: (isoDate: string) => void
  minYear?: number
  maxYear?: number
  placeholder?: string
  disabled?: boolean
  className?: string
  inputClassName?: string
  "aria-label"?: string
}

export function IntelDatePicker({
  value = "",
  onChange,
  minYear = 1920,
  maxYear = new Date().getFullYear() + 20,
  placeholder = "DD/MM/YYYY",
  disabled = false,
  className,
  inputClassName,
  "aria-label": ariaLabel = "Date of birth",
}: IntelDatePickerProps) {
  const initial = isoToParts(value)
  const [day, setDay] = useState(initial.day)
  const [month, setMonth] = useState(initial.month)
  const [year, setYear] = useState(initial.year)
  const [activeStage, setActiveStage] = useState<DateSegment>("day")
  const [mode, setMode] = useState<"closed" | "suggest" | "calendar">("closed")
  const [calView, setCalView] = useState<"days" | "months" | "years">("days")
  const [calMonth, setCalMonth] = useState(() => (initial.month ? Number(initial.month) : new Date().getMonth() + 1))
  const [calYear, setCalYear] = useState(() => (initial.year ? Number(initial.year) : Math.min(1995, maxYear)))

  const containerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number
    left: number
    openUpward: boolean
  } | null>(null)

  const display = useMemo(() => partsToDisplay(day, month, year), [day, month, year])

  const updatePopoverPosition = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const openUpward = spaceBelow < 260 && rect.top > spaceBelow
    setPopoverCoords({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 296)),
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      openUpward,
    })
  }, [])

  useEffect(() => {
    if (mode === "closed") {
      setPopoverCoords(null)
      return
    }
    updatePopoverPosition()
    window.addEventListener("resize", updatePopoverPosition)
    window.addEventListener("scroll", updatePopoverPosition, true)
    return () => {
      window.removeEventListener("resize", updatePopoverPosition)
      window.removeEventListener("scroll", updatePopoverPosition, true)
    }
  }, [mode, updatePopoverPosition])

  // Sync external value changes
  useEffect(() => {
    const parsed = isoToParts(value)
    if (value && (parsed.day !== day || parsed.month !== month || parsed.year !== year)) {
      setDay(parsed.day)
      setMonth(parsed.month)
      setYear(parsed.year)
      if (parsed.month) setCalMonth(Number(parsed.month))
      if (parsed.year) setCalYear(Number(parsed.year))
    } else if (!value && (day || month || year)) {
      // Only clear if all parts were previously complete (external reset)
      if (day.length === 2 && month.length === 2 && year.length === 4) {
        setDay("")
        setMonth("")
        setYear("")
      }
    }
  }, [value])

  // Close popover on click outside
  useEffect(() => {
    if (mode === "closed") return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setMode("closed")
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [mode])

  const emitIfComplete = (dStr: string, mStr: string, yStr: string) => {
    if (dStr.length === 2 && mStr.length === 2 && yStr.length === 4) {
      const d = Number(dStr)
      const m = Number(mStr)
      const y = Number(yStr)
      if (m >= 1 && m <= 12 && y >= minYear && y <= maxYear) {
        const maxD = daysInMonth(m, y)
        const clampedD = Math.min(Math.max(1, d), maxD)
        const iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(clampedD).padStart(2, "0")}`
        onChange?.(iso)
        return true
      }
    }
    onChange?.("")
    return false
  }

  const syncCursorToSegment = (seg: DateSegment, dStr: string, mStr: string, yStr: string) => {
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      const text = partsToDisplay(dStr, mStr, yStr)
      if (seg === "day") {
        el.setSelectionRange(0, dStr.length)
      } else if (seg === "month") {
        const start = Math.min(dStr.length + 1, text.length)
        el.setSelectionRange(start, Math.min(start + mStr.length, text.length))
      } else {
        const lastSlash = text.lastIndexOf("/")
        const start = lastSlash >= 0 ? lastSlash + 1 : text.length
        el.setSelectionRange(start, text.length)
      }
      setActiveStage(seg)
    })
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value

    if (!raw.trim()) {
      setDay("")
      setMonth("")
      setYear("")
      setActiveStage("day")
      onChange?.("")
      setMode("suggest")
      return
    }

    const parsed = parseSlashSegments(raw)
    let nextDay = parsed.day
    let nextMonth = parsed.month
    let nextYear = parsed.year

    // Segment is determined by the parsed result (stable for typed and pasted values),
    // not the raw cursor position, which breaks when formatting adds/removes slashes.
    let seg: DateSegment = "year"
    if (nextDay.length < 2) seg = "day"
    else if (nextMonth.length < 2) seg = "month"

    // Clamp day <= 31 and month <= 12
    if (nextDay.length === 2) {
      const dNum = Number(nextDay)
      if (dNum > 31) nextDay = "31"
      if (dNum === 0) nextDay = "01"
    }
    // Smart month shortcut: typing 2..9 as first month digit auto-pads to 02..09
    if (seg === "month" && nextMonth.length === 1 && month.length === 0) {
      const mFirst = Number(nextMonth)
      if (mFirst >= 2 && mFirst <= 9) {
        nextMonth = `0${mFirst}`
      }
    }
    if (nextMonth.length === 2) {
      const mNum = Number(nextMonth)
      if (mNum > 12) nextMonth = "12"
      if (mNum === 0) nextMonth = "01"
    }

    setDay(nextDay)
    setMonth(nextMonth)
    setYear(nextYear)
    setActiveStage(seg)
    setMode("suggest")

    if (nextMonth.length === 2) setCalMonth(Number(nextMonth))
    if (nextYear.length === 4) {
      const yNum = Number(nextYear)
      if (yNum >= minYear && yNum <= maxYear) setCalYear(yNum)
    }

    // Keep cursor at the active segment boundary after value reformatting.
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      const pos = cursorPosForSegment(seg, nextDay, nextMonth, nextYear)
      el.setSelectionRange(pos, pos)
    })

    emitIfComplete(nextDay, nextMonth, nextYear)
  }

  const updateActiveStageFromCursor = () => {
    const el = inputRef.current
    if (!el) return
    const seg = detectSegmentAtCursor(el.value, el.selectionStart)
    setActiveStage(seg)
  }

  const isEditMode = day.length === 2 && month.length === 2 && year.length === 4

  const advanceOrClose = (current: DateSegment, dStr: string, mStr: string, yStr: string) => {
    emitIfComplete(dStr, mStr, yStr)
    if (isEditMode) {
      // Edit mode: close suggestion popover after selecting
      setMode("closed")
      return
    }
    const next = nextEmptySegment(current, dStr, mStr, yStr)
    if (!next) {
      setMode("closed")
    } else {
      setMode("suggest")
      setActiveStage(next)
      syncCursorToSegment(next, dStr, mStr, yStr)
    }
  }

  const selectDay = (dNum: number) => {
    const dStr = String(dNum).padStart(2, "0")
    setDay(dStr)
    advanceOrClose("day", dStr, month, year)
  }

  const selectMonth = (mNumStr: string) => {
    setMonth(mNumStr)
    setCalMonth(Number(mNumStr))
    advanceOrClose("month", day, mNumStr, year)
  }

  const selectYear = (yNum: number) => {
    const yStr = String(yNum).padStart(4, "0")
    setYear(yStr)
    setCalYear(yNum)
    advanceOrClose("year", day, month, yStr)
  }

  const selectCalendarDate = (dNum: number) => {
    const dStr = String(dNum).padStart(2, "0")
    const mStr = String(calMonth).padStart(2, "0")
    const yStr = String(calYear).padStart(4, "0")
    setDay(dStr)
    setMonth(mStr)
    setYear(yStr)
    emitIfComplete(dStr, mStr, yStr)
    setMode("closed")
  }

  // Year suggestions: prefix matches first (e.g. "19" -> 1999..1900), then substring matches (e.g. "11" -> 2011, 1911...)
  const suggestedYears = useMemo(() => {
    const allYears: number[] = []
    for (let y = maxYear; y >= minYear; y--) {
      allYears.push(y)
    }
    if (!year || year.length === 4) {
      return allYears
    }
    const prefixMatches = allYears.filter((y) => String(y).startsWith(year))
    if (prefixMatches.length > 0) {
      return prefixMatches
    }
    const containsMatches = allYears.filter((y) => String(y).includes(year))
    return containsMatches
  }, [year, minYear, maxYear])

  const maxDayForMonth = useMemo(() => {
    const m = Number(month) || 1
    const y = year.length === 4 ? Number(year) : 2000
    return daysInMonth(m, y)
  }, [month, year])

  // Calendar grid cells
  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth - 1, 1).getDay()
    const totalDays = daysInMonth(calMonth, calYear)
    const cells: Array<number | null> = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let d = 1; d <= totalDays; d++) cells.push(d)
    return cells
  }, [calMonth, calYear])

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <div
        className={cn(
          "flex h-10 w-full min-w-0 items-center overflow-hidden rounded-md border border-border/70 bg-background dark:bg-input/30 shadow-xs transition-[color,box-shadow] outline-none",
          "focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]",
          disabled && "pointer-events-none cursor-not-allowed opacity-50",
          inputClassName,
        )}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          disabled={disabled}
          value={display}
          placeholder={placeholder}
          onFocus={() => {
            setMode("suggest")
            updateActiveStageFromCursor()
          }}
          onClick={updateActiveStageFromCursor}
          onKeyUp={updateActiveStageFromCursor}
          onChange={handleInputChange}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setMode("closed")
            } else if (
              e.key === "Enter" &&
              activeStage === "year" &&
              year.length > 0 &&
              year.length < 4 &&
              suggestedYears.length > 0
            ) {
              e.preventDefault()
              selectYear(suggestedYears[0])
            }
          }}
          className="h-full w-full min-w-0 bg-transparent px-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none md:text-sm tabular-nums"
        />

        {display && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              setDay("")
              setMonth("")
              setYear("")
              setActiveStage("day")
              onChange?.("")
              requestAnimationFrame(() => inputRef.current?.focus())
            }}
            aria-label="Clear date"
            className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault()
          }}
          onClick={() => {
            setCalView("days")
            setMode((prev) => (prev === "calendar" ? "closed" : "calendar"))
          }}
          aria-label="Open calendar"
          title="Pick from calendar"
          className="flex h-full shrink-0 items-center justify-center px-2.5 text-muted-foreground hover:text-foreground hover:bg-muted/40 border-l border-border/60 transition-colors cursor-pointer"
        >
          <Calendar className="h-4 w-4" />
        </button>
      </div>

      {/* Intelligent Auto-Suggestion Popover (portaled above all backdrop-blur cards) */}
      {mode === "suggest" &&
        popoverCoords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            data-intel-date-picker-popover=""
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: popoverCoords.left,
              top: popoverCoords.top,
              transform: popoverCoords.openUpward ? "translateY(-100%)" : undefined,
            }}
            className="pointer-events-auto z-[9999] w-72 rounded-xl border border-border bg-popover p-2.5 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-100"
          >
            {/* Segment Switcher Tabs: edit Day, Month, or Year in any order */}
            <div className="flex items-center justify-between gap-1 mb-2 pb-1.5 border-b border-border/50">
              <div className="flex items-center gap-1">
                {([
                  { id: "day", label: day || "DD" },
                  { id: "month", label: month || "MM" },
                  { id: "year", label: year || "YYYY" },
                ] as const).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      setActiveStage(seg.id)
                      syncCursorToSegment(seg.id, day, month, year)
                    }}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer",
                      activeStage === seg.id
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "bg-muted/50 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-muted-foreground capitalize">{activeStage}</span>
            </div>

            {activeStage === "day" && (
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: maxDayForMonth }, (_, i) => i + 1).map((dNum) => {
                  const dStr = String(dNum).padStart(2, "0")
                  const isExact = day === dStr
                  const isMatch = day.length === 1 && dStr.startsWith(day)
                  return (
                    <button
                      key={dNum}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault()
                        selectDay(dNum)
                      }}
                      className={cn(
                        "h-7 rounded-md text-xs font-medium tabular-nums transition-colors cursor-pointer",
                        isExact
                          ? "bg-primary text-primary-foreground font-semibold"
                          : isMatch
                            ? "bg-primary/15 text-primary font-semibold"
                            : "hover:bg-muted text-foreground",
                      )}
                    >
                      {dNum}
                    </button>
                  )
                })}
              </div>
            )}

            {activeStage === "month" && (
              <div className="grid grid-cols-4 gap-1">
                {MONTHS.map((m) => {
                  const isExact = month === m.num
                  const isPrefix = month.length === 1 && m.num.startsWith(month)
                  return (
                    <button
                      key={m.num}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault()
                        selectMonth(m.num)
                      }}
                      className={cn(
                        "h-8 rounded-md px-1.5 text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer",
                        isExact
                          ? "bg-primary text-primary-foreground font-semibold"
                          : isPrefix
                            ? "bg-primary/15 text-primary font-semibold"
                            : "hover:bg-muted text-foreground",
                      )}
                    >
                      <span>{m.short}</span>
                      <span className="text-[10px] opacity-65 font-mono">{m.num}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {activeStage === "year" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-muted-foreground px-0.5">
                  <span>Type year or pick below</span>
                  <span className="tabular-nums">{minYear}–{maxYear}</span>
                </div>
                {suggestedYears.length === 0 ? (
                  <p className="py-2 text-center text-xs text-muted-foreground">No matching year</p>
                ) : (
                  <div className="grid grid-cols-4 gap-1 max-h-48 overflow-y-auto pr-0.5">
                    {suggestedYears.map((y) => {
                      const isExact = year === String(y)
                      return (
                        <button
                          key={y}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            selectYear(y)
                          }}
                          className={cn(
                            "h-7 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer",
                            isExact
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "hover:bg-muted text-foreground",
                          )}
                        >
                          {y}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>,
          document.body,
        )}

      {/* Minimal Calendar Popover (portaled above all backdrop-blur cards) */}
      {mode === "calendar" &&
        popoverCoords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            data-intel-date-picker-popover=""
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: popoverCoords.left,
              top: popoverCoords.top,
              transform: popoverCoords.openUpward ? "translateY(-100%)" : undefined,
            }}
            className="pointer-events-auto z-[9999] w-72 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-100"
          >
            <div className="flex items-center justify-between gap-1.5 mb-2">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (calMonth === 1) {
                    setCalMonth(12)
                    setCalYear((y) => Math.max(minYear, y - 1))
                  } else {
                    setCalMonth((m) => m - 1)
                  }
                }}
                aria-label="Previous month"
                className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setCalView((v) => (v === "months" ? "days" : "months"))}
                  aria-label="Select month"
                  className={cn(
                    "h-7 rounded-md border px-2 text-xs font-medium cursor-pointer transition-colors",
                    calView === "months"
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border/60 bg-background hover:bg-muted",
                  )}
                >
                  {MONTHS[calMonth - 1]?.short || "Jan"}
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setCalView((v) => (v === "years" ? "days" : "years"))}
                  aria-label="Select year"
                  className={cn(
                    "h-7 rounded-md border px-2 text-xs font-mono cursor-pointer transition-colors",
                    calView === "years"
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border/60 bg-background hover:bg-muted",
                  )}
                >
                  {calYear}
                </button>
              </div>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (calMonth === 12) {
                    setCalMonth(1)
                    setCalYear((y) => Math.min(maxYear, y + 1))
                  } else {
                    setCalMonth((m) => m + 1)
                  }
                }}
                aria-label="Next month"
                className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {calView === "months" && (
              <div className="grid grid-cols-4 gap-1 py-1">
                {MONTHS.map((m) => {
                  const mNum = Number(m.num)
                  const active = calMonth === mNum
                  return (
                    <button
                      key={m.num}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setCalMonth(mNum)
                        setCalView("days")
                      }}
                      className={cn(
                        "h-8 rounded-md text-xs font-medium cursor-pointer transition-colors",
                        active
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "hover:bg-muted text-foreground",
                      )}
                    >
                      {m.short}
                    </button>
                  )
                })}
              </div>
            )}

            {calView === "years" && (
              <div className="grid grid-cols-4 gap-1 max-h-48 overflow-y-auto pr-0.5 py-1">
                {Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i).map((y) => {
                  const active = calYear === y
                  return (
                    <button
                      key={y}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setCalYear(y)
                        setCalView("days")
                      }}
                      className={cn(
                        "h-7 rounded-md text-xs font-mono tabular-nums cursor-pointer transition-colors",
                        active
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "hover:bg-muted text-foreground",
                      )}
                    >
                      {y}
                    </button>
                  )
                })}
              </div>
            )}

            {calView === "days" && (
              <>
                <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[10px] font-medium text-muted-foreground">
                  {WEEKDAYS.map((w) => (
                    <div key={w} className="py-0.5">
                      {w}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell, idx) =>
                    cell === null ? (
                      <div key={`empty-${idx}`} />
                    ) : (
                      <button
                        key={cell}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectCalendarDate(cell)}
                        className={cn(
                          "h-7 rounded-md text-xs tabular-nums transition-colors cursor-pointer",
                          day === String(cell).padStart(2, "0") &&
                            month === String(calMonth).padStart(2, "0") &&
                            year === String(calYear)
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "hover:bg-muted text-foreground",
                        )}
                      >
                        {cell}
                      </button>
                    ),
                  )}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
