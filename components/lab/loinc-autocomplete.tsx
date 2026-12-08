"use client"

import { useEffect, useRef, useState } from "react"
import { CheckCircle2, Loader2, Search, Sparkles, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { type LoincSuggestion, searchLoincTerms } from "@/lib/medlab-client"

interface LoincAutocompleteProps {
  kind: "exam" | "component"
  selectedCode: string
  onSelect: (item: LoincSuggestion) => void
  onClear: () => void
  placeholder?: string
}

export function LoincAutocomplete({
  kind,
  selectedCode,
  onSelect,
  onClear,
  placeholder,
}: LoincAutocompleteProps) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<LoincSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(() => {
      searchLoincTerms({ q, kind, limit: 8 })
        .then((res) => {
          if (cancelled) return
          setResults(res.data?.results || [])
          setUnavailable(Boolean(res.data?.unavailable))
        })
        .catch(() => {
          if (!cancelled) {
            setResults([])
            setUnavailable(true)
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 220)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, kind])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", onDocClick)
    return () => document.removeEventListener("mousedown", onDocClick)
  }, [])

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <Sparkles className="h-3 w-3 text-primary" />
          LOINC Standard Lookup
        </span>
        {selectedCode && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-mono">
            <CheckCircle2 className="h-2.5 w-2.5" />
            LOINC {selectedCode}
            <button
              type="button"
              onClick={onClear}
              title="Clear LOINC link"
              className="ml-0.5 hover:text-destructive cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          placeholder={
            placeholder ||
            (kind === "exam"
              ? "Search LOINC test/panel (e.g. CBC, Glucose, Malaria, Lipid) to auto-fill…"
              : "Search LOINC analyte (e.g. Hemoglobin, ALT, Creatinine) to auto-fill unit & type…")
          }
          className="h-9 w-full rounded-xl border border-primary/30 bg-primary/5 pl-8 pr-8 text-xs focus:border-primary outline-none"
        />
        {loading && (
          <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
        {!loading && query && (
          <button
            type="button"
            onClick={() => {
              setQuery("")
              setResults([])
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl divide-y divide-border/40">
          {loading && results.length === 0 ? (
            <div className="p-3 text-center text-xs text-muted-foreground">Searching LOINC 2.83…</div>
          ) : unavailable ? (
            <div className="p-3 text-center text-xs text-muted-foreground">
              LOINC terminology service unavailable — you can still enter details manually below.
            </div>
          ) : results.length === 0 ? (
            <div className="p-3 text-center text-xs text-muted-foreground">No LOINC matches for &ldquo;{query}&rdquo;.</div>
          ) : (
            results.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  onSelect(item)
                  setQuery("")
                  setOpen(false)
                }}
                className="w-full px-3 py-2 text-left hover:bg-primary/10 transition flex items-start justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.displayName || item.longCommonName}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{item.longCommonName}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0 pt-0.5">
                  <Badge variant="outline" className="font-mono text-[10px]">{item.code}</Badge>
                  {item.exampleUcumUnits && (
                    <Badge variant="secondary" className="font-mono text-[10px] text-sky-600 dark:text-sky-400">
                      {item.exampleUcumUnits}
                    </Badge>
                  )}
                  {item.system && (
                    <Badge variant="outline" className="text-[10px]">{item.system}</Badge>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
