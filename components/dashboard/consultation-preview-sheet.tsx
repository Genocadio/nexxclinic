"use client"
import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@apollo/client"
import { createPortal } from "react-dom"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ConsultationFormRenderer } from "@/components/formbuilder/consultation-form-renderer"
import { Skeleton } from "@/components/ui/skeleton"
import { useStandaloneAnswer } from "@/hooks/standalone-forms/visit-answers"
import { GET_VISIT_QUERY } from "@/hooks/queries/visits"
import {
  mapStandaloneAnswerToSavedForm,
  parseStandaloneAnswers,
} from "@/lib/standalone-form-mapper"
import type { VisitDepartment } from "@/lib/api-types"
interface ConsultationPreviewSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  answerId: string | null
  departmentName?: string
  patientName?: string
  visitDepartment?: VisitDepartment | null
  /** Visit the department belongs to. Used to load the department's
   *  products/diagnostics/medications when they were not passed in. */
  visitId?: string | null
  /** Department to render clinical data for, when it differs from visitDepartment. */
  visitDepartmentId?: string | null
  previewStartedAt?: number | null
}

export function ConsultationPreviewSheet({
  open,
  onOpenChange,
  answerId,
  departmentName,
  patientName,
  visitDepartment,
  visitId,
  visitDepartmentId,
}: ConsultationPreviewSheetProps) {
  const [previewReadyLogged, setPreviewReadyLogged] = useState(false)
  const [isRendered, setIsRendered] = useState(open)
  const { answer, loading, error } = useStandaloneAnswer(answerId, {
    skip: !open || !answerId,
  })

  // The answer form's product / diagnosis / medication blocks are rendered from
  // live visit-department data through the consultation extension, never from
  // the stored answer payload (those keys are stripped on save). So the visit
  // has to be in scope here, otherwise the blocks come up empty.
  const needsVisitFetch = open && Boolean(visitId)
  const { data: visitData, loading: visitLoading } = useQuery(GET_VISIT_QUERY, {
    variables: { id: visitId },
    skip: !needsVisitFetch,
  })

  const fetchedVisit = visitData?.visit?.data
  const visitDepartments: VisitDepartment[] = fetchedVisit?.departments || []
  const resolvedVisitDepartment: VisitDepartment | null = useMemo(() => {
    const targetId = String(visitDepartment?.id || visitDepartmentId || "")
    const fetchedDept = targetId
      ? visitDepartments.find((dept) => String(dept.id) === targetId) || null
      : null

    if (fetchedDept && visitDepartment) {
      return {
        ...visitDepartment,
        ...fetchedDept,
        diagnostics: fetchedDept.diagnostics ?? visitDepartment.diagnostics,
        symptoms: fetchedDept.symptoms ?? visitDepartment.symptoms,
        medications: fetchedDept.medications ?? visitDepartment.medications,
        products: fetchedDept.products ?? visitDepartment.products,
      }
    }
    return fetchedDept || visitDepartment || null
  }, [visitDepartment, visitDepartmentId, visitDepartments])

  const previewForm = useMemo(
    () => (answer ? mapStandaloneAnswerToSavedForm(answer) : null),
    [answer],
  )
  const previewAnswers = useMemo(
    () => parseStandaloneAnswers(answer?.answers) as Record<string, unknown>,
    [answer?.answers],
  )
  const answerStatus = answer?.status || null
  const clinicalLoading =
    needsVisitFetch && visitLoading && !visitData && !visitDepartment
  useEffect(() => {
    if (open) {
      setIsRendered(true)
      return
    }

    const timeout = window.setTimeout(() => {
      setIsRendered(false)
    }, 220)
    return () => window.clearTimeout(timeout)
  }, [open])
  useEffect(() => {
    if (!open) {
      setPreviewReadyLogged(false)
      return
    }

    if (!previewForm || loading || previewReadyLogged) return
    setPreviewReadyLogged(true)
  }, [
    answer?.answers,
    answerId,
    loading,
    open,
    previewForm,
    previewReadyLogged,
  ])
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, onOpenChange])

  if (!isRendered || typeof document === "undefined") {
    return null
  }

  return createPortal(
    <div className="fixed inset-0 z-[88] pointer-events-none">
      <div
        className={`absolute top-0 bottom-0 left-0 md:left-[420px] right-0 bg-transparent transition-opacity duration-200 pointer-events-auto ${open ? "opacity-100" : "opacity-0"}`}
        onClick={() => onOpenChange(false)}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Consultation Preview"
        className={`absolute right-0 top-0 h-full w-[min(92vw,56rem)] border-l border-border bg-background shadow-2xl transition-transform duration-200 ease-out pointer-events-auto ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex h-full flex-col">
          <div className="border-b border-border/70 px-4 py-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-semibold text-foreground">
                    Consultation Preview
                  </h2>
                  {answerStatus && (
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${answerStatus === "FINAL" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                    >
                      {answerStatus.toLowerCase()}
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {patientName ? `${patientName} • ` : ""}
                  {departmentName || "Department"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Close preview"
              >
                ×
              </button>
            </div>
          </div>

          <ScrollArea className="h-[calc(100vh-88px)] px-4 py-4">
            <div className="space-y-4">
              {loading && (
                <div className="mx-auto w-full max-w-3xl rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 animate-pulse">
                  <Skeleton className="h-7 w-56 rounded-lg" />
                  <Skeleton className="h-4 w-80 max-w-full rounded-md" />
                  <div className="space-y-3 pt-2">
                    <Skeleton className="h-5 w-36 rounded-md" />
                    <Skeleton className="h-12 w-full rounded-lg" />
                  </div>
                  <div className="space-y-3 pt-2">
                    <Skeleton className="h-5 w-44 rounded-md" />
                    <Skeleton className="h-24 w-full rounded-lg" />
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <Skeleton className="h-10 w-full rounded-lg" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                  </div>
                </div>
              )}

              {!loading && !answerId && resolvedVisitDepartment && (
                <div className="mx-auto w-full max-w-3xl rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Department summary
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      No saved form answer exists yet for this department, so
                      this preview shows recorded department data.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Symptoms
                      </p>
                      {resolvedVisitDepartment.symptoms?.length ? (
                        <ul className="space-y-1 text-sm text-foreground list-disc pl-5">
                          {resolvedVisitDepartment.symptoms.map((item) => (
                            <li key={item.id}>
                              {item.symptomName}
                              {item.notes ? (
                                <span className="text-xs text-muted-foreground ml-2">
                                  ({item.notes})
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No symptoms recorded.
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Diagnoses
                      </p>
                      {resolvedVisitDepartment.diagnostics?.length ? (
                        <ul className="space-y-1 text-sm text-foreground list-disc pl-5">
                          {resolvedVisitDepartment.diagnostics.map((item) => (
                            <li key={item.id}>{item.diagnosisName}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No diagnoses recorded.
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Medications
                      </p>
                      {resolvedVisitDepartment.medications?.length ? (
                        <ul className="space-y-1 text-sm text-foreground list-disc pl-5">
                          {resolvedVisitDepartment.medications.map((item) => (
                            <li key={item.id}>{item.medicationName}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No medications recorded.
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Products
                      </p>
                      {resolvedVisitDepartment.products?.length ? (
                        <ul className="space-y-1 text-sm text-foreground list-disc pl-5">
                          {resolvedVisitDepartment.products.map((item) => (
                            <li key={item.id} className="flex items-center justify-between py-0.5">
                              <span>
                                {item.product?.name || "Product"}
                                {item.quantity && item.quantity > 1 ? (
                                  <span className="text-muted-foreground ml-1 font-medium">
                                    × {item.quantity}
                                  </span>
                                ) : null}
                              </span>
                              {item.billingConfirmationStatus ===
                                "PENDING_OPERATOR_CONFIRMATION" && (
                                <span className="text-[11px] bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 px-1.5 py-0.5 rounded-full font-medium ml-2">
                                  Pending Doctor Confirmation
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No products recorded.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {!loading && !answerId && !resolvedVisitDepartment && (
                <p className="text-sm text-muted-foreground">
                  No saved consultation answer is available for this department.
                </p>
              )}

              {!loading && answerId && error && (
                <p className="text-sm text-destructive">
                  Failed to load consultation answers: {error}
                </p>
              )}

              {!loading && answerId && !error && !previewForm && (
                <p className="text-sm text-muted-foreground">
                  The saved consultation answer was found, but the form could
                  not be loaded.
                </p>
              )}

              {!loading && !clinicalLoading && previewForm && !error && (
                <div className="mx-auto w-full max-w-3xl rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <ConsultationFormRenderer
                    key={`${answerId || "none"}:${resolvedVisitDepartment?.id || visitDepartmentId || ""}`}
                    form={previewForm}
                    showTitle={false}
                    edit={false}
                    validate={false}
                    hideSubmit={true}
                    hideSectionNav={true}
                    initialAnswers={previewAnswers}
                    className="mx-auto"
                    visitId={String(visitId || "")}
                    visitDepartmentId={String(
                      resolvedVisitDepartment?.id || visitDepartmentId || "",
                    )}
                    departmentId={String(
                      resolvedVisitDepartment?.department?.id || "",
                    )}
                    visitDepartments={
                      resolvedVisitDepartment
                        ? [resolvedVisitDepartment]
                        : visitDepartments
                    }
                    visitStatus={fetchedVisit?.status || resolvedVisitDepartment?.status}
                    visitDepartmentStatus={resolvedVisitDepartment?.status}
                  />
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
      </aside>
    </div>,
    document.body,
  )
}
