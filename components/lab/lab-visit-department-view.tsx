"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "react-toastify"
import { FlaskConical, Minus, Plus, FileText, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAuth } from "@/lib/auth-context"
import { canManageLab } from "@/lib/role-utils"
import type { Visit, Patient } from "@/lib/api-types"
import {
  useUpdateProductQuantity,
  useRemoveActionFromVisitDepartment,
  useRemoveLabExamProducts,
} from "@/hooks/visits/department-mutations"
import {
  useVisitDepartmentNotes,
  useAddVisitDepartmentNote,
  useMarkVisitDepartmentNotesViewed,
} from "@/hooks/visits/hooks"
import { isNoteUnreadForUser } from "@/lib/note-utils"
import type { VisitDepartmentOption } from "@/components/visit-notes-floating"
import {
  type LabOrder,
  type LabSpecimenType,
  type LabExamination,
  type LabComponentDefinition,
  type LabUnit,
  listLabOrdersByEncounter,
  listLabOrdersByVisit,
  listSpecimenTypes,
  listExaminations,
  listComponents,
  listUnits,
  createLabOrder,
} from "@/lib/medlab-client"
import { LabOrderWorkbench } from "./lab-order-workbench"
import { ConsultationPatientHeaderStrip } from "@/components/consultation/consultation-patient-header-strip"
import { useClinicalFlags, extractMedLabContextFromFlags } from "@/hooks/clinical-flags/hooks"
import { calculateAge } from "@/lib/validation-utils"

interface LabVisitDepartmentViewProps {
  visit: Visit
  visitDepartment: Visit["departments"][number]
  patient: Patient
  onBack: () => void
  onSwitchToStandardView?: () => void
}

