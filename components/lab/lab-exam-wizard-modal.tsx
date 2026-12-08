"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "react-toastify"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { LoincAutocomplete } from "./loinc-autocomplete"
import {
  type LabDepartment,
  type LabSpecimenType,
  type LabUnit,
  type LabComponentDefinition,
  type ResultArchetype,
  type LoincSuggestion,
  type LoincPanelMember,
  getExaminationDetail,
  getLoincPanel,
  createExamination,
  createExamDraftVersion,
  activateExamVersion,
  updateExamination,
  setExaminationProducts,
  addExamField,
  updateExamField,
  removeExamField,
  createComponent,
  createComponentVersion,
  activateComponentVersion,
  addReferenceRange,
  addComponentOption,
} from "@/lib/medlab-client"

export interface ProductOption {
  id: string
  name: string
  code?: string | null
  type?: string | null
  clinicPrice?: number | null
}

interface PendingField {
  examComponentId?: string
  componentDefinitionId: string
  code: string
  name: string
  archetype: ResultArchetype
  unitLabel?: string | null
  required: boolean
  rangesSummary?: string[]
  optionsSummary?: string[]
}

interface LabExamWizardModalProps {
  open: boolean
  examinationId: string | null // null = Create, string = Edit
  departments: LabDepartment[]
  specimenTypes: LabSpecimenType[]
  units: LabUnit[]
  allExaminations?: Array<{ id: string; code: string; name: string }>
  allComponents: LabComponentDefinition[]
  allProducts: ProductOption[]
  productById: Map<string, ProductOption>
  onClose: () => void
  onSaved: () => Promise<void>
}

