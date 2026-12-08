"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "react-toastify"
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Ruler,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { LoincAutocomplete } from "./loinc-autocomplete"
import {
  type LabUnit,
  type ResultArchetype,
  type LoincSuggestion,
  getComponentDetail,
  createComponent,
  createComponentVersion,
  activateComponentVersion,
  updateComponent,
  addReferenceRange,
  deleteReferenceRange,
  addCriticalThreshold,
  deleteCriticalThreshold,
  addComponentOption,
  deleteComponentOption,
} from "@/lib/medlab-client"

interface DraftCritical {
  id?: string
  unitId?: string | null
  sexContext: string
  criticalLow?: number | null
  criticalHigh?: number | null
  requireAckBeforeRelease: boolean
}

interface DraftRange {
  id?: string
  unitId?: string | null
  sexContext: string
  ageMinDays?: number | null
  ageMaxDays?: number | null
  pregnancyContext: string
  gestationalMinWeeks?: number | null
  gestationalMaxWeeks?: number | null
  fastingContext: string
  lowerLimit?: number | null
  upperLimit?: number | null
  interpretationText?: string | null
}

interface DraftOption {
  id?: string
  code: string
  displayName: string
}

interface LabComponentWizardModalProps {
  open: boolean
  componentId: string | null // null = Create, string = Edit
  units: LabUnit[]
  allComponents?: Array<{ id: string; code: string; name: string }>
  onClose: () => void
  onSaved: () => Promise<void>
}

