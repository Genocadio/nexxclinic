"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "react-toastify"
import {
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  Plus,
  Search,
  Trash2,
  Package,
  X,
  MessageSquare,
  RefreshCw,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAuth } from "@/lib/auth-context"
import { useVisit } from "@/hooks/auth-hooks"
import { useDepartments } from "@/hooks/departments/hooks"
import { useProductSearch } from "@/hooks/products/hooks"
import {
  useAddChildVisitDepartment,
  useAddProductToVisitDepartment,
  useRemoveActionFromVisitDepartment,
  useRemoveLabExamProducts,
} from "@/hooks/visits/department-mutations"
import { useAddVisitDepartmentNote, useVisitDepartmentNotes } from "@/hooks/visits/hooks"
import { flattenVisitDepartments } from "@/lib/visit-product-utils"
import {
  type LabOrder,
  type LabOrderItem,
  type LabExamination,
  type LabComponentDefinition,
  type LabUnit,
  type LabResultSet,
  type LabResult,
  listLabOrdersByVisit,
  listExaminations,
  listComponents,
  listUnits,
  listTestRuns,
  listResultSets,
  listObservations,
  createLabOrder,
  deleteLabOrderItem,
} from "@/lib/medlab-client"

export interface OrdersListenerConfig {
  scope: "all" | "single" | "selected"
  departmentIds: string[]
  allowAdd: boolean
  allowRemove: boolean
  showPending: boolean
  showResults: boolean
  showCancelled: boolean
  liveUpdates: boolean
}

export function parseOrdersListenerConfig(options?: string[] | string | null): OrdersListenerConfig {
  const tokens = Array.isArray(options)
    ? options
    : typeof options === "string"
      ? options.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
      : []

  const map = new Map<string, string>()
  for (const token of tokens) {
    const idx = token.indexOf(":")
    if (idx > 0) {
      map.set(token.slice(0, idx).trim(), token.slice(idx + 1).trim())
    }
  }

  const rawScope = (map.get("scope") || "all").toLowerCase()
  const scope: "all" | "single" | "selected" =
    rawScope === "single" || rawScope === "selected" ? rawScope : "all"
  const rawDeptIds = map.get("deptIds") || ""
  const departmentIds = rawDeptIds
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean)

  return {
    scope,
    departmentIds,
    allowAdd: map.get("allowAdd")?.toLowerCase() !== "false",
    allowRemove: map.get("allowRemove")?.toLowerCase() !== "false",
    showPending: map.get("showPending")?.toLowerCase() !== "false",
    showResults: map.get("showResults")?.toLowerCase() !== "false",
    showCancelled: map.get("showCancelled")?.toLowerCase() !== "false",
    liveUpdates: map.get("liveUpdates")?.toLowerCase() !== "false",
  }
}

export function serializeOrdersListenerConfig(cfg: Partial<OrdersListenerConfig>): string {
  return [
    `scope:${cfg.scope || "all"}`,
    `deptIds:${(cfg.departmentIds || []).join("|")}`,
    `allowAdd:${cfg.allowAdd !== false}`,
    `allowRemove:${cfg.allowRemove !== false}`,
    `showPending:${cfg.showPending !== false}`,
    `showResults:${cfg.showResults !== false}`,
    `showCancelled:${cfg.showCancelled !== false}`,
    `liveUpdates:${cfg.liveUpdates !== false}`,
  ].join("\n")
}

interface ItemResultDetails {
  resultSet: LabResultSet
  observations: LabResult[]
}

interface OrdersListenerFieldProps {
  visitId?: string
  visitDepartmentId?: string
  readOnly?: boolean
  options?: string[]
  label?: string
}

