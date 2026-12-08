"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "react-toastify"
import {
  TestTube2,
  Check,
  CheckCircle2,
  Send,
  AlertTriangle,
  ShieldAlert,
  FileEdit,
  ReceiptText,
  Search,
  XCircle,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { openInvoiceViewer } from "@/lib/invoice-viewer"
import {
  type LabOrder,
  type LabOrderItem,
  type LabSpecimen,
  type LabSpecimenType,
  type LabExamination,
  type LabComponentDefinition,
  type LabExamComponent,
  type LabUnit,
  type ExamFieldDetail,
  type LabTestRun,
  type LabResultSet,
  type LabResult,
  type LabCriticalNotification,
  type LabReferenceRange,
  type PatientContextSnapshot,
  type SnomedLabSuggestion,
  listOrderSpecimens,
  listOrderItemSpecimens,
  getExaminationDetail,
  collectSpecimen,
  receiveSpecimen,
  acceptSpecimen,
  rejectSpecimen,
  overrideItemBilling,
  listTestRuns,
  startTestRun,
  listResultSets,
  createResultSet,
  listObservations,
  recordObservationsBatch,
  cancelLabOrderItem,
  verifyResultSet,
  releaseResultSet,
  releaseAllOrderResults,
  amendResultSet,
  listExamComponents,
  listCriticalNotifications,
  acknowledgeCriticalNotification,
  searchSnomedOrganisms,
} from "@/lib/medlab-client"

interface LabOrderWorkbenchProps {
  order: LabOrder
  specimenTypes: LabSpecimenType[]
  examinations: LabExamination[]
  components: LabComponentDefinition[]
  units?: LabUnit[]
  canManage: boolean
  onOrderUpdated: () => Promise<void>
  onExamRejected?: (examinationId: string) => Promise<void>
}

export function LabOrderWorkbench({
  order,
  specimenTypes,
  examinations,
  components,
  units = [],
  canManage,
  onOrderUpdated,
  onExamRejected,
}: LabOrderWorkbenchProps) {
  const [specimens, setSpecimens] = useState<LabSpecimen[]>([])
  const [itemSpecimens, setItemSpecimens] = useState<LabSpecimen[]>([])
  const [selectedItemId, setSelectedItemId] = useState<string>(order.items[0]?.id || "")
  const [selectedSpecimenTypeId, setSelectedSpecimenTypeId] = useState<string>(specimenTypes[0]?.id || "")
  const [runs, setRuns] = useState<LabTestRun[]>([])
  const [selectedRunId, setSelectedRunId] = useState<string>("")
  const [resultSets, setResultSets] = useState<LabResultSet[]>([])
  const [selectedResultSetId, setSelectedResultSetId] = useState<string>("")
  const [examComponents, setExamComponents] = useState<LabExamComponent[]>([])
  const [examFieldDetails, setExamFieldDetails] = useState<Record<string, ExamFieldDetail>>({})
  const [activeExamDefaultSpecimenId, setActiveExamDefaultSpecimenId] = useState<string | null>(null)
  const [activeExamConfigSpecimenIds, setActiveExamConfigSpecimenIds] = useState<string[]>([])
  const [selectedUnits, setSelectedUnits] = useState<Record<string, string>>({})
  const [observations, setObservations] = useState<LabResult[]>([])
  const [criticalAlerts, setCriticalAlerts] = useState<LabCriticalNotification[]>([])
  const [draftValues, setDraftValues] = useState<Record<string, string>>({})
  const [orgSuggestions, setOrgSuggestions] = useState<Record<string, SnomedLabSuggestion[]>>({})
  const [orgOpenCompId, setOrgOpenCompId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Styled action dialogs (replaces raw window.prompt)
  const [ackAlert, setAckAlert] = useState<LabCriticalNotification | null>(null)
  const [ackNotifiedTo, setAckNotifiedTo] = useState("")
  const [ackChannel, setAckChannel] = useState("PHONE")

  const [billingOverrideItem, setBillingOverrideItem] = useState<LabOrderItem | null>(null)
  const [billingOverrideReason, setBillingOverrideReason] = useState("")

  const [amendDialogOpen, setAmendDialogOpen] = useState(false)
  const [amendReason, setAmendReason] = useState("")
  const [rejectSpecimenTarget, setRejectSpecimenTarget] = useState<LabSpecimen | null>(null)
  const [rejectSpecimenReason, setRejectSpecimenReason] = useState("")
  const [cancelItemTarget, setCancelItemTarget] = useState<LabOrderItem | null>(null)
  const [cancelItemReason, setCancelItemReason] = useState("")
  const [showSpecimens, setShowSpecimens] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved">("idle")

  const selectedItem: LabOrderItem | undefined = order.items.find((i) => i.id === selectedItemId)
  const selectedItemIndex = order.items.findIndex((i) => i.id === selectedItemId)
  const canReleaseAll =
    canManage &&
    order.items.length > 0 &&
    order.items.every(
      (i) => i.status === "VERIFIED" || i.status === "RELEASED" || i.status === "CANCELLED",
    ) &&
    order.items.some((i) => i.status === "VERIFIED")
  const selectedResultSet = resultSets.find((rs) => rs.id === selectedResultSetId)
  const isResultSetLocked = Boolean(selectedResultSet && selectedResultSet.status !== "PRELIMINARY")

  const itemRequiresBilling = (item?: LabOrderItem) => {
    if (!item) return false
    const exam = examinations.find((e) => e.id === item.examinationId)
    return Boolean(exam?.externalProductId || exam?.linkedProductIds?.length || item.externalOrderItemRef)
  }

  const isSelectedBillingBlocked = Boolean(
    selectedItem &&
      itemRequiresBilling(selectedItem) &&
      selectedItem.billingStatus !== "BILLED" &&
      selectedItem.billingStatus !== "WAIVED",
  )
  const isSelectedCancelled = selectedItem?.status === "CANCELLED"
  const isFormLocked = isResultSetLocked || isSelectedBillingBlocked || isSelectedCancelled

  const examName = (examId: string) =>
    examinations.find((e) => e.id === examId)?.name || examId.slice(0, 8)
  const compDef = (compDefId: string) =>
    components.find((c) => c.id === compDefId)

  const loadOrderData = useCallback(async () => {
    try {
      const [specRes, critRes] = await Promise.all([
        listOrderSpecimens(order.id),
        listCriticalNotifications({ orderId: order.id }),
      ])
      setSpecimens(specRes.data || [])
      setCriticalAlerts(critRes.data || [])
    } catch {
      setSpecimens([])
      setCriticalAlerts([])
    }
  }, [order.id])

  const loadItemExecution = useCallback(async (item?: LabOrderItem) => {
    if (!item) return
    try {
      const [runsRes, compsRes, itemSpecRes, detailRes] = await Promise.all([
        listTestRuns(item.id),
        listExamComponents(item.examinationVersionId),
        listOrderItemSpecimens(item.id),
        getExaminationDetail(item.examinationId).catch(() => ({ data: undefined })),
      ])
      const loadedRuns = runsRes.data || []
      setRuns(loadedRuns)
      setExamComponents(compsRes.data || [])
      setItemSpecimens(itemSpecRes.data || [])
      const detailMap: Record<string, ExamFieldDetail> = {}
      const unitDefaults: Record<string, string> = {}
      for (const f of detailRes.data?.fields || []) {
        detailMap[f.componentDefinition.id] = f
        const firstU = f.allowedUnitIds?.[0] || f.componentVersion.defaultUnitId
        if (firstU) unitDefaults[f.componentDefinition.id] = firstU
      }
      setExamFieldDetails(detailMap)
      setSelectedUnits(unitDefaults)
      const defSpecId = detailRes.data?.activeVersion?.defaultSpecimenTypeId || null
      const activeCfg = (detailRes.data?.activeVersion as unknown as { configuration?: { specimenTypeIds?: unknown } } | undefined)?.configuration
      const cfgSpecIds = Array.isArray(activeCfg?.specimenTypeIds)
        ? (activeCfg.specimenTypeIds as string[]).filter(Boolean)
        : []
      setActiveExamDefaultSpecimenId(defSpecId)
      setActiveExamConfigSpecimenIds(cfgSpecIds)

      // Collect all specimen type IDs configured for this exam (default + config + range-specific)
      const rangeSpecIds = (detailRes.data?.fields || [])
        .flatMap((f) => f.referenceRanges || [])
        .map((r) => r.specimenTypeId)
        .filter((id): id is string => Boolean(id))
      const combinedSpecIds = Array.from(
        new Set([...(defSpecId ? [defSpecId] : []), ...cfgSpecIds, ...rangeSpecIds]),
      )
      if (combinedSpecIds.length > 0) {
        setSelectedSpecimenTypeId(defSpecId || combinedSpecIds[0])
      } else if (specimenTypes[0]?.id) {
        setSelectedSpecimenTypeId(specimenTypes[0].id)
      }
      if (loadedRuns.length > 0) {
        const latestRun = loadedRuns[loadedRuns.length - 1]
        setSelectedRunId((prev) => (loadedRuns.some((r) => r.id === prev) ? prev : latestRun.id))
      } else {
        setSelectedRunId("")
        setResultSets([])
        setSelectedResultSetId("")
        setObservations([])
      }
    } catch {
      setRuns([])
    }
  }, [])

  const loadResultSets = useCallback(async (runId: string) => {
    if (!runId) return
    try {
      const res = await listResultSets(runId)
      const sets = res.data || []
      setResultSets(sets)
      if (sets.length > 0) {
        const latest = sets[sets.length - 1]
        setSelectedResultSetId((prev) => (sets.some((s) => s.id === prev) ? prev : latest.id))
      } else {
        setSelectedResultSetId("")
        setObservations([])
      }
    } catch {
      setResultSets([])
    }
  }, [])

  const loadObservations = useCallback(async (rsId: string) => {
    if (!rsId) return
    try {
      const res = await listObservations(rsId)
      const list = res.data || []
      setObservations(list)
      setSelectedUnits((prev) => {
        const next = { ...prev }
        for (const obs of list) {
          const savedUnit = obs.originalUnitId || obs.normalizedUnitId
          if (savedUnit) next[obs.componentDefinitionId] = savedUnit
        }
        return next
      })
    } catch {
      setObservations([])
    }
  }, [])

  useEffect(() => {
    setSelectedItemId(order.items[0]?.id || "")
    void loadOrderData()
  }, [order, loadOrderData])

  useEffect(() => {
    void loadItemExecution(selectedItem)
  }, [selectedItem, loadItemExecution])

  useEffect(() => {
    if (selectedRunId) void loadResultSets(selectedRunId)
  }, [selectedRunId, loadResultSets])

  useEffect(() => {
    if (selectedResultSetId) void loadObservations(selectedResultSetId)
  }, [selectedResultSetId, loadObservations])

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
      await loadOrderData()
      await loadItemExecution(selectedItem)
      if (selectedRunId) await loadResultSets(selectedRunId)
      if (selectedResultSetId) await loadObservations(selectedResultSetId)
      await onOrderUpdated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed")
    } finally {
      setBusy(false)
    }
  }

  const acceptedSpecimens = itemSpecimens.filter((s) => s.status === "ACCEPTED" || s.status === "PROCESSING")
  const linkedSpecimenIds = new Set(itemSpecimens.map((s) => s.id))

  const handleOrganismSearch = async (compId: string, query: string) => {
    setOrgOpenCompId(compId)
    if (query.trim().length < 2) {
      setOrgSuggestions((prev) => ({ ...prev, [compId]: [] }))
      return
    }
    try {
      const res = await searchSnomedOrganisms(query.trim(), 12)
      setOrgSuggestions((prev) => ({ ...prev, [compId]: res.data?.results || [] }))
    } catch {
      setOrgSuggestions((prev) => ({ ...prev, [compId]: [] }))
    }
  }

  const getExistingValueString = (existing?: LabResult) => {
    if (!existing) return ""
    if (existing.numericValue != null) return String(existing.numericValue)
    if (existing.booleanValue != null) return String(existing.booleanValue)
    return existing.codedValue || existing.textValue || ""
  }

  const buildObservationPayload = (ec: LabExamComponent, rawVal: string, activeUnitId?: string) => {
    const def = compDef(ec.componentDefinitionId)
    const archetype = def?.defaultArchetype || "NUMERIC"
    const isNumeric = archetype === "NUMERIC" || archetype === "CALCULATED" || archetype === "RATIO"
    return {
      componentDefinitionId: ec.componentDefinitionId,
      numericValue: isNumeric ? Number(rawVal) : null,
      originalUnitId: isNumeric ? activeUnitId || null : null,
      textValue:
        archetype === "TEXT" || archetype === "NARRATIVE" || archetype === "ORGANISM" || archetype === "SUSCEPTIBILITY"
          ? rawVal
          : null,
      codedValue: archetype === "ENUM" || archetype === "QUALITATIVE" ? rawVal : null,
      booleanValue: archetype === "BOOLEAN" ? rawVal.toLowerCase() === "true" : null,
      resultSource: "MANUAL" as const,
    }
  }

  const pendingSaves = examComponents.filter((ec) => {
    const existing = observations.find((o) => o.componentDefinitionId === ec.componentDefinitionId)
    const draft = draftValues[ec.componentDefinitionId]
    const existingStr = getExistingValueString(existing)
    const unitChanged =
      existing != null &&
      selectedUnits[ec.componentDefinitionId] != null &&
      selectedUnits[ec.componentDefinitionId] !== (existing.originalUnitId || existing.normalizedUnitId)
    if (draft !== undefined) {
      return draft.trim().length > 0 && (draft !== existingStr || unitChanged)
    }
    return unitChanged && existingStr.trim().length > 0
  })

  const missingRequiredCount = examComponents.filter((ec) => {
    if (!ec.required) return false
    const existing = observations.find((o) => o.componentDefinitionId === ec.componentDefinitionId)
    return !existing
  }).length

  const configuredSpecimenIds = Array.from(
    new Set([
      ...(activeExamDefaultSpecimenId ? [activeExamDefaultSpecimenId] : []),
      ...activeExamConfigSpecimenIds,
      ...Object.values(examFieldDetails)
        .flatMap((f) => f.referenceRanges || [])
        .map((r) => r.specimenTypeId)
        .filter((id): id is string => Boolean(id)),
    ]),
  )
  const configuredSpecimenTypes =
    configuredSpecimenIds.length > 0
      ? specimenTypes.filter((st) => configuredSpecimenIds.includes(st.id))
      : specimenTypes
  const hasMultipleSpecimens = configuredSpecimenTypes.length > 1

  const resolveMatchedRange = (
    ranges: LabReferenceRange[] | undefined,
    snap: PatientContextSnapshot | undefined,
    specimenTypeId?: string | null,
  ): { lower_limit?: number | null; upper_limit?: number | null } | undefined => {
    if (!ranges || ranges.length === 0) return undefined
    const activeRanges = ranges.filter((r) => !r.status || r.status === "ACTIVE")
    const pool = activeRanges.length > 0 ? activeRanges : ranges
    const sex = String(snap?.sex || "ANY").toUpperCase()
    const isPregnant = Boolean(snap?.is_pregnant)
    const isFasting = Boolean(snap?.fasting)

    let ageDays: number | null = null
    if (snap?.date_of_birth) {
      const dob = new Date(snap.date_of_birth)
      if (!Number.isNaN(dob.getTime())) {
        ageDays = Math.max(0, Math.floor((Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24)))
      }
    }

    const scored = pool
      .map((r) => {
        if (r.specimenTypeId && specimenTypeId && r.specimenTypeId !== specimenTypeId) return null
        if (r.sexContext && r.sexContext !== "ANY" && sex !== "UNKNOWN" && r.sexContext !== sex) return null
        if (r.pregnancyContext === "PREGNANT" && !isPregnant) return null
        if (r.pregnancyContext === "NON_PREGNANT" && isPregnant) return null
        if (r.fastingContext === "FASTING" && !isFasting) return null
        if (r.fastingContext === "NON_FASTING" && isFasting) return null
        if (ageDays != null) {
          if (r.ageMinDays != null && ageDays < r.ageMinDays) return null
          if (r.ageMaxDays != null && ageDays > r.ageMaxDays) return null
        }
        let score = 0
        if (r.specimenTypeId && specimenTypeId && r.specimenTypeId === specimenTypeId) score += 2
        if (r.sexContext && r.sexContext !== "ANY") score += 2
        if (r.pregnancyContext && r.pregnancyContext !== "ANY") score += 2
        if (r.fastingContext && r.fastingContext !== "ANY") score += 2
        if (r.ageMinDays != null || r.ageMaxDays != null) score += 1
        return { r, score }
      })
      .filter((x): x is { r: LabReferenceRange; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score)

    const best = scored[0]?.r || pool[0]
    if (!best) return undefined
    return {
      lower_limit: best.lowerLimit,
      upper_limit: best.upperLimit,
    }
  }

  /**
   * Automatically ensures an accepted specimen, test run, and preliminary result set exist
   * when saving results directly from the answering form.
   */
  const ensureResultSetForItem = async (): Promise<string> => {
    if (selectedResultSet?.id && selectedResultSet.status === "PRELIMINARY") {
      return selectedResultSet.id
    }
    if (!selectedItem) {
      throw new Error("No laboratory examination selected")
    }

    // 1. Ensure an accepted specimen exists for this item
    let readySpecimens = itemSpecimens.filter(
      (s) => s.status === "ACCEPTED" || s.status === "PROCESSING",
    )
    if (readySpecimens.length === 0) {
      let candidate = itemSpecimens.find(
        (s) => s.status === "COLLECTED" || s.status === "RECEIVED",
      )
      if (!candidate) {
        const specTypeId =
          (configuredSpecimenTypes.some((s) => s.id === selectedSpecimenTypeId)
            ? selectedSpecimenTypeId
            : null) ||
          activeExamDefaultSpecimenId ||
          configuredSpecimenTypes[0]?.id ||
          specimenTypes[0]?.id
        if (!specTypeId) {
          throw new Error("No specimen type is configured in the lab catalogue")
        }
        const collected = await collectSpecimen({
          orderId: order.id,
          specimenTypeId: specTypeId,
          orderItemIds: [selectedItem.id],
        })
        candidate = collected.data
      }
      if (!candidate?.id) {
        throw new Error("Could not collect specimen for this examination")
      }
      if (candidate.status === "COLLECTED") {
        const rec = await receiveSpecimen(candidate.id)
        candidate = rec.data || candidate
      }
      if (candidate.status === "RECEIVED") {
        const acc = await acceptSpecimen(candidate.id)
        candidate = acc.data || candidate
      }
      readySpecimens = [candidate]
      setItemSpecimens((prev) => {
        const filtered = prev.filter((s) => s.id !== candidate!.id)
        return [...filtered, candidate!]
      })
    }

    // 2. Ensure a test run exists
    let runId = selectedRunId
    if (!runId) {
      const runRes = await startTestRun({
        orderItemId: selectedItem.id,
        specimens: readySpecimens.map((s, idx) => ({
          specimenId: s.id,
          sequenceNumber: idx + 1,
        })),
      })
      if (!runRes.data?.id) {
        throw new Error("Could not start test run")
      }
      runId = runRes.data.id
      setSelectedRunId(runId)
    }

    // 3. Ensure a preliminary result set exists
    let rsId = selectedResultSet?.id
    if (!rsId) {
      const rsRes = await createResultSet(runId, 1)
      if (!rsRes.data?.id) {
        throw new Error("Could not initialize result set")
      }
      rsId = rsRes.data.id
      setSelectedResultSetId(rsId)
    }
    return rsId
  }

  const buildBatchPayloads = () =>
    pendingSaves.map((ec) => {
      const existing = observations.find((o) => o.componentDefinitionId === ec.componentDefinitionId)
      const rawVal = draftValues[ec.componentDefinitionId] ?? getExistingValueString(existing)
      const fDetail = examFieldDetails[ec.componentDefinitionId]
      const activeUnitId =
        selectedUnits[ec.componentDefinitionId] ||
        fDetail?.allowedUnitIds?.[0] ||
        fDetail?.componentVersion.defaultUnitId ||
        undefined
      return buildObservationPayload(ec, rawVal.trim(), activeUnitId)
    })

  const saveAllPendingObservations = async (quiet = false) => {
    if (!selectedItem || pendingSaves.length === 0) return
    const payloads = buildBatchPayloads()
    const savedIds = pendingSaves.map((ec) => ec.componentDefinitionId)
    const rsId = await ensureResultSetForItem()
    const res = await recordObservationsBatch(rsId, payloads)
    if (res.data) {
      setObservations((prev) => {
        const byComp = new Map(prev.map((o) => [o.componentDefinitionId, o]))
        for (const item of res.data || []) {
          byComp.set(item.componentDefinitionId, item)
        }
        return Array.from(byComp.values())
      })
      void listCriticalNotifications({ orderId: order.id })
        .then((r) => setCriticalAlerts(r.data || []))
        .catch(() => {})
    }
    setDraftValues((prev) => {
      const next = { ...prev }
      for (const compId of savedIds) {
        delete next[compId]
      }
      return next
    })
    if (!quiet) {
      toast.success(`Saved ${payloads.length} ${payloads.length === 1 ? "result" : "results"}`)
    }
  }

  // Silent debounced autosave of all non-empty entries (no whole-page refresh, never marks complete)
  useEffect(() => {
    if (!selectedItem || isFormLocked || pendingSaves.length === 0 || busy) {
      return
    }
    const timer = setTimeout(() => {
      setAutoSaveState("saving")
      void saveAllPendingObservations(true)
        .then(() => {
          setAutoSaveState("saved")
        })
        .catch(() => {
          setAutoSaveState("idle")
        })
    }, 900)
    return () => clearTimeout(timer)
  }, [selectedItem?.id, isFormLocked, pendingSaves.length, draftValues, selectedUnits, busy])

  return (
    <div className="space-y-5">
      {/* Critical Result Alerts Banner (blocks release until acknowledged) */}
      {criticalAlerts.some((c) => c.status !== "ACKNOWLEDGED" && c.status !== "RESOLVED") && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <AlertTriangle className="h-4 w-4" />
            Unacknowledged Critical Finding(s) — Release Blocked Until Clinician Notification Is Logged
          </div>
          <div className="space-y-2">
            {criticalAlerts
              .filter((c) => c.status !== "ACKNOWLEDGED" && c.status !== "RESOLVED")
              .map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-background px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-destructive">{alert.severity}</span>
                    <span className="text-muted-foreground ml-2">
                      Detected {new Date(alert.detectedAt).toLocaleString()}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    disabled={busy}
                    onClick={() => {
                      setAckAlert(alert)
                      setAckNotifiedTo("")
                      setAckChannel("PHONE")
                    }}
                  >
                    Log Notification & Acknowledge
                  </Button>
                </div>
              ))}
          </div>
        </div>
      )}

      {order.clinicalInformation && order.clinicalInformation.trim() && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 flex items-start gap-2.5 text-xs">
          <FileEdit className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="font-semibold text-amber-800 dark:text-amber-300">
              Clinician Order Notes ({order.orderNumber})
            </div>
            <p className="text-foreground/90 whitespace-pre-wrap break-words">
              {order.clinicalInformation}
            </p>
          </div>
        </div>
      )}

      {/* Fluid Lab Workspace: Collapsible Exam Sidebar on Desktop, Compact Switcher on Mobile */}
      <div
        className={`grid grid-cols-1 gap-3 sm:gap-4 items-start ${
          sidebarCollapsed
            ? ""
            : "lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[290px_minmax(0,1fr)]"
        }`}
      >
        {!sidebarCollapsed && (
          <div className="hidden lg:block rounded-2xl border border-border bg-card p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Requested Examinations ({order.items.length})</h3>
              {canReleaseAll && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await releaseAllOrderResults(order.id)
                      const count = res.data?.length ?? 0
                      toast.success(
                        `Released ${count} result${count === 1 ? "" : "s"} & notified clinician`
                      )
                    })
                  }
                >
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                  Release All & Notify Clinician
                </Button>
              )}
            </div>
            <div className="space-y-2">
            {order.items.map((item) => {
              const isSelected = item.id === selectedItemId
              const requiresBilling = itemRequiresBilling(item)
              const isBilled = item.billingStatus === "BILLED"
              const isOverridden = requiresBilling && item.billingStatus === "WAIVED"
              const isBillingBlocked = requiresBilling && !isBilled && !isOverridden
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedItemId(item.id)}
                  className={`rounded-xl border p-3 cursor-pointer transition ${
                    isSelected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{examName(item.examinationId)}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {!requiresBilling ? (
                        <span
                          className="inline-flex items-center justify-center text-emerald-600/80"
                          title="No billing required"
                          aria-label="No billing required"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </span>
                      ) : isBilled ? (
                        <span
                          className="relative inline-flex items-center justify-center"
                          title="Billed"
                          aria-label="Billed"
                        >
                          <ReceiptText className="h-4 w-4 text-emerald-600" />
                          <Check className="h-2.5 w-2.5 text-white bg-emerald-600 rounded-full p-[1px] absolute -top-1 -right-1 stroke-[3]" />
                        </span>
                      ) : isOverridden ? (
                        <span
                          className="inline-flex items-center justify-center text-amber-500"
                          title={`Billing overridden: ${item.billingOverrideReason || "Approved"}`}
                          aria-label="Billing overridden"
                        >
                          <ShieldAlert className="h-4 w-4" />
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center justify-center text-rose-500"
                          title="Not billed — override with a reason to record results"
                          aria-label="Not billed"
                        >
                          <ReceiptText className="h-4 w-4" />
                        </span>
                      )}
                      {item.status !== "CANCELLED" && (
                        <Badge variant="outline" className="text-[10px]">
                          {item.status}
                        </Badge>
                      )}
                      {item.status === "CANCELLED" && (
                        <Badge variant="destructive" className="text-[10px]">
                          Not Done
                        </Badge>
                      )}
                    </div>
                  </div>
                  {isBillingBlocked && canManage && (
                    <div className="mt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation()
                          setBillingOverrideItem(item)
                          setBillingOverrideReason("")
                        }}
                      >
                        <ShieldAlert className="h-3 w-3 mr-1" /> Override Billing Gate
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
            </div>
          </div>
        )}

        {/* Right: Immediate Answering Form for Selected Examination */}
        <div className="min-w-0 space-y-3 sm:space-y-4">
          {/* Mobile / Tablet Compact Exam Switcher (no stacked list on top) */}
          {order.items.length > 0 && (
            <div className="lg:hidden sticky top-14 z-20 rounded-xl border border-border bg-card/95 backdrop-blur-md p-2 shadow-sm flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 shrink-0"
                disabled={selectedItemIndex <= 0}
                onClick={() => {
                  const prevItem = order.items[selectedItemIndex - 1]
                  if (prevItem) setSelectedItemId(prevItem.id)
                }}
                title="Previous examination"
                aria-label="Previous examination"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Select value={selectedItemId} onValueChange={setSelectedItemId}>
                <SelectTrigger size="sm" className="h-8 flex-1 min-w-0 rounded-lg text-xs font-medium">
                  <SelectValue placeholder="Select examination…" />
                </SelectTrigger>
                <SelectContent>
                  {order.items.map((item, idx) => (
                    <SelectItem key={item.id} value={item.id} className="text-xs">
                      {idx + 1}/{order.items.length} • {examName(item.examinationId)} ({item.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 shrink-0"
                disabled={selectedItemIndex < 0 || selectedItemIndex >= order.items.length - 1}
                onClick={() => {
                  const nextItem = order.items[selectedItemIndex + 1]
                  if (nextItem) setSelectedItemId(nextItem.id)
                }}
                title="Next examination"
                aria-label="Next examination"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              {canReleaseAll && (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 px-2.5 text-xs shrink-0"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await releaseAllOrderResults(order.id)
                      const count = res.data?.length ?? 0
                      toast.success(
                        `Released ${count} result${count === 1 ? "" : "s"} & notified clinician`
                      )
                    })
                  }
                >
                  <Send className="h-3.5 w-3.5 mr-1" /> Release All
                </Button>
              )}
            </div>
          )}

          {selectedItem && (
            <div className="rounded-2xl border border-border bg-card p-3 sm:p-4 space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="hidden lg:inline-flex h-7 w-7 p-0 shrink-0"
                    onClick={() => setSidebarCollapsed((c) => !c)}
                    title={sidebarCollapsed ? "Show examination list" : "Expand answering sheet"}
                    aria-label={sidebarCollapsed ? "Show examination list" : "Expand answering sheet"}
                  >
                    {sidebarCollapsed ? (
                      <PanelLeftOpen className="h-4 w-4" />
                    ) : (
                      <PanelLeftClose className="h-4 w-4" />
                    )}
                  </Button>
                  <h3 className="text-sm font-semibold truncate">
                    {examName(selectedItem.examinationId)}
                  </h3>
                  {selectedResultSet && (
                    <Badge variant="secondary" className="text-[10px]">
                      {selectedResultSet.status}
                    </Badge>
                  )}
                  {autoSaveState === "saving" && (
                    <span className="text-[11px] text-muted-foreground">Autosaving…</span>
                  )}
                  {autoSaveState === "saved" && pendingSaves.length === 0 && (
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">Autosaved</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hasMultipleSpecimens && (
                    <Select
                      disabled={isFormLocked}
                      value={selectedSpecimenTypeId || undefined}
                      onValueChange={setSelectedSpecimenTypeId}
                    >
                      <SelectTrigger size="sm" className="h-7 rounded-lg text-xs w-44">
                        <SelectValue placeholder="Select specimen…" />
                      </SelectTrigger>
                      <SelectContent>
                        {configuredSpecimenTypes.map((st) => (
                          <SelectItem key={st.id} value={st.id} className="text-xs">
                            {st.name} ({st.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    onClick={() => setShowSpecimens((v) => !v)}
                  >
                    <TestTube2 className="h-3.5 w-3.5 text-sky-600" />
                    <span>
                      {configuredSpecimenTypes.length === 1
                        ? configuredSpecimenTypes[0].name
                        : `Specimens (${itemSpecimens.filter((s) => s.status !== "REJECTED").length})`}
                    </span>
                  </Button>
                  {selectedItem.status !== "VERIFIED" &&
                    selectedItem.status !== "RELEASED" &&
                    selectedItem.status !== "CANCELLED" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1 text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10"
                        disabled={busy}
                        onClick={() => {
                          setCancelItemTarget(selectedItem)
                          setCancelItemReason("")
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Not Done</span>
                      </Button>
                    )}
                </div>
              </div>

              {isSelectedCancelled && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-center gap-2">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Marked as Not Done
                    {selectedItem.cancellationReason ? `: ${selectedItem.cancellationReason}` : "."}
                  </span>
                </div>
              )}

              {/* Optional Collapsible Specimen Management (only lists this exam's configured specimen types) */}
              {showSpecimens && (
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-3">
                  {hasMultipleSpecimens ? (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedSpecimenTypeId}
                        onChange={(e) => setSelectedSpecimenTypeId(e.target.value)}
                        className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Select specimen type…</option>
                        {configuredSpecimenTypes.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name} ({st.code})
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        disabled={busy || !selectedSpecimenTypeId || !selectedItemId}
                        onClick={() =>
                          runAction(async () => {
                            await collectSpecimen({
                              orderId: order.id,
                              specimenTypeId: selectedSpecimenTypeId,
                              orderItemIds: [selectedItemId],
                            })
                            toast.success("Specimen collected & accessioned")
                          })
                        }
                      >
                        Collect
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Default specimen:{" "}
                        <span className="font-medium text-foreground">
                          {configuredSpecimenTypes[0]?.name || "Default"}
                        </span>
                      </span>
                      {itemSpecimens.filter((s) => s.status !== "REJECTED").length === 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={busy || !selectedSpecimenTypeId || !selectedItemId}
                          onClick={() =>
                            runAction(async () => {
                              await collectSpecimen({
                                orderId: order.id,
                                specimenTypeId: selectedSpecimenTypeId,
                                orderItemIds: [selectedItemId],
                              })
                              toast.success("Specimen collected & accessioned")
                            })
                          }
                        >
                          Collect Default
                        </Button>
                      )}
                    </div>
                  )}

                  {itemSpecimens.filter((s) => s.status !== "REJECTED").length > 0 && (
                    <div className="space-y-2">
                      {itemSpecimens
                        .filter((s) => s.status !== "REJECTED")
                        .map((spec) => (
                        <div key={spec.id} className="rounded-lg border border-border bg-background p-2.5 text-xs space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold truncate">{spec.accessionNumber}</span>
                            <Badge variant={spec.status === "REJECTED" ? "destructive" : "secondary"}>{spec.status}</Badge>
                          </div>
                          {spec.rejectionReason && (
                            <p className="text-destructive">Rejected: {spec.rejectionReason}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {spec.status === "COLLECTED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                disabled={busy}
                                onClick={() =>
                                  runAction(async () => {
                                    await receiveSpecimen(spec.id)
                                    toast.success("Specimen received in lab")
                                  })
                                }
                              >
                                Receive
                              </Button>
                            )}
                            {spec.status === "RECEIVED" && (
                              <Button
                                size="sm"
                                className="h-7 text-xs"
                                disabled={busy}
                                onClick={() =>
                                  runAction(async () => {
                                    await acceptSpecimen(spec.id)
                                    toast.success("Specimen accepted")
                                  })
                                }
                              >
                                Accept
                              </Button>
                            )}
                            {spec.status !== "REJECTED" && spec.status !== "COMPLETED" && (
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-7 text-xs"
                                disabled={busy}
                                onClick={() => {
                                  setRejectSpecimenTarget(spec)
                                  setRejectSpecimenReason("")
                                }}
                              >
                                Reject
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {runs.length > 0 && resultSets.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Revisions:</span>
                  {resultSets.map((rs) => (
                    <Button
                      key={rs.id}
                      size="sm"
                      variant={rs.id === selectedResultSetId ? "default" : "outline"}
                      className="h-7 text-xs"
                      onClick={() => setSelectedResultSetId(rs.id)}
                    >
                      R{rs.readingNumber}.v{rs.revisionNumber} ({rs.status})
                    </Button>
                  ))}
                </div>
              )}

              {isSelectedBillingBlocked && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      Not billed yet. Result entry is locked unless billing is completed or overridden with a reason.
                    </span>
                  </div>
                  {canManage && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs shrink-0"
                      disabled={busy}
                      onClick={() => {
                        setBillingOverrideItem(selectedItem)
                        setBillingOverrideReason("")
                      }}
                    >
                      <ShieldAlert className="h-3.5 w-3.5 mr-1" /> Override with Reason
                    </Button>
                  )}
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-border/60">
                <div className="space-y-2">
                  {examComponents.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No components configured for this examination yet. Configure them in Admin → Laboratory.
                    </p>
                  ) : (
                    examComponents.map((ec) => {
                      const def = compDef(ec.componentDefinitionId)
                      const existing = observations.find((o) => o.componentDefinitionId === ec.componentDefinitionId)
                      const archetype = def?.defaultArchetype || "NUMERIC"
                      const val = draftValues[ec.componentDefinitionId] ?? getExistingValueString(existing)
                      const fDetail = examFieldDetails[ec.componentDefinitionId]
                      const snap =
                        (existing?.referenceRangeSnapshot as { lower_limit?: number | null; upper_limit?: number | null } | undefined) ||
                        resolveMatchedRange(
                          fDetail?.referenceRanges,
                          order.patientContextSnapshot,
                          selectedSpecimenTypeId,
                        )
                      const fieldOptions = fDetail?.options || []
                      const allowedUnits = (
                        fDetail?.allowedUnitIds?.length
                          ? fDetail.allowedUnitIds
                          : fDetail?.componentVersion.defaultUnitId
                            ? [fDetail.componentVersion.defaultUnitId]
                            : []
                      )
                        .map((uid) => units.find((u) => u.id === uid))
                        .filter(Boolean) as LabUnit[]
                      const activeUnitId = selectedUnits[ec.componentDefinitionId] || allowedUnits[0]?.id
                      const isNumeric = archetype === "NUMERIC" || archetype === "CALCULATED" || archetype === "RATIO"
                      const isDirty = pendingSaves.some((p) => p.id === ec.id)
                      const isLocked = isFormLocked

                    return (
                      <div
                        key={ec.id}
                        className={`flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3 rounded-xl border p-2.5 sm:p-3 text-xs transition ${
                          isDirty ? "border-primary/50 bg-primary/[0.03]" : "border-border/70"
                        }`}
                      >
                        <div className="sm:w-[36%] md:w-[32%] shrink-0 min-w-0">
                          <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                            <span className="break-words">{def?.name || ec.componentDefinitionId.slice(0, 8)}</span>
                            {ec.required && <span className="text-destructive" title="Required">*</span>}
                            {isDirty && (
                              <span
                                className="h-2 w-2 rounded-full bg-blue-500 shrink-0"
                                title="Unsaved changes"
                                aria-label="Unsaved changes"
                              />
                            )}
                          </div>
                          <div className="text-muted-foreground text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                            <span className="hidden sm:inline">{def?.code} • {archetype}</span>
                            {snap && (snap.lower_limit != null || snap.upper_limit != null) && (
                              <span>
                                <span className="hidden sm:inline">• </span>
                                Ref: {snap.lower_limit ?? "—"} – {snap.upper_limit ?? "—"}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-center gap-2">
                          {(() => {
                            if ((archetype === "QUALITATIVE" || archetype === "ENUM") && fieldOptions.length > 0) {
                              return (
                                <Select
                                  disabled={isLocked}
                                  value={val || undefined}
                                  onValueChange={(v) =>
                                    setDraftValues((prev) => ({
                                      ...prev,
                                      [ec.componentDefinitionId]: v,
                                    }))
                                  }
                                >
                                  <SelectTrigger size="sm" className="h-8 flex-1 rounded-lg text-xs">
                                    <SelectValue placeholder="Select result…" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {fieldOptions.map((o) => (
                                      <SelectItem key={o.id} value={o.code} className="text-xs">
                                        {o.displayName}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )
                            }

                            if (archetype === "BOOLEAN") {
                              return (
                                <Select
                                  disabled={isLocked}
                                  value={val || undefined}
                                  onValueChange={(v) =>
                                    setDraftValues((prev) => ({
                                      ...prev,
                                      [ec.componentDefinitionId]: v,
                                    }))
                                  }
                                >
                                  <SelectTrigger size="sm" className="h-8 flex-1 rounded-lg text-xs">
                                    <SelectValue placeholder="Select Yes / No…" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="true" className="text-xs">Yes / Positive</SelectItem>
                                    <SelectItem value="false" className="text-xs">No / Negative</SelectItem>
                                  </SelectContent>
                                </Select>
                              )
                            }

                            if (archetype === "ORGANISM") {
                              const hits = orgSuggestions[ec.componentDefinitionId] || []
                              const showDrop = orgOpenCompId === ec.componentDefinitionId && hits.length > 0
                              return (
                                <div className="relative flex-1">
                                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                                  <input
                                    disabled={isLocked}
                                    type="text"
                                    value={val}
                                    onChange={(e) => {
                                      const next = e.target.value
                                      setDraftValues((prev) => ({
                                        ...prev,
                                        [ec.componentDefinitionId]: next,
                                      }))
                                      void handleOrganismSearch(ec.componentDefinitionId, next)
                                    }}
                                    onFocus={() => {
                                      if (hits.length > 0) setOrgOpenCompId(ec.componentDefinitionId)
                                    }}
                                    onBlur={() => {
                                      setTimeout(() => setOrgOpenCompId((cur) => (cur === ec.componentDefinitionId ? null : cur)), 180)
                                    }}
                                    placeholder="Search SNOMED CT organism (e.g. E. coli)…"
                                    className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-2.5 text-xs"
                                  />
                                  {showDrop && (
                                    <div className="absolute z-30 mt-1 w-full max-h-56 overflow-y-auto rounded-lg border border-border bg-popover shadow-lg py-1">
                                      {hits.map((s) => (
                                        <button
                                          key={s.id}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault()
                                            setDraftValues((prev) => ({
                                              ...prev,
                                              [ec.componentDefinitionId]: `${s.preferred} (${s.id})`,
                                            }))
                                            setOrgOpenCompId(null)
                                          }}
                                          className="w-full px-2.5 py-1.5 text-left hover:bg-muted/60 flex items-center justify-between gap-2 text-xs"
                                        >
                                          <span className="truncate font-medium">{s.preferred}</span>
                                          <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                                            {s.id}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )
                            }

                            if (archetype === "NARRATIVE") {
                              return (
                                <textarea
                                  disabled={isLocked}
                                  rows={2}
                                  value={val}
                                  onChange={(e) =>
                                    setDraftValues((prev) => ({
                                      ...prev,
                                      [ec.componentDefinitionId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Enter narrative findings…"
                                  className="w-full flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs resize-y"
                                />
                              )
                            }

                            if (!isNumeric) {
                              return (
                                <textarea
                                  disabled={isLocked}
                                  rows={1}
                                  value={val}
                                  onChange={(e) =>
                                    setDraftValues((prev) => ({
                                      ...prev,
                                      [ec.componentDefinitionId]: e.target.value,
                                    }))
                                  }
                                  placeholder={`Enter ${archetype.toLowerCase()} value`}
                                  className="min-h-[36px] sm:min-h-[34px] w-full flex-1 min-w-[140px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs resize-y"
                                />
                              )
                            }

                            return (
                              <>
                                <div className="relative flex-1 min-w-[110px]">
                                  <input
                                    disabled={isLocked}
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    value={val}
                                    onChange={(e) =>
                                      setDraftValues((prev) => ({
                                        ...prev,
                                        [ec.componentDefinitionId]: e.target.value,
                                      }))
                                    }
                                    placeholder={`Enter ${archetype.toLowerCase()} value`}
                                    className={`h-9 sm:h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs ${
                                      allowedUnits.length === 1 ? "pr-14" : ""
                                    }`}
                                  />
                                  {allowedUnits.length === 1 && (
                                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground">
                                      {allowedUnits[0].displayName}
                                    </span>
                                  )}
                                </div>
                                {allowedUnits.length > 1 && (
                                  <div className="w-24 sm:w-28 shrink-0">
                                    <Select
                                      disabled={isLocked}
                                      value={activeUnitId || undefined}
                                      onValueChange={(uid) =>
                                        setSelectedUnits((prev) => ({ ...prev, [ec.componentDefinitionId]: uid }))
                                      }
                                    >
                                      <SelectTrigger size="sm" className="h-9 sm:h-8 w-full rounded-lg text-xs font-mono">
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
                              </>
                            )
                          })()}
                          {(existing?.abnormalFlag || (existing && existing.criticalFlag !== "NONE")) && (
                            <div className="flex items-center gap-1 shrink-0">
                              {existing?.abnormalFlag && (
                                <Badge
                                  variant={existing.abnormalFlag === "NORMAL" ? "secondary" : "destructive"}
                                  className="text-[10px]"
                                >
                                  {existing.abnormalFlag}
                                </Badge>
                              )}
                              {existing && existing.criticalFlag !== "NONE" && (
                                <Badge variant="destructive" className="text-[10px] gap-1">
                                  <AlertTriangle className="h-3 w-3" /> {existing.criticalFlag}
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Batch Save + Verify / Release / Amend Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="text-[11px] text-muted-foreground">
                  {!isFormLocked && missingRequiredCount > 0 && (
                    <span className="text-amber-600 dark:text-amber-400">
                      {missingRequiredCount} required {missingRequiredCount === 1 ? "field" : "fields"} still unsaved before verification.
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {!isFormLocked && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || (!selectedResultSet && pendingSaves.length === 0)}
                      onClick={() =>
                        runAction(async () => {
                          const rsId = await ensureResultSetForItem()
                          if (pendingSaves.length > 0) {
                            await recordObservationsBatch(rsId, buildBatchPayloads())
                            setDraftValues({})
                          }
                          await verifyResultSet(rsId)
                          toast.success("Result set verified")
                        })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Verify Result Set
                    </Button>
                  )}

                  {selectedResultSet?.status === "VERIFIED" && canManage && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await releaseResultSet(selectedResultSet.id)
                          toast.success("Result set released & synced to NexxClinic")
                        })
                      }
                    >
                      <Send className="h-3.5 w-3.5 mr-1" /> Release & Notify Clinician
                    </Button>
                  )}

                  {selectedResultSet?.status === "RELEASED" && canManage && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setAmendReason("")
                        setAmendDialogOpen(true)
                      }}
                    >
                      <FileEdit className="h-3.5 w-3.5 mr-1" /> Create Amendment
                    </Button>
                  )}
                </div>
              </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Critical Alert Acknowledgement Dialog */}
      <Dialog open={ackAlert != null} onOpenChange={(open) => !open && setAckAlert(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" /> Acknowledge Critical Finding
            </DialogTitle>
            <DialogDescription>
              Log the clinician notification details to unblock result release for this critical finding.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">Clinician / Recipient Notified</label>
              <input
                type="text"
                value={ackNotifiedTo}
                onChange={(e) => setAckNotifiedTo(e.target.value)}
                placeholder="e.g. Dr. Uwimana (+250 788 000 000)"
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Notification Channel</label>
              <Select value={ackChannel} onValueChange={setAckChannel}>
                <SelectTrigger size="sm" className="h-9 w-full rounded-lg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PHONE" className="text-xs">Phone Call</SelectItem>
                  <SelectItem value="IN_PERSON" className="text-xs">In Person</SelectItem>
                  <SelectItem value="SMS" className="text-xs">SMS / Message</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setAckAlert(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !ackNotifiedTo.trim() || !ackAlert}
              onClick={() => {
                if (!ackAlert || !ackNotifiedTo.trim()) return
                const targetId = ackAlert.id
                const notifiedTo = ackNotifiedTo.trim()
                const notificationChannel = ackChannel
                setAckAlert(null)
                void runAction(async () => {
                  await acknowledgeCriticalNotification(targetId, { notifiedTo, notificationChannel })
                  toast.success("Critical alert acknowledged")
                })
              }}
            >
              Confirm Notification
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Emergency Billing Override Dialog */}
      <Dialog open={billingOverrideItem != null} onOpenChange={(open) => !open && setBillingOverrideItem(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" /> Override Billing Gate
            </DialogTitle>
            <DialogDescription>
              Provide an audited clinical reason (e.g. STAT / Emergency) to waive the billing gate for{" "}
              <span className="font-medium text-foreground">
                {billingOverrideItem ? examName(billingOverrideItem.examinationId) : "this examination"}
              </span>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <label className="text-xs font-medium">Override Reason</label>
            <textarea
              rows={3}
              value={billingOverrideReason}
              onChange={(e) => setBillingOverrideReason(e.target.value)}
              placeholder="e.g. Emergency ICU admission — billing cleared post-stabilization"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setBillingOverrideItem(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={busy || !billingOverrideReason.trim() || !billingOverrideItem}
              onClick={() => {
                if (!billingOverrideItem || !billingOverrideReason.trim()) return
                const targetId = billingOverrideItem.id
                const reason = billingOverrideReason.trim()
                setBillingOverrideItem(null)
                void runAction(async () => {
                  await overrideItemBilling(targetId, reason)
                  toast.success("Billing gate overridden")
                })
              }}
            >
              Approve Override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark Exam Not Done / Reject Request Dialog */}
      <Dialog open={cancelItemTarget != null} onOpenChange={(open) => !open && setCancelItemTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <XCircle className="h-4 w-4" /> Mark Request as Not Done
            </DialogTitle>
            <DialogDescription>
              Provide a reason why{" "}
              <span className="font-medium text-foreground">
                {cancelItemTarget ? examName(cancelItemTarget.examinationId) : "this examination"}
              </span>{" "}
              was not performed. Unbilled billing items for this test will be removed.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <label className="text-xs font-medium">Reason</label>
            <textarea
              rows={3}
              value={cancelItemReason}
              onChange={(e) => setCancelItemReason(e.target.value)}
              placeholder="e.g. Patient left before sample collection, test no longer indicated, reagent unavailable"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setCancelItemTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !cancelItemReason.trim() || !cancelItemTarget}
              onClick={() => {
                if (!cancelItemTarget || !cancelItemReason.trim()) return
                const targetItem = cancelItemTarget
                const reason = cancelItemReason.trim()
                setCancelItemTarget(null)
                void runAction(async () => {
                  await cancelLabOrderItem(targetItem.id, reason)
                  if (onExamRejected) {
                    await onExamRejected(targetItem.examinationId)
                  }
                  toast.info("Request marked as not done")
                })
              }}
            >
              Confirm Not Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Specimen Rejection Dialog (replaces browser prompt) */}
      <Dialog open={rejectSpecimenTarget != null} onOpenChange={(open) => !open && setRejectSpecimenTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" /> Reject Specimen
            </DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting specimen{" "}
              <span className="font-mono font-medium text-foreground">
                {rejectSpecimenTarget?.accessionNumber}
              </span>. Any unbilled exam products linked to this test will be removed.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <label className="text-xs font-medium">Rejection Reason</label>
            <textarea
              rows={3}
              value={rejectSpecimenReason}
              onChange={(e) => setRejectSpecimenReason(e.target.value)}
              placeholder="e.g. Hemolyzed sample, insufficient volume, mislabeled container"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setRejectSpecimenTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !rejectSpecimenReason.trim() || !rejectSpecimenTarget}
              onClick={() => {
                if (!rejectSpecimenTarget || !rejectSpecimenReason.trim()) return
                const specId = rejectSpecimenTarget.id
                const reason = rejectSpecimenReason.trim()
                setRejectSpecimenTarget(null)
                void runAction(async () => {
                  await rejectSpecimen(specId, reason)
                  if (selectedItem?.examinationId && onExamRejected) {
                    await onExamRejected(selectedItem.examinationId)
                  }
                  toast.info("Specimen rejected & unbilled exam products removed")
                })
              }}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Result Amendment Reason Dialog */}
      <Dialog open={amendDialogOpen} onOpenChange={setAmendDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileEdit className="h-4 w-4" /> Create Result Amendment
            </DialogTitle>
            <DialogDescription>
              Released results are immutable. Enter the mandatory amendment reason to open a new revision.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <label className="text-xs font-medium">Amendment Reason</label>
            <textarea
              rows={3}
              value={amendReason}
              onChange={(e) => setAmendReason(e.target.value)}
              placeholder="e.g. Corrected transcription typo after analyzer printout review"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setAmendDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={busy || !amendReason.trim() || !selectedResultSet}
              onClick={() => {
                if (!selectedResultSet || !amendReason.trim()) return
                const rsId = selectedResultSet.id
                const reason = amendReason.trim()
                setAmendDialogOpen(false)
                void runAction(async () => {
                  const amended = await amendResultSet(rsId, reason)
                  if (amended.data?.id) setSelectedResultSetId(amended.data.id)
                  toast.info("Created new pending amendment revision")
                })
              }}
            >
              Create Revision
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