export function LabVisitDepartmentView({
  visit,
  visitDepartment,
  patient,
  onBack,
  onSwitchToStandardView,
}: LabVisitDepartmentViewProps) {
  const { doctor } = useAuth()
  const roles = ((doctor as unknown as { roles?: string[] } | null)?.roles || []) as string[]
  const canManage = canManageLab(roles)
  const { updateQuantity } = useUpdateProductQuantity()
  const { removeAction } = useRemoveActionFromVisitDepartment()
  const { removeLabExamProducts } = useRemoveLabExamProducts()
  const { notes: visitNotes, refetch: refetchNotes } = useVisitDepartmentNotes(visit.id, null)
  const { addVisitDepartmentNote } = useAddVisitDepartmentNote()
  const { markNotesViewed } = useMarkVisitDepartmentNotesViewed()
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null)

  const [orders, setOrders] = useState<LabOrder[]>([])
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [specimenTypes, setSpecimenTypes] = useState<LabSpecimenType[]>([])
  const [examinations, setExaminations] = useState<LabExamination[]>([])
  const [components, setComponents] = useState<LabComponentDefinition[]>([])
  const [units, setUnits] = useState<LabUnit[]>([])
  const [loading, setLoading] = useState(true)
  const [initializing, setInitializing] = useState(false)
  const [priority, setPriority] = useState<"ROUTINE" | "URGENT" | "STAT">("ROUTINE")
  const [fasting, setFasting] = useState(false)
  const [isPregnant, setIsPregnant] = useState(false)
  const [gestationalWeeks, setGestationalWeeks] = useState("")

  const rawPatientSex = String(
    (patient as unknown as { gender?: string; sex?: string }).gender ||
      (patient as unknown as { sex?: string }).sex ||
      "UNKNOWN",
  ).toUpperCase()
  const patientSex = rawPatientSex.startsWith("F") ? "FEMALE" : rawPatientSex.startsWith("M") ? "MALE" : "UNKNOWN"

  const { flags: activeClinicalFlags } = useClinicalFlags(
    patient?.id ? String(patient.id) : null,
    visit?.id ? String(visit.id) : null,
    false,
  )

  // Auto-prefill Priority, Fasting, Pregnancy & Gestational Weeks from global Clinical Flags
  useEffect(() => {
    if (activeClinicalFlags.length === 0) return
    const ctx = extractMedLabContextFromFlags(activeClinicalFlags)
    if (ctx.isPregnant && patientSex !== "MALE") {
      setIsPregnant(true)
      if (ctx.gestationalWeeks != null) {
        setGestationalWeeks(String(ctx.gestationalWeeks))
      }
    }
    if (ctx.fasting) setFasting(true)
    if (ctx.priority !== "ROUTINE") setPriority(ctx.priority)
  }, [activeClinicalFlags, patientSex])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [encOrdersRes, specRes, examRes, compRes, unitRes] = await Promise.all([
        listLabOrdersByEncounter(visitDepartment.id).catch(() => ({ data: [] as LabOrder[] })),
        listSpecimenTypes(),
        listExaminations(),
        listComponents(),
        listUnits(),
      ])

      let foundOrders = encOrdersRes.data || []
      if (foundOrders.length === 0 && visit.id) {
        const visitOrdersRes = await listLabOrdersByVisit(visit.id).catch(() => ({ data: [] as LabOrder[] }))
        foundOrders = visitOrdersRes.data || []
      }

      setOrders(foundOrders)
      setSelectedOrderId((prev) =>
        prev && foundOrders.some((o) => o.id === prev) ? prev : foundOrders[0]?.id || null,
      )
      setSpecimenTypes(specRes.data || [])
      setExaminations(examRes.data || [])
      setComponents(compRes.data || [])
      setUnits(unitRes.data || [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load laboratory workspace")
    } finally {
      setLoading(false)
    }
  }, [visitDepartment.id, visit.id])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  // Map requested VisitDepartment products -> MedLab examinations
  const matchedExams = useMemo(() => {
    const productLines = visitDepartment.products || []
    const byProductId = new Map<string, LabExamination>()
    for (const exam of examinations) {
      const pids = exam.linkedProductIds?.length
        ? exam.linkedProductIds
        : exam.externalProductId
          ? [exam.externalProductId]
          : []
      for (const pid of pids) {
        byProductId.set(pid.toLowerCase(), exam)
      }
    }
    const items: Array<{ productLineId: string; productName: string; exam: LabExamination }> = []
    for (const line of productLines) {
      const prodId = (line as unknown as { product?: { id?: string; name?: string }; productId?: string }).product?.id
        || (line as unknown as { productId?: string }).productId
      if (!prodId) continue
      const exam = byProductId.get(String(prodId).toLowerCase())
      if (exam) {
        items.push({
          productLineId: String(line.id),
          productName:
            (line as unknown as { product?: { name?: string } }).product?.name || exam.name,
          exam,
        })
      }
    }
    return items
  }, [visitDepartment.products, examinations])

  const handleInitializeOrder = async () => {
    if (matchedExams.length === 0) {
      toast.error("None of the requested products on this visit are linked to a MedLab examination yet.")
      return
    }
    setInitializing(true)
    try {
      const dob = (patient as unknown as { dateOfBirth?: string }).dateOfBirth || "1990-01-01"
      const effectivePregnant = patientSex === "MALE" ? false : isPregnant
      const parsedGestWeeks =
        effectivePregnant && gestationalWeeks.trim() ? Number.parseInt(gestationalWeeks, 10) : null

      const created = await createLabOrder({
        patientId: String(patient.id),
        visitId: String(visit.id),
        encounterId: String(visitDepartment.id),
        priority,
        patientContextSnapshot: {
          date_of_birth: dob,
          sex: patientSex,
          fasting,
          is_pregnant: effectivePregnant,
          gestational_weeks: Number.isFinite(parsedGestWeeks) ? parsedGestWeeks : null,
          encounter_type: String((visit as unknown as { encounterType?: string }).encounterType || "OPD"),
        },
        items: matchedExams.map((m) => ({
          examinationId: m.exam.id,
          externalOrderItemRef: m.productLineId,
          billingStatus: "PENDING_BILLING",
        })),
      })
      if (created.data?.id) {
        setSelectedOrderId(created.data.id)
      }
      toast.success("Laboratory order initialized")
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to initialize laboratory order")
    } finally {
      setInitializing(false)
    }
  }

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null
  const patientName =
    [patient.firstName, patient.middleName, patient.lastName].filter(Boolean).join(" ") ||
    (patient as unknown as { fullName?: string }).fullName ||
    "Patient"

  const patientAge = useMemo(() => {
    if (!patient?.dateOfBirth) return null
    return calculateAge(patient.dateOfBirth)
  }, [patient?.dateOfBirth])

  const ageGenderSummary = useMemo(() => {
    const parts: string[] = []
    if (patientAge != null) {
      parts.push(patientAge === 0 ? "<1y" : `${patientAge}y`)
    }
    if (patient?.gender) {
      parts.push(String(patient.gender).charAt(0).toUpperCase())
    }
    return parts.join(" • ")
  }, [patientAge, patient?.gender])

  const visitInsurances = (visit as unknown as { linkedInsurances?: any[] }).linkedInsurances || []
  const noteDepartments = useMemo<VisitDepartmentOption[]>(() => {
    const parentId = (visitDepartment as unknown as { parentVisitDepartmentId?: string | null }).parentVisitDepartmentId
    const allDepts = visit.departments || [visitDepartment]
    const ordered = [
      visitDepartment,
      ...allDepts.filter((d) => d.id !== visitDepartment.id),
    ]
    return ordered.map((d) => {
      const baseName = d.department?.name || "Department"
      const label =
        parentId && d.id === parentId
          ? `${baseName} (Top Dept)`
          : baseName
      return {
        id: d.id,
        name: label,
        status: d.status,
        completedAt: (d as unknown as { completedAt?: string | null }).completedAt ?? null,
        updatedAt: (d as unknown as { updatedAt?: string | null }).updatedAt ?? null,
        createdAt: (d as unknown as { createdAt?: string | null }).createdAt ?? null,
        department: d.department ? { id: d.department.id, name: label } : { name: label },
      }
    })
  }, [visit.departments, visitDepartment])

  const unreadNotesCount = useMemo(() => {
    return (visitNotes || []).filter((note: any) =>
      isNoteUnreadForUser(note, roles, doctor?.id, visitDepartment),
    ).length
  }, [visitNotes, roles, doctor?.id, visitDepartment])

  const handleAddNote = useCallback(
    async (noteType: string, content: string, targetDeptId?: string) => {
      const deptId = targetDeptId || visitDepartment.id
      const res = await addVisitDepartmentNote(deptId, content, noteType)
      if (res?.status !== "SUCCESS") {
        throw new Error(res?.message || "Failed to add note")
      }
      await refetchNotes()
    },
    [addVisitDepartmentNote, visitDepartment.id, refetchNotes],
  )

  const handleMarkNotesViewed = useCallback(
    async (_noteId?: string, targetDeptId?: string) => {
      if (targetDeptId) {
        await markNotesViewed(targetDeptId)
      } else {
        for (const d of noteDepartments) {
          if (d.id) {
            await markNotesViewed(d.id)
          }
        }
      }
      await refetchNotes()
    },
    [markNotesViewed, noteDepartments, refetchNotes],
  )
  const activeInsuranceAcronym = useMemo(() => {
    if (!visitInsurances.length) return null
    const ins = visitInsurances[0]
    return (
      ins?.insuranceProvider?.acronym ||
      ins?.insuranceProvider?.insuranceName ||
      ins?.insuranceProvider?.name ||
      "Insured"
    )
  }, [visitInsurances])

  return (
    <div className="mx-auto max-w-[1600px] px-2.5 sm:px-6 py-2 sm:py-4 space-y-3 sm:space-y-4">
      {/* Shared Consultation / Billing Header Strip */}
      <ConsultationPatientHeaderStrip
        className="sticky top-2 z-30"
        patient={patient}
        patientLabel={patientName}
        ageGenderSummary={ageGenderSummary}
        activeInsuranceAcronym={activeInsuranceAcronym}
        visitInsurances={visitInsurances}
        departmentName={visitDepartment.department?.name || "Laboratory"}
        visitId={String(visit.id)}
        showClinicalFlags
        notes={visitNotes}
        noteTypes={["PUBLIC", "CONSULTATION", "FORMS", "ADMIN"]}
        allowedDisplayTypes={["PUBLIC", "CONSULTATION", "FORMS", "ADMIN"]}
        unreadNotesCount={unreadNotesCount}
        notesTitle="Lab & Visit Notes"
        firstVisitDepartmentId={visitDepartment.id}
        noteDepartments={noteDepartments}
        onAddNote={handleAddNote}
        onMarkNotesViewed={handleMarkNotesViewed}
        actions={
          (orders.length > 1 || onSwitchToStandardView) ? (
            <div className="flex items-center gap-1.5">
              {orders.length > 1 &&
                orders.map((o) => (
                  <Button
                    key={o.id}
                    size="sm"
                    variant={o.id === activeOrder?.id ? "default" : "outline"}
                    className="h-7 text-[11px] font-mono rounded-full px-2.5"
                    onClick={() => setSelectedOrderId(o.id)}
                  >
                    {o.orderNumber}
                  </Button>
                ))}

              {onSwitchToStandardView && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs rounded-full"
                  onClick={onSwitchToStandardView}
                >
                  <FileText className="h-3.5 w-3.5 mr-1" /> Consultation Notes
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Child Department Billing Products — Lab Techs can adjust quantity or remove unbilled items */}
      {(visitDepartment.products || []).length > 0 && (
        <div className="rounded-2xl border border-border/60 bg-card px-3.5 py-2 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-medium text-muted-foreground mr-1">Billing Items:</span>
          {(visitDepartment.products || []).map((line) => {
              const lineSource = (line as unknown as { source?: string }).source
              const isBilled =
                (line as unknown as { billingState?: string }).billingState === "BILLED" ||
                String(line.status || "").toUpperCase() === "BILLED"
              const isEditable = !isBilled && lineSource !== "PROFILE"
              const isBusy = updatingProductId === line.id
              return (
                <div
                  key={line.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-[11px]"
                >
                  <span className="font-medium text-foreground">{line.product?.name || "Product"}</span>
                  {lineSource === "LAB_EXAM" && (
                    <span className="rounded bg-violet-500/15 px-1 py-0 text-[9px] font-medium text-violet-700 dark:text-violet-300">
                      Exam
                    </span>
                  )}
                  {isEditable ? (
                    <span className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={isBusy || Number(line.quantity) <= 1}
                        onClick={async () => {
                          setUpdatingProductId(line.id)
                          try {
                            await updateQuantity(line.id, Math.max(1, Number(line.quantity) - 1))
                          } finally {
                            setUpdatingProductId(null)
                          }
                        }}
                        className="h-4 w-4 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-40 cursor-pointer"
                        title="Decrease quantity"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <span className="px-0.5 font-mono text-[10px]">{line.quantity}</span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setUpdatingProductId(line.id)
                          try {
                            await updateQuantity(line.id, Number(line.quantity) + 1)
                          } finally {
                            setUpdatingProductId(null)
                          }
                        }}
                        className="h-4 w-4 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-40 cursor-pointer"
                        title="Increase quantity"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setUpdatingProductId(line.id)
                          try {
                            await removeAction(String(visit.id), String(visitDepartment.id), line.id)
                            toast.info(`Removed ${line.product?.name || "product"}`)
                          } finally {
                            setUpdatingProductId(null)
                          }
                        }}
                        className="h-4 w-4 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive cursor-pointer ml-0.5"
                        title="Remove product"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">× {line.quantity}</span>
                  )}
                </div>
              )
            })}
        </div>
      )}

      {/* Main Lab Workbench or Initialization Card */}
      {loading && !activeOrder ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-muted-foreground">
          Loading laboratory workbench…
        </div>
      ) : activeOrder ? (
        <LabOrderWorkbench
          order={activeOrder}
          specimenTypes={specimenTypes}
          examinations={examinations}
          components={components}
          units={units}
          canManage={canManage}
          onOrderUpdated={loadAll}
          onExamRejected={async (examId) => {
            await removeLabExamProducts(String(visitDepartment.id), examId)
          }}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-4">
          <FlaskConical className="h-10 w-10 text-primary/60 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold">No MedLab Order Initialized Yet</h2>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {matchedExams.length > 0
                ? `Found ${matchedExams.length} requested lab ${matchedExams.length === 1 ? "test" : "tests"} linked to MedLab examinations (${matchedExams.map((m) => m.exam.code).join(", ")}). Initialize the order to collect specimens and enter results.`
                : "No billing products on this Laboratory department are linked to a MedLab examination yet. Link them in Admin → Laboratory → Examinations."}
            </p>
          </div>
          {matchedExams.length > 0 && (
            <div className="space-y-4 pt-2">
              <div className="mx-auto max-w-xl rounded-xl border border-border bg-muted/20 p-3.5 text-left space-y-3">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Collection Context (used for deterministic reference range resolution)
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="w-36 space-y-1">
                    <label className="text-[11px] text-muted-foreground block">Priority</label>
                    <Select
                      value={priority}
                      onValueChange={(v) => setPriority(v as "ROUTINE" | "URGENT" | "STAT")}
                    >
                      <SelectTrigger size="sm" className="h-8 w-full rounded-lg text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ROUTINE" className="text-xs">Routine</SelectItem>
                        <SelectItem value="URGENT" className="text-xs">Urgent</SelectItem>
                        <SelectItem value="STAT" className="text-xs">STAT (Emergency)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {matchedExams.some((m) => Boolean(m.exam.requiresFastingContext)) && (
                    <label className="flex items-center gap-2 text-xs cursor-pointer pt-4">
                      <input
                        type="checkbox"
                        checked={fasting}
                        onChange={(e) => setFasting(e.target.checked)}
                        className="rounded border-border"
                      />
                      <span>Patient is Fasting</span>
                    </label>
                  )}

                  {isPregnant && patientSex !== "MALE" && (
                    <div className="pt-4">
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                        Pregnant{gestationalWeeks ? ` · ${gestationalWeeks}w` : ""} (from clinical flags)
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <Button size="sm" disabled={initializing} onClick={handleInitializeOrder}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                {initializing ? "Initializing…" : `Initialize Lab Order (${matchedExams.length})`}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
