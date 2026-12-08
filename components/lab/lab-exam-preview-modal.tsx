"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "react-toastify"
import { Eye, FlaskConical, TestTube2 } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  type LabDepartment,
  type LabSpecimenType,
  type LabUnit,
  type ExaminationDetailResponse,
  type LabReferenceRange,
  getExaminationDetail,
} from "@/lib/medlab-client"
import type { ProductOption } from "./lab-exam-wizard-modal"

interface LabExamPreviewModalProps {
  open: boolean
  examinationId: string | null
  departments: LabDepartment[]
  specimenTypes: LabSpecimenType[]
  units: LabUnit[]
  productById: Map<string, ProductOption>
  onClose: () => void
}

export function LabExamPreviewModal({
  open,
  examinationId,
  departments,
  specimenTypes,
  units,
  productById,
  onClose,
}: LabExamPreviewModalProps) {
  const [detail, setDetail] = useState<ExaminationDetailResponse | null>(null)
  const [loading, setLoading] = useState(false)

  // Interactive preview patient context + mock answers
  const [previewSex, setPreviewSex] = useState<"ANY" | "FEMALE" | "MALE">("ANY")
  const [previewPregnant, setPreviewPregnant] = useState(false)
  const [previewFasting, setPreviewFasting] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [selectedUnits, setSelectedUnits] = useState<Record<string, string>>({})

  const unitById = useMemo(() => {
    const m = new Map<string, LabUnit>()
    for (const u of units) m.set(u.id, u)
    return m
  }, [units])

  useEffect(() => {
    if (!open || !examinationId) return
    let cancelled = false
    setLoading(true)
    setValues({})
    setSelectedUnits({})
    getExaminationDetail(examinationId)
      .then((res) => {
        if (!cancelled && res.data) {
          setDetail(res.data)
          const defaults: Record<string, string> = {}
          for (const f of res.data.fields) {
            const firstUnit = f.allowedUnitIds?.[0] || f.componentVersion.defaultUnitId
            if (firstUnit) defaults[f.componentDefinition.id] = firstUnit
          }
          setSelectedUnits(defaults)
        }
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load preview"))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, examinationId])

  const matchRange = (ranges: LabReferenceRange[], unitId?: string | null): LabReferenceRange | null => {
    if (!ranges.length) return null
    const unitMatched = unitId ? ranges.filter((r) => !r.unitId || r.unitId === unitId) : ranges
    const pool = unitMatched.length > 0 ? unitMatched : ranges
    let best: LabReferenceRange | null = null
    let bestScore = -1
    for (const r of pool) {
      if (r.sexContext !== "ANY" && previewSex !== "ANY" && r.sexContext !== previewSex) continue
      if (r.pregnancyContext === "PREGNANT" && !previewPregnant) continue
      if (r.pregnancyContext === "NOT_PREGNANT" && previewPregnant) continue
      if (r.fastingContext === "FASTING" && !previewFasting) continue
      let score = 0
      if (unitId && r.unitId === unitId) score += 3
      if (r.sexContext !== "ANY" && r.sexContext === previewSex) score += 2
      if (r.pregnancyContext === "PREGNANT" && previewPregnant) score += 2
      if (r.fastingContext === "FASTING" && previewFasting) score += 1
      if (score > bestScore) {
        bestScore = score
        best = r
      }
    }
    return best || pool[0]
  }

  const dept = detail ? departments.find((d) => d.id === detail.examination.departmentId) : null
  const specimen = detail?.activeVersion?.defaultSpecimenTypeId
    ? specimenTypes.find((s) => s.id === detail.activeVersion?.defaultSpecimenTypeId)
    : null
  const linkedProductIds = detail
    ? detail.examination.linkedProductIds?.length
      ? detail.examination.linkedProductIds
      : detail.examination.externalProductId
        ? [detail.examination.externalProductId]
        : []
    : []
  const linkedProductNames = linkedProductIds
    .map((id) => productById.get(id.toLowerCase())?.name)
    .filter(Boolean) as string[]

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-3xl lg:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-3xl">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Eye className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold truncate">
                {detail ? `${detail.examination.name} — Answer Form Preview` : "Examination Preview"}
              </DialogTitle>
              {detail && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <Badge variant="outline" className="font-mono text-[10px]">{detail.examination.code}</Badge>
                  {dept && <Badge variant="secondary" className="text-[10px]">{dept.name}</Badge>}
                  {specimen && (
                    <Badge variant="outline" className="text-[10px] inline-flex items-center gap-1">
                      <TestTube2 className="h-2.5 w-2.5" /> {specimen.name}
                    </Badge>
                  )}
                  {linkedProductIds.length > 0 &&
                    linkedProductIds.map((pid) => {
                      const prod = productById.get(pid.toLowerCase())
                      return (
                        <Badge
                          key={pid}
                          variant="outline"
                          className="text-[10px] text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
                        >
                          {prod ? `${prod.name}${prod.code ? ` (${prod.code})` : ""}` : "Linked product"}
                        </Badge>
                      )
                    })}
                </div>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {loading || !detail ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading preview…</div>
          ) : (
            <>
              {/* Interactive Patient Context Simulator */}
              <div className="rounded-2xl border border-border/70 bg-muted/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[11px] font-medium text-muted-foreground">Simulate Patient Context:</span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-full border border-border bg-background p-0.5">
                    {(["ANY", "FEMALE", "MALE"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setPreviewSex(s)
                          if (s === "MALE") setPreviewPregnant(false)
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                          previewSex === s ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {s === "ANY" ? "Any" : s === "FEMALE" ? "Female" : "Male"}
                      </button>
                    ))}
                  </div>
                  {previewSex !== "MALE" && (
                    <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                      <input type="checkbox" checked={previewPregnant} onChange={(e) => setPreviewPregnant(e.target.checked)} />
                      Pregnant
                    </label>
                  )}
                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                    <input type="checkbox" checked={previewFasting} onChange={(e) => setPreviewFasting(e.target.checked)} />
                    Fasting
                  </label>
                </div>
              </div>

              {/* Result Entry Preview */}
              {detail.fields.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-2">
                  <FlaskConical className="h-7 w-7 text-muted-foreground mx-auto opacity-50" />
                  <div className="text-xs font-medium text-muted-foreground">
                    No result fields are attached to this examination yet.
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {detail.fields.map((f) => {
                    const allowedUnits = (
                      f.allowedUnitIds && f.allowedUnitIds.length > 0
                        ? f.allowedUnitIds
                        : f.componentVersion.defaultUnitId
                          ? [f.componentVersion.defaultUnitId]
                          : []
                    )
                      .map((id) => unitById.get(id))
                      .filter(Boolean) as LabUnit[]
                    const activeUnitId =
                      selectedUnits[f.componentDefinition.id] || allowedUnits[0]?.id || f.componentVersion.defaultUnitId || null
                    const unit = activeUnitId ? unitById.get(activeUnitId) || null : null
                    const val = values[f.componentDefinition.id] || ""
                    const activeRange =
                      f.componentVersion.archetype === "NUMERIC" ? matchRange(f.referenceRanges, activeUnitId) : null
                    const num = val.trim() ? Number(val) : NaN
                    let flag: "NORMAL" | "LOW" | "HIGH" | null = null
                    if (activeRange && Number.isFinite(num)) {
                      if (activeRange.lowerLimit != null && num < activeRange.lowerLimit) flag = "LOW"
                      else if (activeRange.upperLimit != null && num > activeRange.upperLimit) flag = "HIGH"
                      else flag = "NORMAL"
                    }

                    return (
                      <div
                        key={f.examComponentId}
                        className="rounded-2xl border border-border/70 bg-card p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground">
                              {f.componentDefinition.name}
                            </span>
                            {f.required && <span className="text-destructive text-xs font-bold">*</span>}
                            <span className="font-mono text-[10px] text-muted-foreground">
                              ({f.componentDefinition.code})
                            </span>
                          </div>
                          {activeRange && (
                            <span className="text-[11px] font-mono text-muted-foreground">
                              Ref: {activeRange.lowerLimit ?? "—"}–{activeRange.upperLimit ?? "—"} {unit?.displayName || ""}
                            </span>
                          )}
                        </div>

                        {f.componentVersion.archetype === "NUMERIC" ? (
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <input
                                type="number"
                                step="any"
                                value={val}
                                onChange={(e) => setValues((prev) => ({ ...prev, [f.componentDefinition.id]: e.target.value }))}
                                placeholder="Enter numeric value…"
                                className={`h-9 w-full rounded-xl border border-border/70 bg-background px-3 text-xs ${
                                  allowedUnits.length === 1 ? "pr-16" : ""
                                }`}
                              />
                              {allowedUnits.length === 1 && unit && (
                                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-muted-foreground">
                                  {unit.displayName}
                                </span>
                              )}
                            </div>
                            {allowedUnits.length > 1 && (
                              <div className="w-32 shrink-0">
                                <Select
                                  value={activeUnitId || undefined}
                                  onValueChange={(uid) =>
                                    setSelectedUnits((prev) => ({ ...prev, [f.componentDefinition.id]: uid }))
                                  }
                                >
                                  <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs font-mono">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {allowedUnits.map((u) => (
                                      <SelectItem key={u.id} value={u.id} className="text-xs font-mono">
                                        {u.displayName}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            )}
                            {flag && (
                              <Badge
                                variant="outline"
                                className={`text-[10px] shrink-0 ${
                                  flag === "NORMAL"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                }`}
                              >
                                {flag}
                              </Badge>
                            )}
                          </div>
                        ) : f.componentVersion.archetype === "QUALITATIVE" || f.componentVersion.archetype === "ENUM" ? (
                          <div className="flex flex-wrap gap-1.5">
                            {f.options.length > 0 ? (
                              f.options.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setValues((prev) => ({ ...prev, [f.componentDefinition.id]: opt.code }))}
                                  className={`rounded-full px-3 py-1 text-xs font-medium border transition cursor-pointer ${
                                    val === opt.code
                                      ? "bg-primary text-primary-foreground border-primary"
                                      : "bg-background text-foreground border-border hover:border-primary/50"
                                  }`}
                                >
                                  {opt.displayName}
                                </button>
                              ))
                            ) : (
                              <span className="text-[11px] text-amber-600 italic">No options configured yet</span>
                            )}
                          </div>
                        ) : f.componentVersion.archetype === "BOOLEAN" ? (
                          <div className="flex gap-2">
                            {["Yes", "No"].map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setValues((prev) => ({ ...prev, [f.componentDefinition.id]: opt }))}
                                className={`rounded-full px-4 py-1 text-xs font-medium border cursor-pointer ${
                                  val === opt
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-background text-foreground border-border"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <textarea
                            rows={2}
                            value={val}
                            onChange={(e) => setValues((prev) => ({ ...prev, [f.componentDefinition.id]: e.target.value }))}
                            placeholder="Enter observation / narrative…"
                            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs resize-none"
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
