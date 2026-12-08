"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "react-toastify"
import { useAuth } from "@/lib/auth-context"
import {
  AlertTriangle,
  Baby,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Flag,
  HeartPulse,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Accessibility,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import {
  useClinicalFlags,
  computeGestationalWeeks,
  type ClinicalFlagCategory,
  type ClinicalFlagItem,
  type ClinicalFlagScope,
  type ClinicalFlagSeverity,
} from "@/hooks/clinical-flags/hooks"

interface ClinicalFlagsBarProps {
  patientId?: string | null
  visitId?: string | null
  patientSex?: string | null
  departmentName?: string | null
  compact?: boolean
  hideAddButton?: boolean
  externalOpenRequest?: number
  className?: string
}

interface PresetFlag {
  title: string
  category: ClinicalFlagCategory
  scope: ClinicalFlagScope
  severity: ClinicalFlagSeverity
  group: "VISIT" | "PREGNANCY" | "CLINICAL" | "ACCESSIBILITY"
}

const FLAG_PRESETS: PresetFlag[] = [
  // Visit-scoped
  { title: "Unstable / Critical", category: "STABILITY", scope: "VISIT", severity: "CRITICAL", group: "VISIT" },
  { title: "Urgent / STAT", category: "URGENCY", scope: "VISIT", severity: "CRITICAL", group: "VISIT" },
  { title: "Guarded Stability", category: "STABILITY", scope: "VISIT", severity: "WARNING", group: "VISIT" },
  { title: "Fasting", category: "PREP", scope: "VISIT", severity: "INFO", group: "VISIT" },
  // Pregnancy (hidden for Male)
  { title: "Pregnant", category: "PREGNANCY", scope: "PATIENT", severity: "WARNING", group: "PREGNANCY" },
  { title: "Postpartum", category: "PREGNANCY", scope: "PATIENT", severity: "INFO", group: "PREGNANCY" },
  // Clinical / Chronic / Safety
  { title: "Hypertension", category: "CHRONIC", scope: "PATIENT", severity: "WARNING", group: "CLINICAL" },
  { title: "Diabetes", category: "CHRONIC", scope: "PATIENT", severity: "WARNING", group: "CLINICAL" },
  { title: "Drug Allergy", category: "ALLERGY", scope: "PATIENT", severity: "CRITICAL", group: "CLINICAL" },
  { title: "Asthma / Respiratory", category: "CHRONIC", scope: "PATIENT", severity: "WARNING", group: "CLINICAL" },
  { title: "Epilepsy / Seizure Risk", category: "CHRONIC", scope: "PATIENT", severity: "WARNING", group: "CLINICAL" },
  { title: "Bleeding / Anticoagulant", category: "SAFETY", scope: "PATIENT", severity: "WARNING", group: "CLINICAL" },
  { title: "Difficult Venous Access", category: "SAFETY", scope: "PATIENT", severity: "INFO", group: "CLINICAL" },
  // Accessibility / Special Needs
  { title: "Cannot speak (Non-verbal)", category: "ACCESSIBILITY", scope: "PATIENT", severity: "INFO", group: "ACCESSIBILITY" },
  { title: "Deaf / Hearing impaired", category: "ACCESSIBILITY", scope: "PATIENT", severity: "INFO", group: "ACCESSIBILITY" },
  { title: "Blind / Low vision", category: "ACCESSIBILITY", scope: "PATIENT", severity: "INFO", group: "ACCESSIBILITY" },
  { title: "Wheelchair / Mobility support", category: "ACCESSIBILITY", scope: "PATIENT", severity: "INFO", group: "ACCESSIBILITY" },
  { title: "Interpreter needed", category: "ACCESSIBILITY", scope: "PATIENT", severity: "INFO", group: "ACCESSIBILITY" },
]

function getFlagPillStyle(flag: ClinicalFlagItem) {
  if (flag.category === "PREGNANCY") {
    return "border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20"
  }
  if (flag.category === "ACCESSIBILITY") {
    return "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
  }
  if (flag.severity === "CRITICAL") {
    return "border-destructive/45 bg-destructive/12 text-destructive hover:bg-destructive/20"
  }
  if (flag.severity === "WARNING") {
    return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
  }
  return "border-border bg-muted/60 text-foreground hover:bg-muted"
}

function FlagIcon({ category, className = "h-3 w-3" }: { category: string; className?: string }) {
  switch (category) {
    case "PREGNANCY":
      return <Baby className={className} />
    case "ACCESSIBILITY":
      return <Accessibility className={className} />
    case "ALLERGY":
    case "SAFETY":
      return <ShieldAlert className={className} />
    case "STABILITY":
    case "CHRONIC":
      return <HeartPulse className={className} />
    case "URGENCY":
      return <AlertTriangle className={className} />
    case "PREP":
      return <UtensilsCrossed className={className} />
    default:
      return <Flag className={className} />
  }
}

export function ClinicalFlagsBar({
  patientId,
  visitId,
  patientSex,
  departmentName,
  compact = false,
  hideAddButton = false,
  externalOpenRequest = 0,
  className,
}: ClinicalFlagsBarProps) {
  const { doctor } = useAuth()
  const [open, setOpen] = useState(false)
  const [showResolved, setShowResolved] = useState(false)
  const [mode, setMode] = useState<"VIEW" | "ADD">("VIEW")
  const [selectedFlagId, setSelectedFlagId] = useState<string | null>(null)
  const [logDraft, setLogDraft] = useState("")

  // New flag form state
  const [title, setTitle] = useState("")
  const [category, setCategory] = useState<ClinicalFlagCategory>("CHRONIC")
  const [scope, setScope] = useState<ClinicalFlagScope>("PATIENT")
  const [severity, setSeverity] = useState<ClinicalFlagSeverity>("WARNING")
  const [details, setDetails] = useState("")
  const [lmpDate, setLmpDate] = useState("")
  const [lmpPickerOpen, setLmpPickerOpen] = useState(false)
  const [gestWeeks, setGestWeeks] = useState("")

  const isMale = String(patientSex || "").trim().toUpperCase().startsWith("M")

  const { flags, mutating, createFlag, addLog, resolveFlag, reopenFlag, deleteFlag } = useClinicalFlags(
    patientId,
    visitId,
    showResolved,
  )

  useEffect(() => {
    if (externalOpenRequest > 0) {
      setMode("ADD")
      setTitle("")
      setDetails("")
      setLmpDate("")
      setGestWeeks("")
      setOpen(true)
    }
  }, [externalOpenRequest])

  const canDeleteFlag = (flag: ClinicalFlagItem) => {
    if (!doctor?.id || !flag.createdById) return false
    if (String(flag.createdById) !== String(doctor.id)) return false
    const createdMs = new Date(flag.createdAt).getTime()
    if (Number.isNaN(createdMs)) return false
    return Date.now() - createdMs < 10 * 60 * 1000
  }

  const activeFlags = useMemo(() => flags.filter((f) => f.status === "ACTIVE"), [flags])
  const selectedFlag = useMemo(
    () => flags.find((f) => f.id === selectedFlagId) || activeFlags[0] || flags[0] || null,
    [flags, activeFlags, selectedFlagId],
  )

  if (!patientId) return null

  const formatFlagLabel = (f: ClinicalFlagItem) => {
    if (f.category === "PREGNANCY") {
      const wks = computeGestationalWeeks(f)
      return wks != null ? `${f.title} · ${wks}w` : f.title
    }
    return f.title
  }

  const openForFlag = (flag: ClinicalFlagItem) => {
    setSelectedFlagId(flag.id)
    setMode("VIEW")
    setOpen(true)
  }

  const openForAdd = () => {
    setMode("ADD")
    setTitle("")
    setDetails("")
    setLmpDate("")
    setGestWeeks("")
    setOpen(true)
  }

  const applyPreset = (p: PresetFlag) => {
    setTitle(p.title)
    setCategory(p.category)
    setScope(p.scope)
    setSeverity(p.severity)
  }

  const handleCreate = async () => {
    if (!title.trim() || !patientId) return
    let metadata: string | undefined
    if (category === "PREGNANCY") {
      const meta: Record<string, unknown> = {}
      if (lmpDate.trim()) meta.lmpDate = lmpDate.trim()
      if (gestWeeks.trim() && Number.isFinite(Number(gestWeeks))) {
        meta.gestationalWeeks = Number(gestWeeks)
      }
      if (Object.keys(meta).length > 0) metadata = JSON.stringify(meta)
    }
    try {
      const res = await createFlag({
        patientId,
        visitId: scope === "VISIT" ? visitId : null,
        scope,
        category,
        severity,
        title: title.trim(),
        details: details.trim() || undefined,
        metadata,
        departmentName: departmentName || undefined,
      })
      if (res?.status === "SUCCESS" && res.data?.id) {
        toast.success(`Flag "${title.trim()}" added`)
        setSelectedFlagId(res.data.id)
        setMode("VIEW")
        setTitle("")
        setDetails("")
        setLmpDate("")
        setGestWeeks("")
      } else {
        toast.error(res?.message || "Failed to add clinical flag")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add clinical flag")
    }
  }

  const handleAddNote = async () => {
    if (!selectedFlag || !logDraft.trim()) return
    try {
      const res = await addLog(selectedFlag.id, logDraft.trim(), departmentName || undefined)
      if (res?.status === "SUCCESS") {
        setLogDraft("")
        toast.success("Handoff note logged")
      } else {
        toast.error(res?.message || "Failed to add note")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add note")
    }
  }

  const visiblePresets = FLAG_PRESETS.filter((p) => !(isMale && p.group === "PREGNANCY"))

  return (
    <TooltipProvider delayDuration={150}>
      {(activeFlags.length > 0 || !hideAddButton) && (
        <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
          {activeFlags.map((flag) => {
            const latestNote = flag.logs[flag.logs.length - 1]?.note || flag.details
            return (
              <Tooltip key={flag.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => openForFlag(flag)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer",
                      getFlagPillStyle(flag),
                    )}
                  >
                    <FlagIcon category={flag.category} className="h-3 w-3 shrink-0" />
                    <span className="max-w-[150px] truncate">{formatFlagLabel(flag)}</span>
                    {flag.logs.length > 0 && (
                      <span className="opacity-70 text-[10px]">({flag.logs.length})</span>
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs text-xs space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <span>{formatFlagLabel(flag)}</span>
                    <span className="text-[10px] opacity-70">
                      ({flag.scope === "VISIT" ? "This Visit" : "Patient-wide"})
                    </span>
                  </div>
                  {latestNote && <p className="text-[11px] opacity-90">{latestNote}</p>}
                  <p className="text-[10px] opacity-70">
                    Logged by {flag.createdByName || "Clinician"}
                    {flag.createdDepartmentName ? ` · ${flag.createdDepartmentName}` : ""} — click for logs
                  </p>
                </TooltipContent>
              </Tooltip>
            )
          })}

          {!hideAddButton && (
            <button
              type="button"
              onClick={openForAdd}
              title="Add or manage clinical flags & handoff notes"
              className={cn(
                "inline-flex items-center gap-1 rounded-full border border-dashed border-border/90 bg-background/70 hover:bg-muted/70 text-muted-foreground hover:text-foreground transition cursor-pointer",
                compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-[11px]",
              )}
            >
              <Plus className="h-3 w-3" />
              <span>{activeFlags.length === 0 ? "Clinical Flags" : "Flag"}</span>
            </button>
          )}
        </div>
      )}

      {/* Global Clinical Flags & Cross-Department Handoff Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden rounded-2xl bg-card border border-border/80 shadow-2xl">
          <DialogHeader className="px-5 pt-4 pb-3 border-b border-border/60 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-primary" />
              <DialogTitle className="text-sm font-bold">
                Clinical Flags &amp; Handoff Notes
              </DialogTitle>
            </div>
            <div className="flex items-center gap-1.5 pr-6">
              <Button
                type="button"
                size="sm"
                variant={mode === "VIEW" ? "default" : "ghost"}
                className="h-7 rounded-full text-xs px-3"
                onClick={() => setMode("VIEW")}
              >
                Active ({activeFlags.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={mode === "ADD" ? "default" : "outline"}
                className="h-7 rounded-full text-xs px-3"
                onClick={() => setMode("ADD")}
              >
                <Plus className="h-3 w-3 mr-1" /> Add Flag
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {mode === "ADD" ? (
              <div className="space-y-4">
                {/* 1-Click Presets */}
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-muted-foreground">Quick Presets</div>
                  <div className="flex flex-wrap gap-1.5">
                    {visiblePresets.map((p) => {
                      const active = title === p.title && category === p.category
                      return (
                        <button
                          key={p.title}
                          type="button"
                          onClick={() => applyPreset(p)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/80 bg-muted/30 hover:bg-muted text-foreground",
                          )}
                        >
                          <FlagIcon category={p.category} className="h-3 w-3" />
                          <span>{p.title}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Custom / Editable Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      Flag Title <span className="text-destructive">*</span>
                    </label>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Pregnant, Cannot speak (writes), Penicillin Allergy, Unstable…"
                      className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Category</label>
                    <Select value={category} onValueChange={(v) => setCategory(v as ClinicalFlagCategory)}>
                      <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="STABILITY" className="text-xs">Stability</SelectItem>
                        <SelectItem value="URGENCY" className="text-xs">Urgency</SelectItem>
                        {!isMale && <SelectItem value="PREGNANCY" className="text-xs">Pregnancy / OB</SelectItem>}
                        <SelectItem value="CHRONIC" className="text-xs">Chronic Condition</SelectItem>
                        <SelectItem value="ALLERGY" className="text-xs">Allergy</SelectItem>
                        <SelectItem value="ACCESSIBILITY" className="text-xs">Special Needs / Accessibility</SelectItem>
                        <SelectItem value="SAFETY" className="text-xs">Clinical Safety / Lab Handling</SelectItem>
                        <SelectItem value="PREP" className="text-xs">Prep (Fasting, etc.)</SelectItem>
                        <SelectItem value="OTHER" className="text-xs">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Scope</label>
                      <Select value={scope} onValueChange={(v) => setScope(v as ClinicalFlagScope)}>
                        <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PATIENT" className="text-xs">All Visits</SelectItem>
                          {visitId && <SelectItem value="VISIT" className="text-xs">This Visit</SelectItem>}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Priority</label>
                      <Select value={severity} onValueChange={(v) => setSeverity(v as ClinicalFlagSeverity)}>
                        <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INFO" className="text-xs">Info</SelectItem>
                          <SelectItem value="WARNING" className="text-xs">Warning</SelectItem>
                          <SelectItem value="CRITICAL" className="text-xs">Critical</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {category === "PREGNANCY" && !isMale && !/postpartum/i.test(title) && (
                    <>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          LMP Date <span className="text-[11px] font-normal opacity-75">(Optional)</span>
                        </label>
                        <Popover open={lmpPickerOpen} onOpenChange={setLmpPickerOpen}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              className={cn(
                                "h-9 w-full rounded-xl border border-border bg-background px-3 text-xs flex items-center justify-between gap-2 text-left hover:border-primary/60 transition cursor-pointer",
                                !lmpDate && "text-muted-foreground",
                              )}
                            >
                              <span className="inline-flex items-center gap-2 truncate">
                                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                {lmpDate
                                  ? new Date(`${lmpDate}T00:00:00`).toLocaleDateString(undefined, {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                    })
                                  : "Unknown / pick LMP date…"}
                              </span>
                              {lmpDate && (
                                <span
                                  role="button"
                                  tabIndex={-1}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setLmpDate("")
                                  }}
                                  className="text-muted-foreground hover:text-foreground"
                                >
                                  <X className="h-3 w-3" />
                                </span>
                              )}
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0 z-[120]" align="start">
                            <Calendar
                              mode="single"
                              captionLayout="dropdown"
                              selected={lmpDate ? new Date(`${lmpDate}T00:00:00`) : undefined}
                              disabled={(date) => date > new Date()}
                              onSelect={(date) => {
                                if (!date) return
                                const y = date.getFullYear()
                                const m = String(date.getMonth() + 1).padStart(2, "0")
                                const d = String(date.getDate()).padStart(2, "0")
                                setLmpDate(`${y}-${m}-${d}`)
                                const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))
                                if (diffDays >= 0 && diffDays <= 320) {
                                  setGestWeeks(String(Math.floor(diffDays / 7)))
                                }
                                setLmpPickerOpen(false)
                              }}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          Gestational Weeks <span className="text-[11px] font-normal opacity-75">(Optional)</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={45}
                          value={gestWeeks}
                          onChange={(e) => setGestWeeks(e.target.value)}
                          placeholder="Leave blank if unknown"
                          className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground">Initial Clinical Note (Optional)</label>
                    <textarea
                      rows={2}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder="Context for triage, doctors, lab techs, pharmacy…"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs resize-y outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setMode("VIEW")}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={mutating || !title.trim()}
                    onClick={() => void handleCreate()}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Save Flag
                  </Button>
                </div>
              </div>
            ) : flags.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <Flag className="h-8 w-8 text-muted-foreground/50 mx-auto" />
                <p className="text-xs text-muted-foreground">
                  No clinical flags recorded yet. Add stability, pregnancy, chronic risks, or special needs so every clinician sees them.
                </p>
                <Button size="sm" onClick={() => setMode("ADD")}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add First Flag
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* Flag List */}
                <div className="sm:col-span-5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Flags ({flags.length})</span>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showResolved}
                        onChange={(e) => setShowResolved(e.target.checked)}
                        className="rounded border-border"
                      />
                      <span>Show resolved</span>
                    </label>
                  </div>
                  <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                    {flags.map((f) => {
                      const isSel = selectedFlag?.id === f.id
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedFlagId(f.id)}
                          className={cn(
                            "w-full text-left rounded-xl border p-2.5 text-xs transition cursor-pointer space-y-1",
                            isSel ? "border-primary bg-primary/5" : "border-border/70 hover:bg-muted/40",
                            f.status === "RESOLVED" && "opacity-60",
                          )}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-semibold flex items-center gap-1.5 truncate">
                              <FlagIcon category={f.category} className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{formatFlagLabel(f)}</span>
                            </span>
                            <Badge variant="outline" className="text-[9px] shrink-0">
                              {f.scope === "VISIT" ? "Visit" : "Patient"}
                            </Badge>
                          </div>
                          <div className="text-[10px] text-muted-foreground flex items-center justify-between">
                            <span>{f.createdByName || "Clinician"}</span>
                            <span className="inline-flex items-center gap-0.5">
                              <MessageSquare className="h-2.5 w-2.5" /> {f.logs.length}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Selected Flag Handoff Timeline */}
                <div className="sm:col-span-7 flex flex-col rounded-xl border border-border/70 bg-muted/15 p-3 space-y-3">
                  {selectedFlag && (
                    <>
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-border/60">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-sm flex items-center gap-1.5 flex-wrap">
                            <span>{formatFlagLabel(selectedFlag)}</span>
                            <Badge variant={selectedFlag.status === "ACTIVE" ? "default" : "secondary"} className="text-[10px]">
                              {selectedFlag.status}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            By {selectedFlag.createdByName || "Clinician"}
                            {selectedFlag.createdDepartmentName ? ` · ${selectedFlag.createdDepartmentName}` : ""}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {canDeleteFlag(selectedFlag) && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              title="Delete flag (available within 10 minutes of creation)"
                              disabled={mutating}
                              onClick={() =>
                                void deleteFlag(selectedFlag.id).then((res) => {
                                  if (res?.status === "SUCCESS") {
                                    toast.success("Flag deleted")
                                    setSelectedFlagId(null)
                                  } else {
                                    toast.error(res?.message || "Could not delete flag")
                                  }
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {selectedFlag.status === "ACTIVE" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] shrink-0"
                              disabled={mutating}
                              onClick={() =>
                                void resolveFlag(selectedFlag.id).then(() => toast.success("Flag resolved"))
                              }
                            >
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Resolve
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] shrink-0"
                              disabled={mutating}
                              onClick={() =>
                                void reopenFlag(selectedFlag.id).then(() => toast.success("Flag reopened"))
                              }
                            >
                              <RotateCcw className="h-3 w-3 mr-1" /> Reopen
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Log Timeline */}
                      <div className="flex-1 space-y-2 max-h-52 overflow-y-auto pr-1">
                        {selectedFlag.logs.length === 0 ? (
                          <p className="text-xs text-muted-foreground py-4 text-center">
                            No handoff notes yet. Any clinician or lab tech can log an update below.
                          </p>
                        ) : (
                          selectedFlag.logs.map((entry) => (
                            <div
                              key={entry.id}
                              className="rounded-lg border border-border/60 bg-background px-2.5 py-2 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {entry.authorName || "Clinician"}
                                  {entry.departmentName ? ` · ${entry.departmentName}` : ""}
                                </span>
                                <span className="inline-flex items-center gap-1 shrink-0">
                                  <Clock className="h-2.5 w-2.5" />
                                  {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ""}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap text-foreground/90">{entry.note}</p>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Add Handoff Note */}
                      <div className="flex items-center gap-1.5 pt-2 border-t border-border/60">
                        <input
                          value={logDraft}
                          onChange={(e) => setLogDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault()
                              void handleAddNote()
                            }
                          }}
                          placeholder="Add clinical handoff note (triage, doctor, lab)…"
                          className="h-8 flex-1 rounded-lg border border-border bg-background px-2.5 text-xs outline-none focus:border-primary"
                        />
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 px-2.5 shrink-0"
                          disabled={mutating || !logDraft.trim()}
                          onClick={() => void handleAddNote()}
                        >
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  )
}