export function LabComponentWizardModal({
  open,
  componentId,
  units,
  allComponents = [],
  onClose,
  onSaved,
}: LabComponentWizardModalProps) {
  const isEdit = Boolean(componentId)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Step 1: Identity & Type
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [archetype, setArchetype] = useState<ResultArchetype>("NUMERIC")
  const [loincCode, setLoincCode] = useState("")
  const [description, setDescription] = useState("")
  const [usedInExams, setUsedInExams] = useState<Array<{ id: string; code: string; name: string }>>([])

  // Step 2: Multiple UCUM Units (Numeric; first = default) OR Allowed Options (Qualitative / Enum)
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([])
  const [unitSearch, setUnitSearch] = useState("")
  const [precision, setPrecision] = useState("1")
  const [options, setOptions] = useState<DraftOption[]>([])
  const [removedOptionIds, setRemovedOptionIds] = useState<string[]>([])
  const [newOptLabel, setNewOptLabel] = useState("")

  // Step 3: Reference Ranges (multi-identifier + per-unit)
  const [ranges, setRanges] = useState<DraftRange[]>([])
  const [removedRangeIds, setRemovedRangeIds] = useState<string[]>([])
  const [rangeUnitId, setRangeUnitId] = useState("")
  const [useSex, setUseSex] = useState(false)
  const [rangeSex, setRangeSex] = useState<"FEMALE" | "MALE">("FEMALE")
  const [useAge, setUseAge] = useState(false)
  const [ageMin, setAgeMin] = useState("")
  const [ageMax, setAgeMax] = useState("")
  const [ageUnit, setAgeUnit] = useState<"YEARS" | "MONTHS" | "DAYS">("YEARS")
  const [usePregnancy, setUsePregnancy] = useState(false)
  const [rangePregnancy, setRangePregnancy] = useState<"PREGNANT" | "NOT_PREGNANT">("PREGNANT")
  const [gestMinWeeks, setGestMinWeeks] = useState("")
  const [gestMaxWeeks, setGestMaxWeeks] = useState("")
  const [useFasting, setUseFasting] = useState(false)
  const [rangeFasting, setRangeFasting] = useState<"FASTING" | "RANDOM">("FASTING")
  const [rangeLow, setRangeLow] = useState("")
  const [rangeHigh, setRangeHigh] = useState("")
  const [rangeNote, setRangeNote] = useState("")

  // Critical / panic thresholds
  const [criticals, setCriticals] = useState<DraftCritical[]>([])
  const [removedCriticalIds, setRemovedCriticalIds] = useState<string[]>([])
  const [critLow, setCritLow] = useState("")
  const [critHigh, setCritHigh] = useState("")
  const [critSex, setCritSex] = useState<"ANY" | "FEMALE" | "MALE">("ANY")
  const [critRequireAck, setCritRequireAck] = useState(true)

  const unitById = useMemo(() => {
    const m = new Map<string, LabUnit>()
    for (const u of units) m.set(u.id, u)
    return m
  }, [units])

  useEffect(() => {
    if (!open) return
    setStep(1)
    setUnitSearch("")
    setNewOptLabel("")
    setRemovedOptionIds([])
    setRemovedRangeIds([])
    setRemovedCriticalIds([])
    setCritLow("")
    setCritHigh("")
    setCritSex("ANY")
    setCritRequireAck(true)
    setUseSex(false)
    setUseAge(false)
    setUsePregnancy(false)
    setUseFasting(false)
    setRangeLow("")
    setRangeHigh("")
    setRangeNote("")

    if (!componentId) {
      setCode("")
      setName("")
      setArchetype("NUMERIC")
      setLoincCode("")
      setDescription("")
      setSelectedUnitIds([])
      setRangeUnitId("")
      setPrecision("1")
      setOptions([
        { code: "POSITIVE", displayName: "Positive" },
        { code: "NEGATIVE", displayName: "Negative" },
      ])
      setRanges([])
      setCriticals([])
      setUsedInExams([])
      return
    }

    let cancelled = false
    setLoading(true)
    getComponentDetail(componentId)
      .then((res) => {
        if (cancelled || !res.data) return
        const d = res.data
        setCode(d.definition.code || "")
        setName(d.definition.name || "")
        setArchetype(d.activeVersion?.archetype || d.definition.defaultArchetype)
        setLoincCode(d.definition.loincCode || "")
        setDescription(d.definition.description || "")
        const allowed = d.allowedUnitIds && d.allowedUnitIds.length > 0
          ? d.allowedUnitIds
          : d.activeVersion?.defaultUnitId
            ? [d.activeVersion.defaultUnitId]
            : []
        setSelectedUnitIds(allowed)
        setRangeUnitId(allowed[0] || "")
        setPrecision(d.activeVersion?.precision != null ? String(d.activeVersion.precision) : "1")
        setOptions(d.options.map((o) => ({ id: o.id, code: o.code, displayName: o.displayName })))
        setRanges(
          d.referenceRanges.map((r) => ({
            id: r.id,
            unitId: r.unitId || allowed[0] || null,
            sexContext: r.sexContext,
            ageMinDays: r.ageMinDays,
            ageMaxDays: r.ageMaxDays,
            pregnancyContext: r.pregnancyContext,
            gestationalMinWeeks: r.gestationalMinWeeks,
            gestationalMaxWeeks: r.gestationalMaxWeeks,
            fastingContext: r.fastingContext,
            lowerLimit: r.lowerLimit,
            upperLimit: r.upperLimit,
            interpretationText: r.interpretationText,
          })),
        )
        setCriticals(
          (d.criticalThresholds || []).map((ct) => ({
            id: ct.id,
            unitId: ct.unitId || allowed[0] || null,
            sexContext: ct.sexContext || "ANY",
            criticalLow: ct.criticalLow,
            criticalHigh: ct.criticalHigh,
            requireAckBeforeRelease: ct.requireAckBeforeRelease,
          })),
        )
        setUsedInExams(d.usedInExaminations || [])
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load component"))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, componentId])

  const filteredUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase()
    if (!q) return units
    return units.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.ucumCode.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q),
    )
  }, [units, unitSearch])

  const duplicateCodeMsg = useMemo(() => {
    if (isEdit) return null
    const c = code.trim().toLowerCase()
    if (!c) return null
    const hit = allComponents.find((comp) => comp.code.trim().toLowerCase() === c)
    return hit ? `Component code "${hit.code}" (${hit.name}) already exists.` : null
  }, [isEdit, code, allComponents])

  const isNumeric = archetype === "NUMERIC"
  const isCoded = archetype === "QUALITATIVE" || archetype === "ENUM"
  const step1Valid = Boolean(code.trim() && name.trim() && !duplicateCodeMsg)

  const handleSelectLoincComponent = (item: LoincSuggestion) => {
    setLoincCode(item.code)
    if (!isEdit || !name.trim()) {
      setName(item.component || item.displayName || item.longCommonName)
    }
    if (!isEdit && !code.trim()) {
      const derived = (item.shortName || item.component || item.code)
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 24)
      if (derived) setCode(derived)
    }
    // Auto-select Result Type from LOINC archetype/scale
    if (item.archetype === "NUMERIC" || item.scale === "Qn") {
      setArchetype("NUMERIC")
    } else if (item.archetype === "QUALITATIVE" || item.scale === "Ord" || item.scale === "OrdQn") {
      setArchetype("QUALITATIVE")
    } else if (item.archetype === "ENUM" || item.scale === "Nom") {
      setArchetype("ENUM")
    } else if (item.archetype === "TEXT") {
      setArchetype("TEXT")
    }
    // Auto-match UCUM unit from pre-shipped units
    if (item.exampleUcumUnits) {
      const target = item.exampleUcumUnits.trim().toLowerCase()
      const matched = units.find(
        (u) => u.ucumCode.trim().toLowerCase() === target || u.displayName.trim().toLowerCase() === target,
      )
      if (matched) {
        setSelectedUnitIds((prev) => (prev.includes(matched.id) ? prev : [matched.id, ...prev]))
        setRangeUnitId(matched.id)
      }
    }
    // Auto-populate answer options from LOINC AnswerList if present
    if (item.answerOptions && item.answerOptions.length > 0 && !isEdit) {
      setOptions(
        item.answerOptions.map((label) => ({
          code: label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || label.toUpperCase(),
          displayName: label,
        })),
      )
    }
  }

  const toDays = (val: string, u: "YEARS" | "MONTHS" | "DAYS"): number | null => {
    if (!val.trim()) return null
    const n = Number(val)
    if (!Number.isFinite(n) || n < 0) return null
    if (u === "YEARS") return Math.round(n * 365)
    if (u === "MONTHS") return Math.round(n * 30)
    return Math.round(n)
  }

  const formatAgeRange = (minDays?: number | null, maxDays?: number | null): string | null => {
    if (minDays == null && maxDays == null) return null
    const fmt = (d: number) => {
      if (d >= 365 && d % 365 === 0) return `${d / 365}y`
      if (d >= 30 && d % 30 === 0 && d < 730) return `${d / 30}m`
      return `${d}d`
    }
    if (minDays != null && maxDays != null) return `Age ${fmt(minDays)}–${fmt(maxDays)}`
    if (minDays != null) return `Age ≥ ${fmt(minDays)}`
    return `Age ≤ ${fmt(maxDays!)}`
  }

  const primaryUnitId = selectedUnitIds[0] || ""

  const toggleUnit = (id: string) => {
    setSelectedUnitIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      if (!next.includes(rangeUnitId)) {
        setRangeUnitId(next[0] || "")
      }
      return next
    })
  }

  const makeDefaultUnit = (id: string) => {
    setSelectedUnitIds((prev) => [id, ...prev.filter((x) => x !== id)])
    setRangeUnitId(id)
  }

  const handleAddDraftRange = () => {
    if (!rangeLow && !rangeHigh) {
      toast.error("Enter at least a lower or upper normal limit.")
      return
    }
    const lowNum = rangeLow ? Number(rangeLow) : null
    const highNum = rangeHigh ? Number(rangeHigh) : null
    if (lowNum != null && highNum != null && lowNum > highNum) {
      toast.error("Lower normal limit cannot be greater than upper normal limit.")
      return
    }
    const nextRange: DraftRange = {
      unitId: rangeUnitId || primaryUnitId || null,
      sexContext: useSex ? rangeSex : "ANY",
      ageMinDays: useAge ? toDays(ageMin, ageUnit) : null,
      ageMaxDays: useAge ? toDays(ageMax, ageUnit) : null,
      pregnancyContext: usePregnancy ? rangePregnancy : "ANY",
      gestationalMinWeeks: usePregnancy && rangePregnancy === "PREGNANT" && gestMinWeeks ? Number(gestMinWeeks) : null,
      gestationalMaxWeeks: usePregnancy && rangePregnancy === "PREGNANT" && gestMaxWeeks ? Number(gestMaxWeeks) : null,
      fastingContext: useFasting ? rangeFasting : "ANY",
      lowerLimit: lowNum,
      upperLimit: highNum,
      interpretationText: rangeNote.trim() || null,
    }
    const isDuplicateRange = ranges.some(
      (r) =>
        (r.unitId || null) === (nextRange.unitId || null) &&
        r.sexContext === nextRange.sexContext &&
        (r.ageMinDays ?? null) === (nextRange.ageMinDays ?? null) &&
        (r.ageMaxDays ?? null) === (nextRange.ageMaxDays ?? null) &&
        r.pregnancyContext === nextRange.pregnancyContext &&
        (r.gestationalMinWeeks ?? null) === (nextRange.gestationalMinWeeks ?? null) &&
        (r.gestationalMaxWeeks ?? null) === (nextRange.gestationalMaxWeeks ?? null) &&
        r.fastingContext === nextRange.fastingContext,
    )
    if (isDuplicateRange) {
      toast.error("A reference range with these exact criteria (unit, sex, age, pregnancy, fasting) is already added.")
      return
    }
    setRanges((prev) => [...prev, nextRange])
    setRangeLow("")
    setRangeHigh("")
    setRangeNote("")
    setAgeMin("")
    setAgeMax("")
    setGestMinWeeks("")
    setGestMaxWeeks("")
  }

  const handleAddDraftCritical = () => {
    if (!critLow && !critHigh) {
      toast.error("Enter at least a critical low or critical high limit.")
      return
    }
    setCriticals((prev) => [
      ...prev,
      {
        unitId: rangeUnitId || primaryUnitId || null,
        sexContext: critSex,
        criticalLow: critLow ? Number(critLow) : null,
        criticalHigh: critHigh ? Number(critHigh) : null,
        requireAckBeforeRelease: critRequireAck,
      },
    ])
    setCritLow("")
    setCritHigh("")
  }

  const handleAddDraftOption = () => {
    const label = newOptLabel.trim()
    if (!label) return
    const optCode = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || label.toUpperCase()
    if (options.some((o) => o.code === optCode)) {
      toast.info("Option already added")
      return
    }
    setOptions((prev) => [...prev, { code: optCode, displayName: label }])
    setNewOptLabel("")
  }

  const handleFinish = async () => {
    if (!step1Valid) {
      setStep(1)
      return
    }
    setSaving(true)
    try {
      let activeVersionId: string | null = null

      if (!componentId) {
        const created = await createComponent({
          componentKey: code.trim().toUpperCase(),
          code: code.trim().toUpperCase(),
          name: name.trim(),
          defaultArchetype: archetype,
        })
        if (!created.data?.id) throw new Error("Failed to create component")
        const ver = await createComponentVersion(created.data.id, {
          archetype,
          dataType: isNumeric ? "DECIMAL" : "STRING",
          defaultUnitId: isNumeric ? (primaryUnitId || null) : null,
          precision: isNumeric ? (Number.isFinite(Number(precision)) ? Number(precision) : 1) : null,
          validationConfiguration: isNumeric && selectedUnitIds.length > 0 ? { allowedUnitIds: selectedUnitIds } : {},
        })
        if (!ver.data?.id) throw new Error("Failed to create component version")
        activeVersionId = ver.data.id

        if (isNumeric) {
          for (const r of ranges) {
            await addReferenceRange(activeVersionId, {
              sexContext: r.sexContext,
              ageMinDays: r.ageMinDays ?? null,
              ageMaxDays: r.ageMaxDays ?? null,
              pregnancyContext: r.pregnancyContext,
              gestationalMinWeeks: r.gestationalMinWeeks ?? null,
              gestationalMaxWeeks: r.gestationalMaxWeeks ?? null,
              fastingContext: r.fastingContext,
              lowerLimit: r.lowerLimit ?? null,
              upperLimit: r.upperLimit ?? null,
              unitId: r.unitId || primaryUnitId || null,
              interpretationText: r.interpretationText ?? null,
            })
          }
          for (const ct of criticals) {
            await addCriticalThreshold(activeVersionId, {
              sexContext: ct.sexContext,
              criticalLow: ct.criticalLow ?? null,
              criticalHigh: ct.criticalHigh ?? null,
              unitId: ct.unitId || primaryUnitId || null,
              requireAckBeforeRelease: ct.requireAckBeforeRelease,
            })
          }
        }
        if (isCoded) {
          for (let i = 0; i < options.length; i++) {
            await addComponentOption(activeVersionId, {
              code: options[i].code,
              displayName: options[i].displayName,
              displayOrder: i + 1,
            })
          }
        }
        await activateComponentVersion(activeVersionId)
        if (description.trim() || loincCode.trim()) {
          await updateComponent(created.data.id, {
            description: description.trim(),
            loincCode: loincCode.trim(),
            defaultUnitId: isNumeric ? (primaryUnitId || null) : null,
            allowedUnitIds: isNumeric ? selectedUnitIds : [],
            precision: isNumeric ? (Number.isFinite(Number(precision)) ? Number(precision) : 1) : null,
          })
        }
      } else {
        const updated = await updateComponent(componentId, {
          name: name.trim(),
          description: description.trim(),
          loincCode: loincCode.trim(),
          defaultArchetype: archetype,
          defaultUnitId: isNumeric ? (primaryUnitId || null) : null,
          allowedUnitIds: isNumeric ? selectedUnitIds : [],
          precision: isNumeric ? (Number.isFinite(Number(precision)) ? Number(precision) : 1) : null,
        })
        activeVersionId = updated.data?.activeVersion?.id || null

        for (const rid of removedRangeIds) {
          await deleteReferenceRange(rid).catch(() => {})
        }
        for (const cid of removedCriticalIds) {
          await deleteCriticalThreshold(cid).catch(() => {})
        }
        for (const oid of removedOptionIds) {
          await deleteComponentOption(oid).catch(() => {})
        }

        if (activeVersionId) {
          if (isNumeric) {
            for (const r of ranges) {
              if (!r.id) {
                await addReferenceRange(activeVersionId, {
                  sexContext: r.sexContext,
                  ageMinDays: r.ageMinDays ?? null,
                  ageMaxDays: r.ageMaxDays ?? null,
                  pregnancyContext: r.pregnancyContext,
                  gestationalMinWeeks: r.gestationalMinWeeks ?? null,
                  gestationalMaxWeeks: r.gestationalMaxWeeks ?? null,
                  fastingContext: r.fastingContext,
                  lowerLimit: r.lowerLimit ?? null,
                  upperLimit: r.upperLimit ?? null,
                  unitId: r.unitId || primaryUnitId || null,
                  interpretationText: r.interpretationText ?? null,
                })
              }
            }
            for (const ct of criticals) {
              if (!ct.id) {
                await addCriticalThreshold(activeVersionId, {
                  sexContext: ct.sexContext,
                  criticalLow: ct.criticalLow ?? null,
                  criticalHigh: ct.criticalHigh ?? null,
                  unitId: ct.unitId || primaryUnitId || null,
                  requireAckBeforeRelease: ct.requireAckBeforeRelease,
                })
              }
            }
          }
          if (isCoded) {
            for (let i = 0; i < options.length; i++) {
              if (!options[i].id) {
                await addComponentOption(activeVersionId, {
                  code: options[i].code,
                  displayName: options[i].displayName,
                  displayOrder: i + 1,
                })
              }
            }
          }
        }
      }

      await onSaved()
      toast.success(isEdit ? "Component updated" : "Component created")
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save component")
    } finally {
      setSaving(false)
    }
  }

  const stepItems = [
    { num: 1 as const, label: "Identity & Type", icon: SlidersHorizontal },
    {
      num: 2 as const,
      label: isNumeric ? `Units (${selectedUnitIds.length})` : isCoded ? `Options (${options.length})` : "Format",
      icon: isNumeric ? Ruler : Tag,
    },
    { num: 3 as const, label: isNumeric ? `Ranges (${ranges.length})` : "Review", icon: Check },
  ]

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-3xl lg:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-3xl">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/60 space-y-3">
          <DialogTitle className="text-base font-bold">
            {isEdit ? `Edit Component — ${code || name}` : "New Laboratory Component"}
          </DialogTitle>

          <div className="flex items-center gap-1.5">
            {stepItems.map((s, idx) => {
              const Icon = s.icon
              const active = step === s.num
              const completed = step > s.num
              const canJump = isEdit || s.num === 1 || (s.num > 1 && step1Valid)
              return (
                <div key={s.num} className="flex items-center flex-1 min-w-0">
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => canJump && setStep(s.num)}
                    className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium w-full transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : completed
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-muted/40 text-muted-foreground hover:bg-muted/70"
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-white/20 text-white"
                          : completed
                            ? "bg-emerald-500 text-white"
                            : "bg-background text-muted-foreground"
                      }`}
                    >
                      {completed ? <Check className="h-3 w-3" /> : s.num}
                    </span>
                    <Icon className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                    <span className="truncate">{s.label}</span>
                  </button>
                  {idx < stepItems.length - 1 && (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 mx-0.5 shrink-0" />
                  )}
                </div>
              )
            })}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading component…</div>
          ) : step === 1 ? (
            <div className="space-y-3">
              <LoincAutocomplete
                kind="component"
                selectedCode={loincCode}
                onSelect={handleSelectLoincComponent}
                onClear={() => setLoincCode("")}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate">
                    Code <span className="text-destructive">*</span>
                  </span>
                  <input
                    value={code}
                    disabled={isEdit}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. HGB"
                    className={`h-9 w-full rounded-xl border bg-background px-3 text-xs font-mono disabled:opacity-60 ${
                      duplicateCodeMsg ? "border-destructive" : "border-border/70"
                    }`}
                  />
                  {duplicateCodeMsg && (
                    <span className="block text-[11px] text-destructive font-medium">{duplicateCodeMsg}</span>
                  )}
                </label>
                <label className="sm:col-span-2 block space-y-1 min-w-0">
                  <span className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate">
                    Component Name <span className="text-destructive">*</span>
                  </span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Hemoglobin"
                    className="h-9 w-full rounded-xl border border-border/70 bg-background px-3 text-xs"
                  />
                </label>
              </div>

              <div className="space-y-1 min-w-0">
                <span className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate">
                  Result Type
                </span>
                <Select value={archetype} onValueChange={(v) => setArchetype(v as ResultArchetype)}>
                  <SelectTrigger
                    size="sm"
                    title={
                      archetype === "NUMERIC"
                        ? "Numeric (Number + Unit)"
                        : archetype === "QUALITATIVE"
                          ? "Qualitative (Pos / Neg)"
                          : archetype === "ENUM"
                            ? "Coded Options (Dropdown)"
                            : archetype === "BOOLEAN"
                              ? "Yes / No (Boolean)"
                              : "Free Text / Narrative"
                    }
                    className="h-9 w-full min-w-0 rounded-xl text-xs [&>span]:truncate"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NUMERIC" title="Numeric (Number + Unit)" className="text-xs">Numeric (Number + Unit)</SelectItem>
                    <SelectItem value="QUALITATIVE" title="Qualitative (Pos / Neg)" className="text-xs">Qualitative (Pos / Neg)</SelectItem>
                    <SelectItem value="ENUM" title="Coded Options (Dropdown)" className="text-xs">Coded Options (Dropdown)</SelectItem>
                    <SelectItem value="TEXT" title="Free Text / Narrative" className="text-xs">Free Text / Narrative</SelectItem>
                    <SelectItem value="BOOLEAN" title="Yes / No (Boolean)" className="text-xs">Yes / No (Boolean)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Clinical Notes / Description</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional guidance for lab technicians…"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs resize-none"
                />
              </label>

              {usedInExams.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
                  <span>Used in examinations:</span>
                  {usedInExams.map((ex) => (
                    <Badge key={ex.id} variant="secondary" className="text-[10px]">
                      {ex.code} — {ex.name}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ) : step === 2 ? (
            isNumeric ? (
              <div className="space-y-3">
                {/* Selected Units Bar (supports 1 or multiple units; first = Default) */}
                <div className="rounded-2xl border border-border bg-muted/20 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold">
                      Allowed Units ({selectedUnitIds.length})
                      {selectedUnitIds.length > 1 && (
                        <span className="font-normal text-muted-foreground ml-1.5">
                          — Technicians get a unit dropdown when answering
                        </span>
                      )}
                    </span>
                    {selectedUnitIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUnitIds([])
                          setRangeUnitId("")
                        }}
                        className="text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        Clear (unitless)
                      </button>
                    )}
                  </div>
                  {selectedUnitIds.length === 0 ? (
                    <div className="text-xs text-muted-foreground italic">
                      None (unitless — e.g. pH, INR, ratio). Click any units below to allow them.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedUnitIds.map((id, idx) => {
                        const u = unitById.get(id)
                        const isPrimary = idx === 0
                        return (
                          <span
                            key={id}
                            className={`inline-flex items-center gap-1.5 rounded-full border pl-2.5 pr-1.5 py-1 text-xs ${
                              isPrimary
                                ? "bg-primary/15 border-primary/40 text-primary font-semibold"
                                : "bg-background border-border text-foreground"
                            }`}
                          >
                            {!isPrimary && (
                              <button
                                type="button"
                                onClick={() => makeDefaultUnit(id)}
                                title="Set as default unit"
                                className="text-muted-foreground hover:text-primary cursor-pointer"
                              >
                                <Star className="h-3 w-3" />
                              </button>
                            )}
                            {isPrimary && <Star className="h-3 w-3 fill-primary text-primary" />}
                            <span>{u ? u.displayName : id}</span>
                            {isPrimary && <span className="text-[10px] opacity-75">(default)</span>}
                            <button
                              type="button"
                              onClick={() => toggleUnit(id)}
                              title="Remove unit"
                              className="h-4 w-4 rounded-full flex items-center justify-center hover:bg-muted cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3 relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      value={unitSearch}
                      onChange={(e) => setUnitSearch(e.target.value)}
                      placeholder="Filter UCUM units (e.g. g/dL, mmol/L, mg/dL, U/L) — click to toggle…"
                      className="h-9 w-full rounded-xl border border-border/70 bg-background pl-8 pr-3 text-xs"
                    />
                  </div>
                  <label className="h-9 flex items-center gap-2 rounded-xl border border-border/70 bg-background px-3 text-xs">
                    <span className="text-muted-foreground shrink-0">Decimals:</span>
                    <input
                      type="number"
                      min={0}
                      max={4}
                      value={precision}
                      onChange={(e) => setPrecision(e.target.value)}
                      className="w-full bg-transparent outline-none text-right font-mono"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5 max-h-64 overflow-y-auto pr-1">
                  {filteredUnits.map((u) => {
                    const selected = selectedUnitIds.includes(u.id)
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleUnit(u.id)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition flex items-center justify-between gap-1.5 cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/10 text-primary font-semibold"
                            : "border-border/70 bg-background hover:border-primary/40"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{u.displayName}</div>
                          <div className="text-[10px] font-mono text-muted-foreground truncate">{u.ucumCode}</div>
                        </div>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : isCoded ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    Define the exact choices technicians can pick when entering this result.
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: "Pos / Neg", vals: ["Positive", "Negative"] },
                      { label: "Reactive", vals: ["Reactive", "Non-Reactive"] },
                      { label: "Dipstick", vals: ["Negative", "Trace", "1+", "2+", "3+"] },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setRemovedOptionIds((prev) => [...prev, ...options.filter((o) => o.id).map((o) => o.id!)])
                          setOptions(
                            preset.vals.map((v) => ({
                              code: v.toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
                              displayName: v,
                            })),
                          )
                        }}
                        className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] hover:border-primary/50 hover:text-primary transition cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {options.map((opt) => (
                    <span
                      key={opt.code}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background pl-3 pr-1.5 py-1 text-xs"
                    >
                      <span className="font-medium">{opt.displayName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (opt.id) setRemovedOptionIds((prev) => [...prev, opt.id!])
                          setOptions((prev) => prev.filter((o) => o.code !== opt.code))
                        }}
                        className="h-4 w-4 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={newOptLabel}
                    onChange={(e) => setNewOptLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleAddDraftOption()
                      }
                    }}
                    placeholder="Add custom option (e.g. Indeterminate, Trace, 4+)"
                    className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={handleAddDraftOption} disabled={!newOptLabel.trim()}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                <strong>{archetype}</strong> fields do not require measurement units or predefined options. Click <strong>Next</strong> to review and save.
              </div>
            )
          ) : isNumeric ? (
            <div className="space-y-3">
              {/* Configured ranges */}
              {ranges.length > 0 && (
                <div className="space-y-1.5">
                  {ranges.map((r, i) => {
                    const u = (r.unitId && unitById.get(r.unitId)) || (primaryUnitId && unitById.get(primaryUnitId)) || null
                    const ageLabel = formatAgeRange(r.ageMinDays, r.ageMaxDays)
                    const hasCriteria = r.sexContext !== "ANY" || Boolean(ageLabel) || r.pregnancyContext !== "ANY" || r.fastingContext !== "ANY"
                    return (
                      <div
                        key={r.id || i}
                        className="rounded-xl border border-border/70 bg-background px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold mr-1">
                            {r.lowerLimit ?? "—"} – {r.upperLimit ?? "—"} {u ? u.displayName : ""}
                          </span>
                          {!hasCriteria && <Badge variant="secondary" className="text-[10px]">All patients</Badge>}
                          {r.sexContext !== "ANY" && <Badge variant="outline" className="text-[10px]">{r.sexContext === "FEMALE" ? "Female" : "Male"}</Badge>}
                          {ageLabel && <Badge variant="outline" className="text-[10px]">{ageLabel}</Badge>}
                          {r.pregnancyContext !== "ANY" && (
                            <Badge variant="outline" className="text-[10px]">
                              {r.pregnancyContext === "PREGNANT" ? "Pregnant" : "Not Pregnant"}
                              {(r.gestationalMinWeeks != null || r.gestationalMaxWeeks != null) ? ` (${r.gestationalMinWeeks ?? 0}–${r.gestationalMaxWeeks ?? 42}w)` : ""}
                            </Badge>
                          )}
                          {r.fastingContext !== "ANY" && <Badge variant="outline" className="text-[10px]">{r.fastingContext === "FASTING" ? "Fasting" : "Random"}</Badge>}
                          {r.interpretationText && <span className="text-[11px] text-muted-foreground italic">· {r.interpretationText}</span>}
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0"
                          onClick={() => {
                            if (r.id) setRemovedRangeIds((prev) => [...prev, r.id!])
                            setRanges((prev) => prev.filter((_, idx) => idx !== i))
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* 2-Step Multi-Identifier Range Builder */}
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-4 w-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">1</span>
                    <span className="text-xs font-semibold">Who does this range apply to?</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setUseSex(false); setUseAge(false); setUsePregnancy(false); setUseFasting(false) }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                        !useSex && !useAge && !usePregnancy && !useFasting
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground border-border"
                      }`}
                    >
                      All Patients
                    </button>
                    {[
                      {
                        label: "Sex",
                        active: useSex,
                        toggle: () =>
                          setUseSex((v) => {
                            const next = !v
                            if (next && rangeSex === "MALE") {
                              setUsePregnancy(false)
                              setGestMinWeeks("")
                              setGestMaxWeeks("")
                            }
                            return next
                          }),
                        hidden: false,
                      },
                      { label: "Age", active: useAge, toggle: () => setUseAge((v) => !v), hidden: false },
                      { label: "Pregnancy", active: usePregnancy, toggle: () => setUsePregnancy((v) => !v), hidden: useSex && rangeSex === "MALE" },
                      { label: "Fasting", active: useFasting, toggle: () => setUseFasting((v) => !v), hidden: false },
                    ]
                      .filter((chip) => !chip.hidden)
                      .map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={chip.toggle}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                          chip.active
                            ? "bg-primary/15 text-primary border-primary/50"
                            : "bg-background text-muted-foreground border-border"
                        }`}
                      >
                        {chip.active ? `✓ ${chip.label}` : `+ ${chip.label}`}
                      </button>
                    ))}
                  </div>

                  {(useSex || useAge || usePregnancy || useFasting) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {useSex && (
                        <div className="rounded-lg border border-border bg-background p-2 space-y-1">
                          <span className="text-[10px] text-muted-foreground">Sex</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(["FEMALE", "MALE"] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => {
                                  setRangeSex(s)
                                  if (s === "MALE") {
                                    setUsePregnancy(false)
                                    setGestMinWeeks("")
                                    setGestMaxWeeks("")
                                  }
                                }}
                                className={`rounded-md py-1 text-xs font-medium cursor-pointer ${rangeSex === s ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground"}`}
                              >
                                {s === "FEMALE" ? "Female" : "Male"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {useAge && (
                        <div className="rounded-lg border border-border bg-background p-2 space-y-1">
                          <span className="text-[10px] text-muted-foreground">Age</span>
                          <div className="grid grid-cols-3 gap-1">
                            <input type="number" min={0} value={ageMin} onChange={(e) => setAgeMin(e.target.value)} placeholder="Min" className="h-8 w-full min-w-0 rounded-md border border-border/70 bg-background px-2 text-xs" />
                            <input type="number" min={0} value={ageMax} onChange={(e) => setAgeMax(e.target.value)} placeholder="Max" className="h-8 w-full min-w-0 rounded-md border border-border/70 bg-background px-2 text-xs" />
                            <Select value={ageUnit} onValueChange={(v) => setAgeUnit(v as "YEARS" | "MONTHS" | "DAYS")}>
                              <SelectTrigger size="sm" title={ageUnit} className="h-8 w-full min-w-0 rounded-md px-2 text-xs [&>span]:truncate">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="YEARS" title="Years" className="text-xs">Years</SelectItem>
                                <SelectItem value="MONTHS" title="Months" className="text-xs">Months</SelectItem>
                                <SelectItem value="DAYS" title="Days" className="text-xs">Days</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      )}
                      {usePregnancy && (
                        <div className="rounded-lg border border-border bg-background p-2 space-y-1">
                          <span className="text-[10px] text-muted-foreground">Pregnancy</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(["PREGNANT", "NOT_PREGNANT"] as const).map((p) => (
                              <button key={p} type="button" onClick={() => setRangePregnancy(p)} className={`rounded-md py-1 text-xs font-medium cursor-pointer ${rangePregnancy === p ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground"}`}>
                                {p === "PREGNANT" ? "Pregnant" : "Not Preg"}
                              </button>
                            ))}
                          </div>
                          {rangePregnancy === "PREGNANT" && (
                            <div className="grid grid-cols-2 gap-1">
                              <input type="number" min={0} max={44} value={gestMinWeeks} onChange={(e) => setGestMinWeeks(e.target.value)} placeholder="Min wks" className="rounded-md border border-border px-2 py-1 text-[11px]" />
                              <input type="number" min={0} max={44} value={gestMaxWeeks} onChange={(e) => setGestMaxWeeks(e.target.value)} placeholder="Max wks" className="rounded-md border border-border px-2 py-1 text-[11px]" />
                            </div>
                          )}
                        </div>
                      )}
                      {useFasting && (
                        <div className="rounded-lg border border-border bg-background p-2 space-y-1">
                          <span className="text-[10px] text-muted-foreground">Fasting</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(["FASTING", "RANDOM"] as const).map((f) => (
                              <button key={f} type="button" onClick={() => setRangeFasting(f)} className={`rounded-md py-1 text-xs font-medium cursor-pointer ${rangeFasting === f ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground"}`}>
                                {f === "FASTING" ? "Fasting" : "Random"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-border/50 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-4 w-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">2</span>
                      <span className="text-xs font-semibold">
                        Set Normal Range{" "}
                        {selectedUnitIds.length === 1
                          ? `(${unitById.get(primaryUnitId)?.displayName || ""})`
                          : selectedUnitIds.length === 0
                            ? "(unitless)"
                            : ""}
                      </span>
                    </div>
                    {selectedUnitIds.length > 1 && (
                      <div className="w-40">
                        <Select value={rangeUnitId || primaryUnitId} onValueChange={setRangeUnitId}>
                          <SelectTrigger size="sm" className="h-7 w-full rounded-lg text-xs">
                            <SelectValue placeholder="Unit" />
                          </SelectTrigger>
                          <SelectContent>
                            {selectedUnitIds.map((uid) => {
                              const u = unitById.get(uid)
                              return (
                                <SelectItem key={uid} value={uid} className="text-xs">
                                  {u ? u.displayName : uid}
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input type="number" step="any" value={rangeLow} onChange={(e) => setRangeLow(e.target.value)} placeholder="Normal Low" className="h-8 rounded-lg border border-border/70 bg-background px-2.5 text-xs" />
                    <input type="number" step="any" value={rangeHigh} onChange={(e) => setRangeHigh(e.target.value)} placeholder="Normal High" className="h-8 rounded-lg border border-border/70 bg-background px-2.5 text-xs" />
                    <input value={rangeNote} onChange={(e) => setRangeNote(e.target.value)} placeholder="Label (optional)" className="h-8 col-span-2 rounded-lg border border-border/70 bg-background px-2.5 text-xs" />
                  </div>
                  <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={!rangeLow && !rangeHigh} onClick={handleAddDraftRange}>
                    <Plus className="h-3 w-3 mr-1" /> Add Range
                  </Button>
                </div>
              </div>

              {/* Critical / Panic Value Thresholds */}
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Critical / Panic Thresholds ({criticals.length})</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">Triggers mandatory clinician read-back alert before release</span>
                </div>

                {criticals.length > 0 && (
                  <div className="space-y-1.5">
                    {criticals.map((ct, idx) => {
                      const u = (ct.unitId && unitById.get(ct.unitId)) || (primaryUnitId && unitById.get(primaryUnitId)) || null
                      return (
                        <div
                          key={ct.id || idx}
                          className="rounded-lg border border-destructive/25 bg-background px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-destructive">
                              {ct.criticalLow != null ? `< ${ct.criticalLow}` : ""}
                              {ct.criticalLow != null && ct.criticalHigh != null ? " or " : ""}
                              {ct.criticalHigh != null ? `> ${ct.criticalHigh}` : ""}
                              {u ? ` ${u.displayName}` : ""}
                            </span>
                            {ct.sexContext !== "ANY" && <Badge variant="outline" className="text-[10px]">{ct.sexContext}</Badge>}
                            {ct.requireAckBeforeRelease && (
                              <Badge variant="outline" className="text-[10px] border-destructive/30 text-destructive">
                                Requires Ack
                              </Badge>
                            )}
                          </div>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0"
                            onClick={() => {
                              if (ct.id) setRemovedCriticalIds((prev) => [...prev, ct.id!])
                              setCriticals((prev) => prev.filter((_, i) => i !== idx))
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
                  <input
                    type="number"
                    step="any"
                    value={critLow}
                    onChange={(e) => setCritLow(e.target.value)}
                    placeholder="Critical Low (<)"
                    className="h-8 rounded-lg border border-border/70 bg-background px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    value={critHigh}
                    onChange={(e) => setCritHigh(e.target.value)}
                    placeholder="Critical High (>)"
                    className="h-8 rounded-lg border border-border/70 bg-background px-2.5 text-xs"
                  />
                  <Select value={critSex} onValueChange={(v) => setCritSex(v as "ANY" | "FEMALE" | "MALE")}>
                    <SelectTrigger size="sm" className="h-8 w-full rounded-lg text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ANY" className="text-xs">All Sexes</SelectItem>
                      <SelectItem value="FEMALE" className="text-xs">Female</SelectItem>
                      <SelectItem value="MALE" className="text-xs">Male</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs border-destructive/40 text-destructive hover:bg-destructive/10"
                    disabled={!critLow && !critHigh}
                    onClick={handleAddDraftCritical}
                  >
                    <Plus className="h-3 w-3 mr-1" /> Add Panic Limit
                  </Button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={critRequireAck}
                    onChange={(e) => setCritRequireAck(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-destructive"
                  />
                  Require clinician read-back acknowledgment before releasing critical result
                </label>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-muted/20 p-4 space-y-2 text-xs">
              <div className="font-semibold text-sm">{name} <span className="font-mono text-muted-foreground">({code.toUpperCase()})</span></div>
              <div>Type: <Badge variant="secondary" className="text-[10px] ml-1">{archetype}</Badge></div>
              {isCoded && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {options.map((o) => <Badge key={o.code} variant="outline" className="text-[10px]">{o.displayName}</Badge>)}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-border/60 flex items-center justify-between gap-2 bg-muted/20">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => (step === 1 ? onClose() : setStep((s) => (s - 1) as 1 | 2 | 3))}
          >
            {step === 1 ? "Cancel" : (<><ChevronLeft className="h-3.5 w-3.5 mr-1" /> Back</>)}
          </Button>
          {step < 3 ? (
            <Button type="button" size="sm" disabled={step === 1 && !step1Valid} onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}>
              Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          ) : (
            <Button type="button" size="sm" disabled={saving || !step1Valid} onClick={handleFinish}>
              <Check className="h-3.5 w-3.5 mr-1" />
              {saving ? "Saving…" : isEdit ? "Save Component" : "Create Component"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