export function LabExamWizardModal({
  open,
  examinationId,
  departments,
  specimenTypes,
  units,
  allExaminations = [],
  allComponents,
  allProducts,
  productById,
  onClose,
  onSaved,
}: LabExamWizardModalProps) {
  const isEdit = Boolean(examinationId)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Step 1: Basic Info
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [departmentId, setDepartmentId] = useState("")
  const [specimenTypeId, setSpecimenTypeId] = useState("")
  const [loincCode, setLoincCode] = useState("")
  const [description, setDescription] = useState("")

  // Step 2: Multiple Billing Products
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [productSearch, setProductSearch] = useState("")
  const [showAllProductTypes, setShowAllProductTypes] = useState(false)

  // Step 3: Result Fields (Components)
  const [fields, setFields] = useState<PendingField[]>([])
  const [panelMembers, setPanelMembers] = useState<LoincPanelMember[]>([])
  const [importingPanel, setImportingPanel] = useState(false)
  const [originalFieldIds, setOriginalFieldIds] = useState<Map<string, { examComponentId: string; required: boolean }>>(new Map())
  const [compSearch, setCompSearch] = useState("")
  const [showInlineCreateComp, setShowInlineCreateComp] = useState(false)
  const [newCompCode, setNewCompCode] = useState("")
  const [newCompName, setNewCompName] = useState("")
  const [newCompType, setNewCompType] = useState<ResultArchetype>("NUMERIC")
  const [newCompUnitId, setNewCompUnitId] = useState("")
  const [newCompLow, setNewCompLow] = useState("")
  const [newCompHigh, setNewCompHigh] = useState("")
  const [newCompOptions, setNewCompOptions] = useState("Positive, Negative")

  const unitById = useMemo(() => {
    const m = new Map<string, LabUnit>()
    for (const u of units) m.set(u.id, u)
    return m
  }, [units])

  useEffect(() => {
    if (!open) return
    setStep(1)
    setProductSearch("")
    setCompSearch("")
    setShowInlineCreateComp(false)
    setPanelMembers([])

    if (!examinationId) {
      setCode("")
      setName("")
      setDepartmentId(departments[0]?.id || "")
      setSpecimenTypeId(specimenTypes[0]?.id || "")
      setLoincCode("")
      setDescription("")
      setSelectedProductIds([])
      setFields([])
      setOriginalFieldIds(new Map())
      return
    }

    let cancelled = false
    setLoading(true)
    getExaminationDetail(examinationId)
      .then((res) => {
        if (cancelled || !res.data) return
        const d = res.data
        setCode(d.examination.code || "")
        setName(d.examination.name || "")
        setDepartmentId(d.examination.departmentId || "")
        setSpecimenTypeId(d.activeVersion?.defaultSpecimenTypeId || "")
        setLoincCode(d.examination.loincCode || "")
        setDescription(d.examination.description || "")
        const linked = d.examination.linkedProductIds?.length
          ? d.examination.linkedProductIds
          : d.examination.externalProductId
            ? [d.examination.externalProductId]
            : []
        setSelectedProductIds(linked)

        const origMap = new Map<string, { examComponentId: string; required: boolean }>()
        const mapped: PendingField[] = d.fields.map((f) => {
          origMap.set(f.componentDefinition.id, { examComponentId: f.examComponentId, required: f.required })
          const unit = f.componentVersion.defaultUnitId ? unitById.get(f.componentVersion.defaultUnitId) : null
          return {
            examComponentId: f.examComponentId,
            componentDefinitionId: f.componentDefinition.id,
            code: f.componentDefinition.code,
            name: f.componentDefinition.name,
            archetype: f.componentVersion.archetype,
            unitLabel: unit?.displayName || null,
            required: f.required,
            rangesSummary: f.referenceRanges.map(
              (r) => `${r.sexContext !== "ANY" ? `${r.sexContext[0]}: ` : ""}${r.lowerLimit ?? "—"}–${r.upperLimit ?? "—"}${unit ? ` ${unit.displayName}` : ""}`,
            ),
            optionsSummary: f.options.map((o) => o.displayName),
          }
        })
        setFields(mapped)
        setOriginalFieldIds(origMap)
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load examination"))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, examinationId, departments, specimenTypes, unitById])

  const filteredProducts = useMemo(() => {
    const base = showAllProductTypes
      ? allProducts
      : allProducts.filter((p) => String(p.type || "").toUpperCase() === "BIOLOGICAL_ACT")
    const list = base.length > 0 ? base : allProducts
    const q = productSearch.trim().toLowerCase()
    const selectedSet = new Set(selectedProductIds.map((id) => id.toLowerCase()))
    return list
      .filter((p) => !selectedSet.has(String(p.id).toLowerCase()))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.code || "").toLowerCase().includes(q))
      .slice(0, 30)
  }, [allProducts, productSearch, showAllProductTypes, selectedProductIds])

  const availableComponents = useMemo(() => {
    const attached = new Set(fields.map((f) => f.componentDefinitionId))
    const q = compSearch.trim().toLowerCase()
    return allComponents
      .filter((c) => !attached.has(c.id))
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      .slice(0, 24)
  }, [allComponents, fields, compSearch])

  const duplicateCodeMsg = useMemo(() => {
    if (isEdit) return null
    const c = code.trim().toLowerCase()
    if (!c) return null
    const hit = allExaminations.find((e) => e.code.trim().toLowerCase() === c)
    return hit ? `Examination code "${hit.code}" (${hit.name}) already exists.` : null
  }, [isEdit, code, allExaminations])

  const step1Valid = Boolean(code.trim() && name.trim() && departmentId && !duplicateCodeMsg)

  // Automatically fetch LOINC panel child analytes whenever loincCode changes
  useEffect(() => {
    const codeStr = loincCode.trim()
    if (!open || !codeStr) {
      setPanelMembers([])
      return
    }
    let cancelled = false
    getLoincPanel(codeStr)
      .then((res) => {
        if (!cancelled) setPanelMembers(res.data?.members || [])
      })
      .catch(() => {
        if (!cancelled) setPanelMembers([])
      })
    return () => {
      cancelled = true
    }
  }, [open, loincCode])

  const handleImportPanelFields = async () => {
    if (panelMembers.length === 0) return
    setImportingPanel(true)
    try {
      const existingByLoinc = new Map<string, LabComponentDefinition>()
      const existingByCode = new Map<string, LabComponentDefinition>()
      for (const c of allComponents) {
        if (c.loincCode) existingByLoinc.set(c.loincCode.trim().toLowerCase(), c)
        existingByCode.set(c.code.trim().toUpperCase(), c)
      }
      const alreadyAttached = new Set(fields.map((f) => f.componentDefinitionId))
      const added: PendingField[] = []

      for (const m of panelMembers) {
        const safeCode = (m.shortName || m.component || m.code)
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 32) || `LOINC_${m.code.replace(/[^A-Z0-9]+/gi, "_")}`

        let comp =
          existingByLoinc.get(m.code.trim().toLowerCase()) ||
          existingByCode.get(safeCode)

        const archetype: ResultArchetype =
          m.archetype === "NUMERIC" || m.scale === "Qn"
            ? "NUMERIC"
            : m.archetype === "QUALITATIVE" || m.scale === "Ord"
              ? "QUALITATIVE"
              : m.archetype === "ENUM" || m.scale === "Nom"
                ? "ENUM"
                : "TEXT"

        const matchedUnit = m.exampleUcumUnits
          ? units.find(
              (u) =>
                u.ucumCode.trim().toLowerCase() === m.exampleUcumUnits!.trim().toLowerCase() ||
                u.displayName.trim().toLowerCase() === m.exampleUcumUnits!.trim().toLowerCase(),
            )
          : undefined

        if (!comp) {
          const uniqueCode = existingByCode.has(safeCode)
            ? `${safeCode.slice(0, 22)}_${m.code.replace(/[^0-9]/g, "").slice(0, 6)}`
            : safeCode
          const created = await createComponent({
            componentKey: uniqueCode,
            code: uniqueCode,
            name: m.component || m.displayName || m.longCommonName,
            defaultArchetype: archetype,
          })
          if (!created.data?.id) continue
          const ver = await createComponentVersion(created.data.id, {
            archetype,
            dataType: archetype === "NUMERIC" ? "DECIMAL" : "STRING",
            defaultUnitId: archetype === "NUMERIC" ? (matchedUnit?.id || null) : null,
          })
          if (ver.data?.id) {
            if ((archetype === "QUALITATIVE" || archetype === "ENUM") && m.answerOptions && m.answerOptions.length > 0) {
              for (let i = 0; i < m.answerOptions.length; i++) {
                const label = m.answerOptions[i]
                const optCode = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || `OPT_${i + 1}`
                await addComponentOption(ver.data.id, { code: optCode, displayName: label, displayOrder: i + 1 })
              }
            }
            await activateComponentVersion(ver.data.id)
          }
          comp = created.data
          existingByLoinc.set(m.code.trim().toLowerCase(), comp)
          existingByCode.set(comp.code.toUpperCase(), comp)
        }

        if (!alreadyAttached.has(comp.id)) {
          alreadyAttached.add(comp.id)
          added.push({
            componentDefinitionId: comp.id,
            code: comp.code,
            name: comp.name,
            archetype,
            unitLabel: matchedUnit?.displayName || m.exampleUcumUnits || null,
            required: m.required,
          })
        }
      }

      if (added.length > 0) {
        setFields((prev) => [...prev, ...added])
        toast.success(`Imported ${added.length} fields from LOINC panel`)
      } else {
        toast.info("All panel fields are already attached to this examination")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import LOINC panel fields")
    } finally {
      setImportingPanel(false)
    }
  }

  const handleSelectLoincExam = (item: LoincSuggestion) => {
    setLoincCode(item.code)
    if (!isEdit || !name.trim()) {
      setName(item.displayName || item.component || item.longCommonName)
    }
    if (!isEdit && !code.trim()) {
      const derived = (item.shortName || item.component || item.code)
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 24)
      if (derived) setCode(derived)
    }
    // Auto-match Lab Section from LOINC CLASS
    const cls = (item.labClass || "").toUpperCase()
    const matchDept = (kw: string) => departments.find((d) => d.name.toUpperCase().includes(kw) || d.code.toUpperCase().includes(kw))
    const inferredDept =
      cls.includes("HEM") || cls.includes("COAG") ? matchDept("HEM") :
      cls.includes("CHEM") || cls.includes("DRUG") ? matchDept("BIO") || matchDept("CHEM") :
      cls.includes("MICRO") || cls.includes("ABXBACT") ? matchDept("MICRO") :
      cls.includes("SERO") || cls.includes("IMMU") ? matchDept("SERO") || matchDept("IMMU") :
      cls.includes("UA") ? matchDept("URI") || matchDept("PARA") :
      undefined
    if (inferredDept) setDepartmentId(inferredDept.id)

    // Auto-match Specimen Type from LOINC SYSTEM
    const sys = (item.system || "").toUpperCase()
    const matchSpec = (kw: string) => specimenTypes.find((s) => s.name.toUpperCase().includes(kw) || s.code.toUpperCase().includes(kw))
    const inferredSpec =
      sys.includes("SER") || sys.includes("PLAS") ? matchSpec("SERUM") || matchSpec("PLASMA") :
      sys.includes("BLD") ? matchSpec("BLOOD") || matchSpec("EDTA") :
      sys.includes("URINE") || sys === "UR" ? matchSpec("URINE") :
      sys.includes("STOOL") ? matchSpec("STOOL") :
      undefined
    if (inferredSpec) setSpecimenTypeId(inferredSpec.id)
  }

  const handleInlineCreateComponent = async () => {
    if (!newCompCode.trim() || !newCompName.trim()) {
      toast.error("Enter code and name for the new field.")
      return
    }
    const existingHit = allComponents.find(
      (c) => c.code.trim().toLowerCase() === newCompCode.trim().toLowerCase(),
    )
    if (existingHit) {
      toast.error(`Component "${existingHit.code}" (${existingHit.name}) already exists — select it from the list below instead.`)
      return
    }
    setSaving(true)
    try {
      const created = await createComponent({
        componentKey: newCompCode.trim().toUpperCase(),
        code: newCompCode.trim().toUpperCase(),
        name: newCompName.trim(),
        defaultArchetype: newCompType,
      })
      if (!created.data?.id) throw new Error("Component creation failed")
      const ver = await createComponentVersion(created.data.id, {
        archetype: newCompType,
        dataType: newCompType === "NUMERIC" ? "DECIMAL" : "STRING",
        defaultUnitId: newCompType === "NUMERIC" ? (newCompUnitId || null) : null,
      })
      if (!ver.data?.id) throw new Error("Component version creation failed")
      if (newCompType === "NUMERIC" && (newCompLow || newCompHigh)) {
        await addReferenceRange(ver.data.id, {
          sexContext: "ANY",
          pregnancyContext: "ANY",
          fastingContext: "ANY",
          lowerLimit: newCompLow ? Number(newCompLow) : null,
          upperLimit: newCompHigh ? Number(newCompHigh) : null,
          unitId: newCompUnitId || null,
        })
      }
      const parsedOpts =
        newCompType === "QUALITATIVE" || newCompType === "ENUM"
          ? newCompOptions.split(",").map((s) => s.trim()).filter(Boolean)
          : []
      for (let i = 0; i < parsedOpts.length; i++) {
        const optCode = parsedOpts[i].toUpperCase().replace(/[^A-Z0-9]+/g, "_")
        await addComponentOption(ver.data.id, { code: optCode, displayName: parsedOpts[i], displayOrder: i + 1 })
      }
      await activateComponentVersion(ver.data.id)

      const unit = newCompUnitId ? unitById.get(newCompUnitId) : null
      setFields((prev) => [
        ...prev,
        {
          componentDefinitionId: created.data!.id,
          code: created.data!.code,
          name: created.data!.name,
          archetype: newCompType,
          unitLabel: unit?.displayName || null,
          required: true,
          rangesSummary:
            newCompType === "NUMERIC" && (newCompLow || newCompHigh)
              ? [`${newCompLow || "—"}–${newCompHigh || "—"}${unit ? ` ${unit.displayName}` : ""}`]
              : [],
          optionsSummary: parsedOpts,
        },
      ])
      setNewCompCode("")
      setNewCompName("")
      setNewCompLow("")
      setNewCompHigh("")
      setShowInlineCreateComp(false)
      toast.success(`Created & added ${created.data.name}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create component")
    } finally {
      setSaving(false)
    }
  }

  const handleFinish = async () => {
    if (!step1Valid) {
      setStep(1)
      toast.error("Please fill Examination Code, Name, and Lab Section.")
      return
    }
    setSaving(true)
    try {
      let targetExamId = examinationId
      if (!targetExamId) {
        const created = await createExamination({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          departmentId,
          externalProductId: selectedProductIds[0] || null,
          loincCode: loincCode.trim() || null,
        })
        if (!created.data?.id) throw new Error("Failed to create examination")
        targetExamId = created.data.id
        const draft = await createExamDraftVersion(targetExamId, specimenTypeId || undefined)
        if (draft.data?.id) await activateExamVersion(draft.data.id)
        if (description.trim()) {
          await updateExamination(targetExamId, { description: description.trim() })
        }
      } else {
        await updateExamination(targetExamId, {
          name: name.trim(),
          departmentId,
          defaultSpecimenTypeId: specimenTypeId || null,
          loincCode: loincCode.trim(),
          description: description.trim(),
        })
      }

      // Sync all linked billing products (supports 0, 1, or multiple)
      await setExaminationProducts(targetExamId, selectedProductIds)

      // Sync result fields (components)
      const currentByCompId = new Map<string, PendingField>()
      fields.forEach((f) => currentByCompId.set(f.componentDefinitionId, f))

      // Remove removed fields
      for (const [compId, orig] of originalFieldIds.entries()) {
        if (!currentByCompId.has(compId)) {
          await removeExamField(targetExamId, orig.examComponentId)
        }
      }

      // Add new or update existing fields
      for (let i = 0; i < fields.length; i++) {
        const f = fields[i]
        const orig = originalFieldIds.get(f.componentDefinitionId)
        if (!orig) {
          await addExamField(targetExamId, {
            componentDefinitionId: f.componentDefinitionId,
            displayOrder: i + 1,
            required: f.required,
          })
        } else if (orig.required !== f.required) {
          await updateExamField(targetExamId, orig.examComponentId, {
            displayOrder: i + 1,
            required: f.required,
          })
        }
      }

      await onSaved()
      toast.success(isEdit ? "Examination updated" : "Examination created")
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save examination")
    } finally {
      setSaving(false)
    }
  }

  const stepItems = [
    { num: 1 as const, label: "Basic Info", icon: FlaskConical },
    { num: 2 as const, label: `Products (${selectedProductIds.length})`, icon: Link2 },
    { num: 3 as const, label: `Result Fields (${fields.length})`, icon: SlidersHorizontal },
  ]

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-3xl lg:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-3xl">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/60 space-y-3">
          <DialogTitle className="text-base font-bold">
            {isEdit ? `Edit Examination — ${code || name}` : "New Laboratory Examination"}
          </DialogTitle>

          {/* Guided Stepper */}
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

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading examination…</div>
          ) : step === 1 ? (
            <div className="space-y-3">
              <LoincAutocomplete
                kind="exam"
                selectedCode={loincCode}
                onSelect={handleSelectLoincExam}
                onClear={() => setLoincCode("")}
              />

              {panelMembers.length > 0 && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>
                      LOINC Panel detected: <strong>{panelMembers.length} standard analytes</strong> ready to import in Step 3.
                    </span>
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 min-w-0">
                  <span className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate">
                    Code <span className="text-destructive">*</span>
                  </span>
                  <input
                    value={code}
                    disabled={isEdit}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. CRP"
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
                    Examination Name <span className="text-destructive">*</span>
                  </span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. C-Reactive Protein"
                    className="h-9 w-full rounded-xl border border-border/70 bg-background px-3 text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <span
                    title="Lab Section (Report Group)"
                    className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate"
                  >
                    Lab Section <span className="text-destructive">*</span>
                  </span>
                  <Select value={departmentId || undefined} onValueChange={setDepartmentId}>
                    <SelectTrigger
                      size="sm"
                      title={departments.find((d) => d.id === departmentId)?.name || "Select lab section"}
                      className="h-9 w-full min-w-0 rounded-xl text-xs [&>span]:truncate"
                    >
                      <SelectValue placeholder="Select lab section…" />
                    </SelectTrigger>
                    <SelectContent className="max-w-[280px]">
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id} title={d.name} className="text-xs">
                          <span className="truncate block max-w-[230px]">{d.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 min-w-0">
                  <span
                    title="Default Specimen Type"
                    className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate"
                  >
                    Specimen Type
                  </span>
                  <Select
                    value={specimenTypeId || "__NONE__"}
                    onValueChange={(v) => setSpecimenTypeId(v === "__NONE__" ? "" : v)}
                  >
                    <SelectTrigger
                      size="sm"
                      title={
                        specimenTypeId
                          ? (() => {
                              const s = specimenTypes.find((x) => x.id === specimenTypeId)
                              return s ? `${s.name} (${s.code})` : "No default specimen"
                            })()
                          : "No default specimen"
                      }
                      className="h-9 w-full min-w-0 rounded-xl text-xs [&>span]:truncate"
                    >
                      <SelectValue placeholder="No default specimen" />
                    </SelectTrigger>
                    <SelectContent className="max-w-[280px]">
                      <SelectItem value="__NONE__" title="No default specimen" className="text-xs text-muted-foreground">
                        No default specimen
                      </SelectItem>
                      {specimenTypes.map((s) => {
                        const label = `${s.name} (${s.code})`
                        return (
                          <SelectItem key={s.id} value={s.id} title={label} className="text-xs">
                            <span className="truncate block max-w-[230px]">{label}</span>
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <label className="block space-y-1 min-w-0">
                <span
                  title="Clinical instructions for lab staff (optional)"
                  className="block text-[11px] font-medium text-muted-foreground whitespace-nowrap truncate"
                >
                  Description
                </span>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional clinical instructions for lab staff…"
                  className="h-9 w-full rounded-xl border border-border/70 bg-background px-3 text-xs"
                />
              </label>
            </div>
          ) : step === 2 ? (
            <div className="space-y-3">
              <div className="text-xs text-muted-foreground">
                Link one or more clinic billing products to this examination. Ordering any linked product in a consultation will trigger this exam.
              </div>

              {/* Selected products chips */}
              <div className="rounded-2xl border border-border bg-muted/20 p-3 space-y-2">
                <div className="text-[11px] font-semibold">
                  Linked Products ({selectedProductIds.length})
                </div>
                {selectedProductIds.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No billing products linked yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProductIds.map((pid) => {
                      const prod = productById.get(pid.toLowerCase())
                      return (
                        <span
                          key={pid}
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 pl-3 pr-1.5 py-1 text-xs"
                        >
                          <span className="font-medium">{prod ? prod.name : "Linked product"}</span>
                          {prod?.code && <span className="font-mono text-[10px] opacity-75">· {prod.code}</span>}
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds((prev) => prev.filter((id) => id !== pid))}
                            className="h-4 w-4 rounded-full flex items-center justify-center hover:bg-emerald-500/20 cursor-pointer"
                            title="Remove product"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Search & add products */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search clinic products by name or code…"
                      className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={showAllProductTypes}
                      onChange={(e) => setShowAllProductTypes(e.target.checked)}
                    />
                    All types
                  </label>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-border/40 rounded-xl border border-border bg-background">
                  {filteredProducts.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">No matching products available.</div>
                  ) : (
                    filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedProductIds((prev) => [...prev, p.id])}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-primary/10 flex items-center justify-between gap-2 transition cursor-pointer"
                      >
                        <span className="font-medium truncate">{p.name}</span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {p.code || ""} {p.clinicPrice != null ? `• ${p.clinicPrice} RWF` : ""}
                          </span>
                          <Plus className="h-3.5 w-3.5 text-primary" />
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Choose the result fields lab technicians will record when answering this examination.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant={showInlineCreateComp ? "secondary" : "outline"}
                  className="h-7 text-xs shrink-0"
                  onClick={() => setShowInlineCreateComp((v) => !v)}
                >
                  {showInlineCreateComp ? <X className="h-3 w-3 mr-1" /> : <Plus className="h-3 w-3 mr-1" />}
                  New Field
                </Button>
              </div>

              {/* 1-Click LOINC Panel Import Banner */}
              {panelMembers.length > 0 && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      <span>LOINC Panel {loincCode} — {panelMembers.length} standard analytes</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={importingPanel || saving}
                      onClick={handleImportPanelFields}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      {importingPanel ? "Importing…" : `Import All (${panelMembers.length})`}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                    {panelMembers.map((m) => (
                      <Badge key={m.code} variant="outline" className="text-[10px] bg-background font-normal">
                        {m.component || m.displayName}
                        {m.exampleUcumUnits ? ` (${m.exampleUcumUnits})` : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {showInlineCreateComp && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={newCompCode}
                      onChange={(e) => setNewCompCode(e.target.value)}
                      placeholder="Code (e.g. CRP)"
                      className="h-8 w-full min-w-0 rounded-lg border border-border/70 bg-background px-2.5 text-xs font-mono"
                    />
                    <input
                      value={newCompName}
                      onChange={(e) => setNewCompName(e.target.value)}
                      placeholder="Field Name"
                      className="h-8 w-full min-w-0 rounded-lg border border-border/70 bg-background px-2.5 text-xs"
                    />
                    <Select value={newCompType} onValueChange={(v) => setNewCompType(v as ResultArchetype)}>
                      <SelectTrigger size="sm" title={newCompType} className="h-8 w-full min-w-0 rounded-lg text-xs [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NUMERIC" title="Numeric" className="text-xs">Numeric</SelectItem>
                        <SelectItem value="QUALITATIVE" title="Qualitative" className="text-xs">Qualitative</SelectItem>
                        <SelectItem value="ENUM" title="Coded Options" className="text-xs">Coded Options</SelectItem>
                        <SelectItem value="TEXT" title="Free Text" className="text-xs">Free Text</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {newCompType === "NUMERIC" && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Select
                        value={newCompUnitId || "__NONE__"}
                        onValueChange={(v) => setNewCompUnitId(v === "__NONE__" ? "" : v)}
                      >
                        <SelectTrigger
                          size="sm"
                          title={
                            newCompUnitId
                              ? (() => {
                                  const u = units.find((x) => x.id === newCompUnitId)
                                  return u ? `${u.displayName} (${u.ucumCode})` : "None (unitless)"
                                })()
                              : "None (unitless)"
                          }
                          className="h-8 w-full min-w-0 rounded-lg text-xs [&>span]:truncate"
                        >
                          <SelectValue placeholder="None (unitless)" />
                        </SelectTrigger>
                        <SelectContent className="max-h-60 max-w-[240px]">
                          <SelectItem value="__NONE__" title="None (unitless)" className="text-xs text-muted-foreground">
                            None (unitless)
                          </SelectItem>
                          {units.map((u) => {
                            const label = `${u.displayName} (${u.ucumCode})`
                            return (
                              <SelectItem key={u.id} value={u.id} title={label} className="text-xs">
                                <span className="truncate block max-w-[190px]">{label}</span>
                              </SelectItem>
                            )
                          })}
                        </SelectContent>
                      </Select>
                      <input
                        type="number"
                        step="any"
                        value={newCompLow}
                        onChange={(e) => setNewCompLow(e.target.value)}
                        placeholder="Normal Low"
                        className="h-8 w-full min-w-0 rounded-lg border border-border/70 bg-background px-2.5 text-xs"
                      />
                      <input
                        type="number"
                        step="any"
                        value={newCompHigh}
                        onChange={(e) => setNewCompHigh(e.target.value)}
                        placeholder="Normal High"
                        className="h-8 w-full min-w-0 rounded-lg border border-border/70 bg-background px-2.5 text-xs"
                      />
                    </div>
                  )}
                  {(newCompType === "QUALITATIVE" || newCompType === "ENUM") && (
                    <input
                      value={newCompOptions}
                      onChange={(e) => setNewCompOptions(e.target.value)}
                      placeholder="Comma-separated options (e.g. Positive, Negative)"
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                  )}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={saving || !newCompCode.trim() || !newCompName.trim()}
                      onClick={handleInlineCreateComponent}
                    >
                      <Plus className="h-3 w-3 mr-1" /> Create &amp; Attach
                    </Button>
                  </div>
                </div>
              )}

              {/* Attached fields list */}
              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                  No fields added yet. Pick from existing analytes below or click <strong>+ New Field</strong>.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {fields.map((f, idx) => (
                    <div
                      key={f.componentDefinitionId}
                      className="rounded-xl border border-border/70 bg-background px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] text-muted-foreground">{idx + 1}.</span>
                        <span className="font-semibold">{f.name}</span>
                        <Badge variant="outline" className="font-mono text-[10px]">{f.code}</Badge>
                        <Badge variant="secondary" className="text-[10px]">{f.archetype}</Badge>
                        {f.unitLabel && (
                          <Badge variant="outline" className="font-mono text-[10px] text-sky-600 dark:text-sky-400">
                            {f.unitLabel}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={f.required}
                            onChange={(e) =>
                              setFields((prev) =>
                                prev.map((item) =>
                                  item.componentDefinitionId === f.componentDefinitionId
                                    ? { ...item, required: e.target.checked }
                                    : item,
                                ),
                              )
                            }
                            className="h-3.5 w-3.5 rounded accent-primary cursor-pointer"
                          />
                          <span>Required</span>
                        </label>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            setFields((prev) =>
                              prev.filter((item) => item.componentDefinitionId !== f.componentDefinitionId),
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Search & add existing components */}
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={compSearch}
                    onChange={(e) => setCompSearch(e.target.value)}
                    placeholder="Search existing analytes to add…"
                    className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {availableComponents.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setFields((prev) => [
                          ...prev,
                          {
                            componentDefinitionId: c.id,
                            code: c.code,
                            name: c.name,
                            archetype: c.defaultArchetype,
                            required: true,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] hover:border-primary/60 hover:bg-primary/5 transition cursor-pointer"
                    >
                      <Plus className="h-3 w-3 text-primary" />
                      <span className="font-medium">{c.name}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">{c.code}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer */}
        <div className="px-6 py-3.5 border-t border-border/60 flex items-center justify-between gap-2 bg-muted/20">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => (step === 1 ? onClose() : setStep((s) => (s - 1) as 1 | 2 | 3))}
          >
            {step === 1 ? (
              "Cancel"
            ) : (
              <>
                <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Back
              </>
            )}
          </Button>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <Button
                type="button"
                size="sm"
                disabled={step === 1 && !step1Valid}
                onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
              >
                Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            ) : (
              <Button type="button" size="sm" disabled={saving || !step1Valid} onClick={handleFinish}>
                <Check className="h-3.5 w-3.5 mr-1" />
                {saving ? "Saving…" : isEdit ? "Save Examination" : "Create Examination"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
