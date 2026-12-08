"use client"

import { useEffect, useMemo, useRef } from "react"
import { useRouter, useSearchParams } from "@/lib/navigation"
import { useVisit } from "@/hooks/auth-hooks"
import { useConsultVisit } from "@/hooks/visits/hooks"
import { useAuth } from "@/lib/auth-context"
import { hasRole } from "@/lib/role-utils"
import { flattenVisitDepartments } from "@/lib/visit-product-utils"
import { LabVisitDepartmentView } from "@/components/lab/lab-visit-department-view"
import Header from "@/components/header"
import { PageLoading } from "@/components/ui/page-loading"
import InlineTryAgain from "@/components/inline-try-again"
import { Button } from "@/components/ui/button"

function isLaboratoryDepartment(dept: { department?: { kind?: string; name?: string } } | null | undefined): boolean {
  if (!dept) return false
  return (
    dept.department?.kind === "LABORATORY" ||
    /\blab(oratory)?\b/i.test(dept.department?.name || "")
  )
}

export default function LabWorkPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const visitId = searchParams.get("visitId")
  const visitDepartmentIdParam = searchParams.get("visitDepartmentId")
  const departmentIdParam = searchParams.get("departmentId")

  const { doctor } = useAuth()
  const { visit, loading, error, refetch } = useVisit(visitId || "")
  const { consultVisit } = useConsultVisit()
  const autoConsultedDeptIdRef = useRef<string | null>(null)

  const activeDepartment = useMemo(() => {
    const flattened = flattenVisitDepartments(visit?.departments || [])
    return (
      flattened.find(
        (d) =>
          (visitDepartmentIdParam && d.id === visitDepartmentIdParam) ||
          (departmentIdParam && d.department?.id === departmentIdParam),
      ) ||
      flattened.find((d) => isLaboratoryDepartment(d)) ||
      flattened[0]
    )
  }, [visit?.departments, visitDepartmentIdParam, departmentIdParam])

  useEffect(() => {
    if (!visitId) {
      router.replace("/")
    }
  }, [visitId, router])

  useEffect(() => {
    if (!visit || !activeDepartment || !doctor?.id) return
    if (autoConsultedDeptIdRef.current === activeDepartment.id) return
    autoConsultedDeptIdRef.current = activeDepartment.id

    const canClaimLabDept =
      hasRole(doctor.roles || [], "LAB_TECHNICIAN") ||
      hasRole(doctor.roles || [], "LAB_MANAGER") ||
      hasRole(doctor.roles || [], "CLINICIAN")

    if (
      visit.status !== "FINALISED" &&
      visit.status !== "CANCELLED" &&
      canClaimLabDept &&
      activeDepartment.status !== "COMPLETED" &&
      activeDepartment.status !== "FINALISED" &&
      activeDepartment.status !== "CANCELLED"
    ) {
      const isAlreadyProcessor = (activeDepartment.processors || []).some(
        (p) => p.id === doctor.id,
      )
      const isPendingOrBilling =
        activeDepartment.status === "PENDING" ||
        activeDepartment.status === "BILLING"

      if (isPendingOrBilling || !isAlreadyProcessor) {
        const profiles = activeDepartment.department?.profiles || []
        const profileId =
          !activeDepartment.profile?.id && profiles.length === 1
            ? profiles[0].id
            : undefined
        consultVisit(activeDepartment.id, profileId).catch((err) => {
          console.error("Auto consultVisit sync failed for lab:", err)
        })
      }
    }
  }, [visit?.id, visit?.status, activeDepartment?.id, activeDepartment?.status, doctor?.id, doctor?.roles, consultVisit])

  useEffect(() => {
    if (visitId && !loading && !visit && !error) {
      router.push("/")
    }
  }, [visitId, loading, visit, error, router])

  if (!visitId || loading || (!visit && !error)) {
    return <PageLoading />
  }

  if (error) {
    return (
      <div className="h-screen overflow-hidden bg-background flex flex-col">
        <Header doctor={doctor} />
        <div className="max-w-5xl mx-auto px-6 py-8 flex-1 min-h-0 min-w-0 overflow-y-auto">
          <InlineTryAgain onTryAgain={() => void refetch()} />
        </div>
      </div>
    )
  }

  if (!visit || !activeDepartment) {
    return (
      <div className="h-screen overflow-hidden bg-background flex flex-col">
        <Header doctor={doctor} />
        <div className="max-w-3xl mx-auto px-6 py-12 text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            No laboratory department request was found for this visit.
          </p>
          <Button variant="outline" size="sm" onClick={() => router.push("/")}>
            Back to Dashboard
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen overflow-hidden bg-background flex flex-col">
      <Header doctor={doctor} />
      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto">
        <LabVisitDepartmentView
          visit={visit}
          visitDepartment={activeDepartment}
          patient={visit.patient}
          onBack={() => router.push("/")}
        />
      </div>
    </div>
  )
}
