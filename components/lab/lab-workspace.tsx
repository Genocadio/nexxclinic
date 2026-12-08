"use client"

import { useCallback, useEffect, useState } from "react"
import { AlertCircle } from "lucide-react"
import {
  type LabDepartment,
  type LabSpecimenType,
  type LabUnit,
  type LabExamination,
  type LabComponentDefinition,
  listLabDepartments,
  listSpecimenTypes,
  listUnits,
  listExaminations,
  listComponents,
} from "@/lib/medlab-client"
import { LabCataloguePanel } from "./lab-catalogue-panel"

interface LabWorkspaceProps {
  canManage: boolean
}

export function LabWorkspace({ canManage }: LabWorkspaceProps) {
  const [departments, setDepartments] = useState<LabDepartment[]>([])
  const [specimenTypes, setSpecimenTypes] = useState<LabSpecimenType[]>([])
  const [units, setUnits] = useState<LabUnit[]>([])
  const [examinations, setExaminations] = useState<LabExamination[]>([])
  const [components, setComponents] = useState<LabComponentDefinition[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refreshAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [deptRes, specRes, unitRes, examRes, compRes] = await Promise.all([
        listLabDepartments(),
        listSpecimenTypes(),
        listUnits(),
        listExaminations(),
        listComponents(),
      ])

      setDepartments(deptRes.data || [])
      setSpecimenTypes(specRes.data || [])
      setUnits(unitRes.data || [])
      setExaminations(examRes.data || [])
      setComponents(compRes.data || [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reach MedLab service. Ensure MedLab is running on LAB_API_BASE_URL (default :8086).",
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshAll()
  }, [refreshAll])

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-18 pb-28 space-y-4">
      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold">MedLab Service Unavailable</div>
            <p className="text-xs opacity-90 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      <LabCataloguePanel
        departments={departments}
        specimenTypes={specimenTypes}
        units={units}
        examinations={examinations}
        components={components}
        canManage={canManage}
        loading={loading}
        onRefresh={refreshAll}
      />
    </div>
  )
}