export function OrdersListenerField({
  visitId,
  visitDepartmentId,
  readOnly = false,
  options,
  label,
}: OrdersListenerFieldProps) {
  const config = parseOrdersListenerConfig(options)
  const { doctor } = useAuth()
  const { visit, refetch: refetchVisit } = useVisit(visitId || "")
  const { departments } = useDepartments({
    input: { supportRequests: true, size: 100 },
    skip: !visitId,
  })
  const { addChildVisitDepartment } = useAddChildVisitDepartment()
  const { addProduct } = useAddProductToVisitDepartment()
  const { removeAction } = useRemoveActionFromVisitDepartment()
  const { removeLabExamProducts } = useRemoveLabExamProducts()
  const { addVisitDepartmentNote } = useAddVisitDepartmentNote()
  const { notes: visitNotes, refetch: refetchNotes } = useVisitDepartmentNotes(visitId || "", null)

  const [orders, setOrders] = useState<LabOrder[]>([])
  const [examinations, setExaminations] = useState<LabExamination[]>([])
  const [components, setComponents] = useState<LabComponentDefinition[]>([])
  const [units, setUnits] = useState<LabUnit[]>([])
  const [itemResults, setItemResults] = useState<Record<string, ItemResultDetails>>({})
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const [highlighted, setHighlighted] = useState(false)

  // Add order composer state
  const [composerOpen, setComposerOpen] = useState(false)
  const [selectedDeptId, setSelectedDeptId] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedExams, setSelectedExams] = useState<LabExamination[]>([])
  const [selectedProducts, setSelectedProducts] = useState<Array<{ id: string; name: string; quantity: number }>>([])
  const [notes, setNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)

  // Removal state
  const [removingId, setRemovingId] = useState<string | null>(null)

  const { products: searchedProducts, loading: searchingProducts } = useProductSearch(searchQuery, {
    size: 15,
  })

  const supportDepartments = useMemo(
    () => (departments || []).filter((d) => d.supportRequests),
    [departments],
  )

  const configuredDepartments = useMemo(() => {
    if (config.scope === "all" || config.departmentIds.length === 0) {
      return supportDepartments
    }
    const allowed = new Set(config.departmentIds)
    return supportDepartments.filter((d) => allowed.has(String(d.id)))
  }, [supportDepartments, config.scope, config.departmentIds])

  const includesLab = useMemo(
    () =>
      configuredDepartments.length === 0
        ? config.scope === "all"
        : configuredDepartments.some(
            (d) =>
              String(d.kind || "").toUpperCase() === "LABORATORY" ||
              /\blab(oratory)?\b/i.test(d.name || ""),
          ),
    [configuredDepartments, config.scope],
  )

  const activeTargetDept = useMemo(() => {
    if (configuredDepartments.length === 1) return configuredDepartments[0]
    return configuredDepartments.find((d) => String(d.id) === selectedDeptId) || null
  }, [configuredDepartments, selectedDeptId])

  const isTargetDeptLab = Boolean(
    activeTargetDept &&
      (String(activeTargetDept.kind || "").toUpperCase() === "LABORATORY" ||
        /\blab(oratory)?\b/i.test(activeTargetDept.name || "")),
  )

  const loadOrdersAndResults = useCallback(async () => {
    if (!visitId) return
    setLoading(true)
    try {
      const [ordersRes, examsRes, compsRes, unitsRes] = await Promise.all([
        includesLab
          ? listLabOrdersByVisit(visitId).catch(() => ({ data: [] as LabOrder[] }))
          : Promise.resolve({ data: [] as LabOrder[] }),
        listExaminations().catch(() => ({ data: [] as LabExamination[] })),
        listComponents().catch(() => ({ data: [] as LabComponentDefinition[] })),
        listUnits().catch(() => ({ data: [] as LabUnit[] })),
      ])

      const loadedOrders = ordersRes.data || []
      setOrders(loadedOrders)
      setExaminations(examsRes.data || [])
      setComponents(compsRes.data || [])
      setUnits(unitsRes.data || [])

      if (!config.showResults || !includesLab) {
        setItemResults({})
        return
      }

      const releasedItems = loadedOrders
        .flatMap((o) => o.items || [])
        .filter((it) => it.status === "RELEASED")

      const resultEntries: Record<string, ItemResultDetails> = {}
      await Promise.all(
        releasedItems.map(async (item) => {
          try {
            const runsRes = await listTestRuns(item.id)
            const runs = runsRes.data || []
            for (let r = runs.length - 1; r >= 0; r--) {
              const rsRes = await listResultSets(runs[r].id)
              const releasedSet = (rsRes.data || [])
                .filter((rs) => rs.status === "RELEASED")
                .sort((a, b) => b.revisionNumber - a.revisionNumber)[0]
              if (releasedSet) {
                const obsRes = await listObservations(releasedSet.id)
                resultEntries[item.id] = {
                  resultSet: releasedSet,
                  observations: obsRes.data || [],
                }
                break
              }
            }
          } catch {
            // ignore per-item fetch error
          }
        }),
      )
      setItemResults(resultEntries)
    } finally {
      setLoading(false)
    }
  }, [visitId, config.showResults, includesLab])

  useEffect(() => {
    void loadOrdersAndResults()
  }, [loadOrdersAndResults])

  useEffect(() => {
    if (!visitId || !config.liveUpdates) return
    const handleSse = (e: Event) => {
      const detail = (e as CustomEvent<{ type?: string; visitId?: string }>).detail
      if (!detail || (detail.visitId && detail.visitId !== String(visitId))) return
      if (
        detail.type === "LAB_RESULTS_RELEASED" ||
        detail.type === "VISIT_DEPARTMENT_STATE_CHANGED" ||
        detail.type === "VISIT_PRODUCT_CHANGED" ||
        detail.type === "BILLING_COMPLETED"
      ) {
        void loadOrdersAndResults()
        void refetchVisit()
      }
    }
    window.addEventListener("clinic-sse-event", handleSse)
    return () => window.removeEventListener("clinic-sse-event", handleSse)
  }, [visitId, config.liveUpdates, loadOrdersAndResults, refetchVisit])

  useEffect(() => {
    if (!visitId || !includesLab) return
    const handleFocusLab = (e: Event) => {
      const detail = (e as CustomEvent<{ visitId?: string }>).detail
      if (detail?.visitId && String(detail.visitId) !== String(visitId)) return
      void Promise.all([loadOrdersAndResults(), refetchVisit(), refetchNotes()])
      containerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      containerRef.current?.focus({ preventScroll: true })
      setHighlighted(true)
      window.setTimeout(() => setHighlighted(false), 2400)
    }
    window.addEventListener("focus-lab-orders-section", handleFocusLab)
    return () => window.removeEventListener("focus-lab-orders-section", handleFocusLab)
  }, [visitId, includesLab, loadOrdersAndResults, refetchVisit, refetchNotes])

  const matchingChildDepts = useMemo(() => {
    const childDepts = (visit?.departments || []).flatMap(
      (root) => root.childVisitDepartments || [],
    )
    const allowedIds = new Set(configuredDepartments.map((d) => String(d.id)))
    return childDepts.filter((vd) => {
      const isCancelledVd = String(vd.status || "").toUpperCase() === "CANCELLED"
      if (isCancelledVd && !config.showCancelled) return false
      const isLabVd =
        vd.department?.kind === "LABORATORY" ||
        /\blab(oratory)?\b/i.test(vd.department?.name || "")
      if (isLabVd) return false // MedLab orders represent Lab items
      if (config.scope === "all") return true
      return vd.department?.id && allowedIds.has(String(vd.department.id))
    })
  }, [visit?.departments, configuredDepartments, config.scope, config.showCancelled])

  const visitDeptById = useMemo(() => {
    const map = new Map<string, any>()
    for (const vd of flattenVisitDepartments(visit?.departments || [])) {
      if (vd?.id) map.set(String(vd.id), vd)
    }
    return map
  }, [visit?.departments])

  const relevantNotes = useMemo(() => {
    const allowedDeptIds = new Set(configuredDepartments.map((d) => String(d.id)))
    return (visitNotes || []).filter((n: any) => {
      if (String(n.noteType || "").toUpperCase() === "PUBLIC") return true
      const vd = n.visitDepartmentId ? visitDeptById.get(String(n.visitDepartmentId)) : undefined
      const deptId = n.visitDepartment?.department?.id || vd?.department?.id
      if (config.scope === "all") return Boolean(n.visitDepartmentId || n.visitDepartment)
      return Boolean(deptId && allowedDeptIds.has(String(deptId)))
    })
  }, [visitNotes, configuredDepartments, config.scope, visitDeptById])

  const filteredExaminations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const selectedIds = new Set(selectedExams.map((e) => e.id))
    return examinations
      .filter((e) => e.status === "ACTIVE" && !selectedIds.has(e.id))
      .filter(
        (e) =>
          !q ||
          e.name.toLowerCase().includes(q) ||
          e.code.toLowerCase().includes(q),
      )
      .slice(0, 8)
  }, [examinations, searchQuery, selectedExams])

  const filteredProducts = useMemo(() => {
    const selectedIds = new Set(selectedProducts.map((p) => p.id))
    return (searchedProducts || []).filter((p: any) => !selectedIds.has(String(p.id))).slice(0, 8)
  }, [searchedProducts, selectedProducts])

  const handleSubmitOrder = async () => {
    if (!visitId || !activeTargetDept) return
    const parentVdId =
      visitDepartmentId ||
      (visit?.departments || [])[0]?.id
    if (!parentVdId) {
      toast.error("No parent visit department found for this consultation")
      return
    }

    if (isTargetDeptLab && selectedExams.length === 0 && !notes.trim()) return
    if (!isTargetDeptLab && selectedProducts.length === 0) return

    setSubmitting(true)
    try {
      const childDepts = (visit?.departments || []).flatMap(
        (root) => root.childVisitDepartments || [],
      )
      const existingChild = childDepts.find(
        (d) =>
          String(d.department?.id || "") === String(activeTargetDept.id) &&
          String(d.status || "").toUpperCase() !== "CANCELLED",
      )
      let targetVdId = existingChild?.id ? String(existingChild.id) : ""
      let createdWithProducts = false

      const labLinkedProducts = new Map<string, string>()
      if (isTargetDeptLab) {
        for (const exam of selectedExams) {
          const pids =
            exam.linkedProductIds && exam.linkedProductIds.length > 0
              ? exam.linkedProductIds
              : exam.externalProductId
                ? [exam.externalProductId]
                : []
          for (const pid of pids) {
            if (!labLinkedProducts.has(String(pid))) {
              labLinkedProducts.set(String(pid), exam.id)
            }
          }
        }
      }

      if (!targetVdId) {
        const initialProducts = isTargetDeptLab
          ? Array.from(labLinkedProducts.entries()).map(([pid, examId]) => ({
              productId: pid,
              quantity: 1,
              source: "LAB_EXAM" as const,
              labExaminationId: examId,
            }))
          : selectedProducts.map((p) => ({
              productId: p.id,
              quantity: p.quantity,
              source: "USER" as const,
            }))

        const created = await addChildVisitDepartment({
          parentVisitDepartmentId: parentVdId,
          departmentId: String(activeTargetDept.id),
          products: initialProducts,
          processorId: doctor?.id,
        })
        if (created?.status !== "SUCCESS" || !created?.data?.id) {
          throw new Error(created?.message || "Failed to create department request")
        }
        targetVdId = String(created.data.id)
        createdWithProducts = true
      }

      if (!createdWithProducts) {
        if (isTargetDeptLab) {
          for (const [pid, examId] of labLinkedProducts.entries()) {
            await addProduct(visitId, targetVdId, pid, 1, doctor?.id, {
              source: "LAB_EXAM",
              labExaminationId: examId,
            })
          }
        } else {
          for (const p of selectedProducts) {
            await addProduct(visitId, targetVdId, p.id, p.quantity, doctor?.id)
          }
        }
      }

      if (notes.trim()) {
        const refLabel = isTargetDeptLab
          ? selectedExams.map((e) => e.name).filter(Boolean).join(", ") || activeTargetDept.name
          : selectedProducts.map((p) => p.name).filter(Boolean).join(", ") || activeTargetDept.name
        await addVisitDepartmentNote(targetVdId, notes.trim(), "CONSULTATION", {
          referenceType: isTargetDeptLab ? "LAB_ORDER" : "PRODUCT",
          referenceId: targetVdId,
          referenceLabel: refLabel ? String(refLabel).slice(0, 240) : undefined,
        }).catch(() => {})
      }

      if (isTargetDeptLab && selectedExams.length > 0 && visit?.patient?.id) {
        const dob = visit.patient.dateOfBirth
          ? String(visit.patient.dateOfBirth).slice(0, 10)
          : "1990-01-01"
        await createLabOrder({
          patientId: String(visit.patient.id),
          visitId: String(visitId),
          encounterId: targetVdId,
          priority: "ROUTINE",
          clinicalInformation: notes.trim() || undefined,
          idempotencyKey: `nexx-${targetVdId}-${Date.now()}`,
          patientContextSnapshot: {
            date_of_birth: dob,
            sex: String(visit.patient.gender || "OTHER").toUpperCase(),
          },
          items: selectedExams.map((exam) => {
            const pid =
              exam.linkedProductIds?.[0] || exam.externalProductId || undefined
            return {
              examinationId: exam.id,
              externalProductId: pid,
              billingStatus: pid ? "PENDING_BILLING" : "WAIVED",
            }
          }),
        })
      }

      toast.success("Order added")
      setComposerOpen(false)
      setSearchQuery("")
      setSelectedExams([])
      setSelectedProducts([])
      setNotes("")
      await Promise.all([refetchVisit(), loadOrdersAndResults(), refetchNotes()])
    } catch (err: any) {
      toast.error(err?.message || "Failed to add order")
    } finally {
      setSubmitting(false)
    }
  }

  const handleRemoveLabItem = async (itemId: string, examId: string, name: string) => {
    if (!visitId) return
    setRemovingId(itemId)
    try {
      await deleteLabOrderItem(itemId)
      const allVds = flattenVisitDepartments(visit?.departments || [])
      const labVds = allVds.filter(
        (d) =>
          d.department?.kind === "LABORATORY" ||
          /\blab(oratory)?\b/i.test(d.department?.name || ""),
      )
      for (const labVd of labVds) {
        if (labVd?.id) {
          await removeLabExamProducts(String(labVd.id), examId).catch(() => {})
        }
      }
      toast.success(`Removed ${name}`)
      await Promise.all([refetchVisit(), loadOrdersAndResults(), refetchNotes()])
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove lab item")
    } finally {
      setRemovingId(null)
    }
  }

  const handleRemoveNonLabProduct = async (childDeptId: string, actionId: string) => {
    if (!visitId) return
    setRemovingId(actionId)
    try {
      const res = await removeAction(visitId, childDeptId, actionId)
      if (res?.status !== "SUCCESS") {
        throw new Error(res?.message || "Failed to remove item")
      }
      toast.success("Item removed")
      await refetchVisit()
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove item")
    } finally {
      setRemovingId(null)
    }
  }

  const getExamName = (examId: string) =>
    examinations.find((e) => e.id === examId)?.name || "Laboratory Examination"

  const getComp = (compId: string) =>
    components.find((c) => c.id === compId)

  const getUnitLabel = (unitId?: string | null) =>
    unitId ? units.find((u) => u.id === unitId)?.displayName || "" : ""

  const formatObservationValue = (obs: LabResult) => {
    if (obs.numericValue !== null && obs.numericValue !== undefined) {
      const unit = getUnitLabel(obs.originalUnitId || obs.normalizedUnitId)
      return unit ? `${obs.numericValue} ${unit}` : String(obs.numericValue)
    }
    if (obs.booleanValue !== null && obs.booleanValue !== undefined) {
      return obs.booleanValue ? "Yes / Positive" : "No / Negative"
    }
    if (obs.codedValue) return obs.codedValue
    if (obs.textValue) return obs.textValue
    return "—"
  }

  const formatRange = (obs: LabResult): string => {
    const snap = obs.referenceRangeSnapshot
    if (!snap) return "—"
    if (snap.lower_limit != null || snap.upper_limit != null) {
      return `${snap.lower_limit ?? "—"} – ${snap.upper_limit ?? "—"}`
    }
    return snap.interpretation_text ? String(snap.interpretation_text) : "—"
  }

  if (!visitId) {
    return (
      <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground">
        {label || "Orders Listener"}: Live orders &amp; structured results appear here during consultation.
      </div>
    )
  }

  const visibleOrders = includesLab
    ? orders
        .map((order) => {
          const filteredItems = (order.items || []).filter((item: LabOrderItem) => {
            if (item.status === "DISMISSED") return false
            if (item.status === "RELEASED") return config.showResults
            if (item.status === "CANCELLED") return config.showCancelled
            return config.showPending
          })
          return { order, items: filteredItems }
        })
        .filter((entry) => entry.items.length > 0)
    : []

  const canAdd = config.allowAdd && !readOnly && configuredDepartments.length > 0
  const canRemove = config.allowRemove && !readOnly

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className={`space-y-3 outline-none transition-all duration-300 ${
        highlighted ? "ring-2 ring-emerald-500/60 rounded-xl p-2 -m-2 bg-emerald-500/5" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {canAdd ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs rounded-xl gap-1.5"
            onClick={() => {
              setComposerOpen((o) => !o)
              if (configuredDepartments.length === 1) {
                setSelectedDeptId(String(configuredDepartments[0].id))
              }
            }}
          >
            {composerOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>
              {composerOpen
                ? "Close"
                : configuredDepartments.length === 1
                  ? `Add ${configuredDepartments[0].name}`
                  : "Add Order"}
            </span>
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-[11px] text-muted-foreground gap-1"
          disabled={loading}
          onClick={() => void Promise.all([loadOrdersAndResults(), refetchVisit(), refetchNotes()])}
          title="Refresh orders & results"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {composerOpen && canAdd && (
        <div className="rounded-xl border border-primary/30 bg-muted/20 p-3 space-y-2.5 text-xs">
          {configuredDepartments.length > 1 && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Target Department
              </label>
              <Select
                value={selectedDeptId}
                onValueChange={(v) => {
                  setSelectedDeptId(v)
                  setSearchQuery("")
                  setSelectedExams([])
                  setSelectedProducts([])
                }}
              >
                <SelectTrigger className="h-8 text-xs bg-background">
                  <SelectValue placeholder="Select department to add for…" />
                </SelectTrigger>
                <SelectContent>
                  {configuredDepartments.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)} className="text-xs">
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {activeTargetDept && (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isTargetDeptLab
                      ? `Search ${activeTargetDept.name} examinations…`
                      : `Search ${activeTargetDept.name} products…`
                  }
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>

              {searchQuery.trim().length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-border/60 bg-background divide-y divide-border/40">
                  {isTargetDeptLab ? (
                    filteredExaminations.length === 0 ? (
                      <p className="p-2 text-[11px] text-muted-foreground">No matching examinations.</p>
                    ) : (
                      filteredExaminations.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => {
                            setSelectedExams((prev) => [...prev, ex])
                            setSearchQuery("")
                          }}
                          className="w-full px-2.5 py-1.5 text-left hover:bg-muted/50 flex items-center justify-between gap-2"
                        >
                          <span className="font-medium truncate">{ex.name}</span>
                          <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                            {ex.code}
                          </span>
                        </button>
                      ))
                    )
                  ) : searchingProducts ? (
                    <p className="p-2 text-[11px] text-muted-foreground">Searching products…</p>
                  ) : filteredProducts.length === 0 ? (
                    <p className="p-2 text-[11px] text-muted-foreground">No matching products.</p>
                  ) : (
                    filteredProducts.map((p: any) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProducts((prev) => [
                            ...prev,
                            { id: String(p.id), name: p.name, quantity: 1 },
                          ])
                          setSearchQuery("")
                        }}
                        className="w-full px-2.5 py-1.5 text-left hover:bg-muted/50 flex items-center justify-between gap-2"
                      >
                        <span className="font-medium truncate">{p.name}</span>
                        <span className="text-[10px] text-muted-foreground shrink-0">Add</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {(selectedExams.length > 0 || selectedProducts.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedExams.map((ex) => (
                    <span
                      key={ex.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium"
                    >
                      <span>{ex.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedExams((prev) => prev.filter((x) => x.id !== ex.id))
                        }
                        className="hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {selectedProducts.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium"
                    >
                      <span>{p.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedProducts((prev) => prev.filter((x) => x.id !== p.id))
                        }
                        className="hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={`Optional clinical notes for ${activeTargetDept.name}…`}
                className="text-xs bg-background resize-y"
              />

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={
                    submitting ||
                    (isTargetDeptLab
                      ? selectedExams.length === 0 && !notes.trim()
                      : selectedProducts.length === 0)
                  }
                  onClick={() => void handleSubmitOrder()}
                >
                  {submitting ? "Adding…" : "Submit Order"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}


      {loading && orders.length === 0 && matchingChildDepts.length === 0 && relevantNotes.length === 0 ? (
        <div className="rounded-xl border border-border/60 bg-muted/20 p-3 text-xs text-muted-foreground">
          Loading orders &amp; results…
        </div>
      ) : visibleOrders.length === 0 && matchingChildDepts.length === 0 && relevantNotes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground flex items-center gap-2">
          <FlaskConical className="h-3.5 w-3.5 shrink-0" />
          <span>No matching orders or released results yet.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleOrders.map(({ order, items }) => {
            const labDeptName =
              configuredDepartments.find(
                (d) =>
                  String(d.kind || "").toUpperCase() === "LABORATORY" ||
                  /\blab(oratory)?\b/i.test(d.name || ""),
              )?.name || "Laboratory"
            const isOrderCompleted = order.status === "COMPLETED"
            return (
            <div
              key={order.id}
              className="rounded-xl border border-border/70 bg-card/80 p-3 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/40">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-3.5 w-3.5 text-cyan-600 shrink-0" />
                  <span className="font-semibold">{labDeptName}</span>
                </div>
                <Badge variant="secondary" className="text-[10px]">
                  {order.status.replace(/_/g, " ")}
                </Badge>
              </div>

              {order.clinicalInformation && order.clinicalInformation.trim() && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-[11px] flex items-start gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-foreground/90 whitespace-pre-wrap break-words">
                    {order.clinicalInformation}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                {items.map((item) => {
                  const details = itemResults[item.id]
                  const isReleased = item.status === "RELEASED"
                  const isCancelled = item.status === "CANCELLED"
                  const canCancelThis =
                    canRemove &&
                    item.status !== "VERIFIED" &&
                    item.status !== "RELEASED"
                  const examTitle = getExamName(item.examinationId)

                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-border/60 bg-background/80 p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{examTitle}</span>
                        <div className="flex items-center gap-1.5">
                          {isReleased ? (
                            <>
                              {details?.resultSet &&
                                (details.resultSet.supersedesResultSetId ||
                                  details.resultSet.revisionNumber > 1) && (
                                  <Badge variant="outline" className="text-[10px]">
                                    Amended
                                  </Badge>
                                )}
                            </>
                          ) : isCancelled ? (
                            <Badge variant="destructive" className="text-[10px] gap-1">
                              <XCircle className="h-3 w-3" />
                              Not Done
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px] gap-1">
                              <Clock className="h-3 w-3" />
                              {item.status.replace(/_/g, " ")}
                            </Badge>
                          )}
                          {canCancelThis && (
                            <button
                              type="button"
                              disabled={removingId === item.id}
                              onClick={() => void handleRemoveLabItem(item.id, item.examinationId, examTitle)}
                              title="Remove exam"
                              className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isCancelled && (
                        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11px] text-destructive">
                          <span className="font-semibold">Not Done / Cancelled: </span>
                          <span>{item.cancellationReason || "No reason recorded"}</span>
                        </div>
                      )}

                      {isReleased && details && details.observations.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] border-collapse">
                            <thead>
                              <tr className="border-b border-border/60 text-muted-foreground text-left">
                                <th className="py-1 pr-2 font-medium">Analyte</th>
                                <th className="py-1 px-2 font-medium">Result</th>
                                <th className="py-1 px-2 font-medium">Ref. Range</th>
                                <th className="py-1 pl-2 font-medium text-right">Flag</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/40">
                              {details.observations.map((obs) => {
                                const comp = getComp(obs.componentDefinitionId)
                                const isAbnormal = obs.abnormalFlag && obs.abnormalFlag !== "NORMAL"
                                const isCritical = obs.criticalFlag && obs.criticalFlag !== "NONE"
                                return (
                                  <tr key={obs.id}>
                                    <td className="py-1 pr-2 font-medium text-foreground">
                                      {comp?.name || obs.componentDefinitionId.slice(0, 8)}
                                    </td>
                                    <td className="py-1 px-2 font-mono font-semibold">
                                      {formatObservationValue(obs)}
                                    </td>
                                    <td className="py-1 px-2 text-muted-foreground">
                                      {formatRange(obs)}
                                    </td>
                                    <td className="py-1 pl-2 text-right">
                                      {isCritical ? (
                                        <Badge variant="destructive" className="text-[9px] gap-0.5">
                                          <AlertTriangle className="h-2.5 w-2.5" />
                                          {obs.criticalFlag}
                                        </Badge>
                                      ) : isAbnormal ? (
                                        <Badge variant="destructive" className="text-[9px]">
                                          {obs.abnormalFlag}
                                        </Badge>
                                      ) : obs.abnormalFlag === "NORMAL" ? (
                                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                          NORMAL
                                        </span>
                                      ) : (
                                        "—"
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
            )
          })}

          {matchingChildDepts.map((vd) => {
            const prods = (vd.products || []) as any[]
            if (prods.length === 0) return null
            return (
              <div
                key={vd.id}
                className="rounded-xl border border-border/70 bg-card/80 p-3 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/40">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{vd.department?.name || "Department"}</span>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {String(vd.status || "PENDING")}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {prods.map((line) => {
                    const isBilled =
                      String(line.billingState || line.status || "").toUpperCase() === "BILLED"
                    return (
                      <div
                        key={line.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/80 px-2.5 py-1.5"
                      >
                        <span className="font-medium truncate">
                          {line.product?.name || "Product"} × {line.quantity}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge variant="outline" className="text-[10px]">
                            {String(line.status || "Pending").replace(/_/g, " ")}
                          </Badge>
                          {canRemove && !isBilled && (
                            <button
                              type="button"
                              disabled={removingId === line.id}
                              onClick={() => void handleRemoveNonLabProduct(vd.id, line.id)}
                              title="Remove item"
                              className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
          {relevantNotes.length > 0 && (
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Order &amp; Department Notes ({relevantNotes.length})</span>
              </div>
              <div className="space-y-1">
                {relevantNotes.slice(-4).map((note: any) => {
                  const vd = note.visitDepartmentId
                    ? visitDeptById.get(String(note.visitDepartmentId))
                    : undefined
                  const deptName =
                    note.visitDepartment?.department?.name || vd?.department?.name || "Visit"
                  return (
                  <div
                    key={note.id}
                    className="rounded-lg border border-border/50 bg-background/80 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {deptName}{" "}
                        {note.noteType === "PUBLIC" ? "• Global" : ""}
                        {note.noteType === "CORRECTION" ? "• Correction" : ""}
                        {note.requiresAck === false ? " • FYI" : ""}
                      </span>
                      {note.createdAt && (
                        <span>{new Date(note.createdAt).toLocaleString()}</span>
                      )}
                    </div>
                    {(note.referenceLabel || (note.targetUsers && note.targetUsers.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {note.referenceLabel && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 text-[10px]">
                            Ref: {note.referenceLabel}
                          </span>
                        )}
                        {note.targetUsers && note.targetUsers.length > 0 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 text-[10px]">
                            To: {note.targetUsers.map((u: any) => [u.firstName, u.lastName].filter(Boolean).join(" ")).join(", ")}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-foreground/90 mt-0.5 whitespace-pre-wrap break-words">
                      {note.content}
                    </p>
                  </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
