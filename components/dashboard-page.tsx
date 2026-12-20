"use client"
import { useState, useMemo, useEffect, useRef, useCallback } from "react"
import { finishNavigationFeedback, notifyNavigationStart, useRouter } from "@/lib/navigation"
import { useAuth } from "@/lib/auth-context"
import {
  useVisits,
  useUpdateVisitDepartmentStatus,
  useDashboardStats,
  useGenerateInvoice,
} from "@/hooks/auth-hooks"
import type { Visit, VisitBilling, Patient } from "@/lib/api-types"
import { mapGqlVisitBilling } from "@/lib/visit-billing-utils"
import {
  countBilledVisitProducts,
  countPendingOperatorConfirmations,
  countUnbilledVisitProducts,
  flattenVisitDepartments,
  getBilledVisitProductNames,
  getDepartmentsReadyForBilling,
  getDerivedVisitBillingStatus,
  getUnbilledVisitProductNames,
  getVisitDepartmentBillingStatus,
  getVisitProductBillingState,
  visitHasBillableProducts,
  visitHasDepartmentReadyForBilling,
  visitHasUnbilledProducts,
  visitProductsFullySettled,
  isVisitBeingEditedForBilling,
  isVisitSentForBillingOrEditing,
  isVisitStillUnderConsultation,
} from "@/lib/visit-product-utils"
import { useApolloClient, useLazyQuery, useMutation } from "@apollo/client"
import { GET_BILL_BY_VISIT_QUERY, VISITS_QUERY } from "@/hooks/queries"
import { FINALISE_VISIT_MUTATION } from "@/hooks/mutations/visits"
import { mapGqlVisitListItem } from "@/lib/gql-mappers"
import { normalizeVisitVitalSigns } from "@/hooks/visits/vital-signs"
import FloatingHeader from "@/components/floating-header"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DashboardHeader } from "@/components/dashboard/dashboard-header"
import { DashboardStats } from "@/components/dashboard/dashboard-stats"
import { DashboardMobileUi } from "@/components/dashboard/dashboard-mobile-ui"
import dynamic from "next/dynamic"

const ConsultationPreviewSheet = dynamic(
  () => import("@/components/dashboard/consultation-preview-sheet").then((m) => m.ConsultationPreviewSheet),
  { ssr: false }
)
const PatientHistorySidePane = dynamic(
  () => import("@/components/patient-history-side-pane"),
  { ssr: false }
)
const PatientRegistrationModal = dynamic(
  () => import("@/components/patient-registration-modal"),
  { ssr: false }
)
const VisitCreationModal = dynamic(
  () => import("@/components/visit-creation-modal"),
  { ssr: false }
)
const AddDepartmentModal = dynamic(
  () => import("@/components/add-department-modal").then((m) => m.AddDepartmentModal),
  { ssr: false }
)
const PatientEditModal = dynamic(
  () => import("@/components/patient-edit-modal"),
  { ssr: false }
)
const ProfileSelectDialog = dynamic(
  () => import("@/components/profile-select-dialog").then((m) => m.ProfileSelectDialog),
  { ssr: false }
)
import { useChangeVisitDepartmentProfile, useConsultVisit } from "@/hooks/visits/department-mutations"
import { useCompleteVisit, useCancelVisit } from "@/hooks/visits/visit-mutations"
import { parseCurrentLocations, parseNextLocations } from "@/lib/visit-flow-utils"
import { VisitFlowHistory } from "@/components/dashboard/visit-flow-history"
import type { DepartmentProfile } from "@/lib/api-types"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import InlineTryAgain from "@/components/inline-try-again"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Search,
  Clock,
  Check,
  CheckCircle,
  AlertCircle,
  Stethoscope,
  User,
  UserPen,
  ReceiptText,
  Plus,
  List,
  LayoutGrid,
  FilePenLine,
  FileText,
  Activity,
  Eye,
  History,
  Loader2,
  Settings,
  SlidersHorizontal,
  Info,
  ChevronDown,
  X,
  Ban,
  RotateCcw,
  Database,
  Calendar,
  Package,
  Shield,
  FlaskConical,
  Flag,
  Play,
  PauseCircle,
} from "lucide-react"
import { GET_CLINICAL_FLAGS_QUERY, type ClinicalFlagItem } from "@/hooks/clinical-flags/hooks"
import { toast } from "react-toastify"
import { hasRole } from "@/lib/role-utils"
import { getDashboardQueueTabs } from "@/lib/dashboard-queue-tabs"
import { listExaminations, listLabOrdersByVisit, listLabQueue, type LabExamination } from "@/lib/medlab-client"
import { openInvoicePreview, resolveInvoiceUrl } from "@/lib/invoice-utils"
const BillingPreviewSheet = dynamic(
  () => import("@/components/billing/billing-preview-sheet").then((m) => m.BillingPreviewSheet),
  { ssr: false }
)
const VisitSettingsPanel = dynamic(
  () => import("@/components/manager/visit-settings-panel").then((m) => m.VisitSettingsPanel),
  { ssr: false }
)
import {
  getPatientAge,
  getPatientDisplayName,
  formatPatientGender,
  getPatientPhone,
} from "@/lib/patient-display-utils"
import { canDischargeVisit as canDischargeVisitUtil } from "@/lib/visit-product-utils"
import {
  isClinicianNeedsMe,
  isClinicianInCare,
  isClinicianOnHold,
  isVisitDischarged,
  isVisitReturnedFromBilling,
  getVisitFlowBadges,
} from "@/lib/visit-flow-utils"
import {
  DashboardFilterPopover,
  type AnswersFilterType,
  type GenderFilterType,
  type AgeRangeType,
} from "@/components/dashboard/dashboard-filter-card"
import { useInsurances } from "@/hooks/insurances/hooks"
import {
  isLabVisitDepartment,
  getLabDeptsForVisit,
  isLabCompleted as isLabCompletedUtil,
  isLabOnHold as isLabOnHoldUtil,
  isLabInCare as isLabInCareUtil,
  isLabNeedsMe as isLabNeedsMeUtil,
  type MedlabRequestSummaryItem,
} from "@/lib/lab-queue-utils"

function VisitDateLabel({ visitDate }: { visitDate: string }) {
  const [showFull, setShowFull] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const dateObj = new Date(visitDate)
  const isValid = !Number.isNaN(dateObj.getTime())

  const formatRelative = () => {
    if (!isValid) return String(visitDate || "")
    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const yesterdayStart = new Date(todayStart)
    yesterdayStart.setDate(yesterdayStart.getDate() - 1)

    if (dateObj >= todayStart) {
      const diffMs = Math.max(0, now.getTime() - dateObj.getTime())
      const diffMins = Math.floor(diffMs / 60000)
      if (diffMins < 1) return "Just now"
      if (diffMins < 60) return `${diffMins}m ago`
      const diffHours = Math.floor(diffMins / 60)
      return `${diffHours}hr ago`
    }
    if (dateObj >= yesterdayStart) {
      return "Yesterday"
    }
    return dateObj.toLocaleDateString()
  }

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    setShowFull(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setShowFull(false)
    }, 2000)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title="Click to view exact date & time"
      className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors truncate cursor-pointer text-left"
    >
      {showFull && isValid ? dateObj.toLocaleString() : formatRelative()}
    </button>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const { doctor } = useAuth()
  const apolloClient = useApolloClient()
  const { visits, loading, error, refetch: refetchVisits } = useVisits()
  const { insurances: clinicInsurances, loading: insurancesLoading } = useInsurances({ supportedByClinic: true })
  const [visitsTakingLonger, setVisitsTakingLonger] = useState(false)
  const [, setClockTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setClockTick((t) => t + 1), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const [isMounted, setIsMounted] = useState(false)
  const [viewMode, setViewMode] = useState<"list" | "grid">("grid")
  const [showMetrics] = useState(false)
  const { stats: dashboardStats, loading: dashboardStatsLoading } =
    useDashboardStats(1, {
      skip: true,
    })
  const { updateDepartmentStatus } = useUpdateVisitDepartmentStatus()
  const { changeVisitDepartmentProfile } = useChangeVisitDepartmentProfile()
  const { consultVisit } = useConsultVisit()
  const { completeVisit } = useCompleteVisit()
  const { cancelVisit } = useCancelVisit()
  const { generateInvoice } = useGenerateInvoice()
  const [getVisitBillings] = useLazyQuery(GET_BILL_BY_VISIT_QUERY)
  const [finaliseVisitMutation, { loading: finalisingVisit }] = useMutation(
    FINALISE_VISIT_MUTATION,
    {
      onCompleted: (data) => {
        if (data?.finaliseVisit?.status === "SUCCESS") {
          toast.success("Visit finalised successfully")
          void refetchVisits()
        } else {
          toast.error(data?.finaliseVisit?.message || "Failed to finalise visit")
        }
      },
      onError: (error) => {
        toast.error(error.message || "Failed to finalise visit")
      },
    },
  )
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewVisitBilling, setPreviewVisitBilling] =
    useState<VisitBilling | null>(null)
  const [previewDepartmentId, setPreviewDepartmentId] = useState<string | null>(
    null,
  )
  const [previewVisit, setPreviewVisit] = useState<Visit | null>(null)
  const [previewStartedAt, setPreviewStartedAt] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("dashboard_activeTab") || "all"
    }
    return "all"
  })
  const [answersFilter, setAnswersFilter] = useState<AnswersFilterType>("all")
  const [genderFilter, setGenderFilter] = useState<GenderFilterType>("all")
  const [selectedInsuranceIds, setSelectedInsuranceIds] = useState<string[]>([])
  const [isPrivateOnly, setIsPrivateOnly] = useState<boolean>(false)
  const [ageRange, setAgeRange] = useState<AgeRangeType>("all")
  const [customAgeMin, setCustomAgeMin] = useState<string>("")
  const [customAgeMax, setCustomAgeMax] = useState<string>("")
  const [dobFilter, setDobFilter] = useState<string>("")
  const [searchAllHistorical, setSearchAllHistorical] = useState(false)
  const [backendHistoricalVisits, setBackendHistoricalVisits] = useState<Visit[]>([])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (answersFilter !== "all") count++
    if (genderFilter !== "all") count++
    if (isPrivateOnly || selectedInsuranceIds.length > 0) count++
    if (ageRange !== "all" || dobFilter.trim() !== "") count++
    if (searchAllHistorical) count++
    return count
  }, [answersFilter, genderFilter, isPrivateOnly, selectedInsuranceIds, ageRange, dobFilter, searchAllHistorical])

  const handleResetFilters = () => {
    setAnswersFilter("all")
    setGenderFilter("all")
    setSelectedInsuranceIds([])
    setIsPrivateOnly(false)
    setAgeRange("all")
    setCustomAgeMin("")
    setCustomAgeMax("")
    setDobFilter("")
    setSearchAllHistorical(false)
  }
  const [mobileSearchActive, setMobileSearchActive] = useState(false)
  const [compactSearchExpanded, setCompactSearchExpanded] = useState(false)
  const [compactToolsExpanded, setCompactToolsExpanded] = useState(false)
  const [showMobileActionSheet, setShowMobileActionSheet] = useState(false)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedViewMode = localStorage.getItem("dashboard_viewMode")
      if (storedViewMode === "list" || storedViewMode === "grid") {
        setViewMode(storedViewMode)
      }
      setIsMounted(true)

      const handleViewModeChanged = (e: Event) => {
        const detail = (e as CustomEvent<"list" | "grid">).detail
        if (detail === "list" || detail === "grid") {
          setViewMode(detail)
        }
      }
      window.addEventListener("dashboard:viewModeChanged", handleViewModeChanged)
      return () => window.removeEventListener("dashboard:viewModeChanged", handleViewModeChanged)
    }
  }, [])
  useEffect(() => {
    if (isMounted && typeof window !== "undefined") {
      localStorage.setItem("dashboard_viewMode", viewMode)
    }
  }, [viewMode, isMounted])
  const [printingVisitId, setPrintingVisitId] = useState<string | null>(null)
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null)
  const [navigatingVisitId, setNavigatingVisitId] = useState<string | null>(null)
  const [editPatientModalOpen, setEditPatientModalOpen] = useState(false)
  const [selectedPatientForEdit, setSelectedPatientForEdit] = useState<Patient | null>(null)

  useEffect(() => {
    if (!loading) {
      setVisitsTakingLonger(false)
      return
    }

    const timeout = window.setTimeout(() => setVisitsTakingLonger(true), 5000)
    return () => window.clearTimeout(timeout)
  }, [loading])

  // Clear a pending action if the user returns to this tab before navigation completes.
  useEffect(() => {
    if (!navigatingVisitId) return
    const handleFocus = () => setNavigatingVisitId(null)
    window.addEventListener("focus", handleFocus)
    return () => {
      window.removeEventListener("focus", handleFocus)
    }
  }, [navigatingVisitId])
  const roles = ((doctor as unknown as { roles?: string[] } | null)?.roles ||
    []) as string[]
  const userDepartments = ((
    doctor as unknown as {
      departments?: Array<{ id: string; name?: string }>
    } | null
  )?.departments || []) as Array<{ id: string; name?: string }>
  const legacyUserDepartment = (
    doctor as unknown as { department?: { id: string; name: string } } | null
  )?.department
  const userDepartmentIds =
    userDepartments.length > 0
      ? userDepartments.map((dept) => String(dept.id || "")).filter(Boolean)
      : legacyUserDepartment?.id
        ? [String(legacyUserDepartment.id)]
        : []
  const hasReceptionistRole =
    roles.includes("RECEPTIONIST") || roles.includes("RECEPTION")
  const hasFinanceRole = roles.includes("FINANCE")
  const hasManagerRole = hasRole(roles, "MANAGER")
  const hasAdminRole = hasRole(roles, "ADMIN")
  const hasNurseRole =
    roles.includes("NURSE") || roles.includes("NURSING") || roles.includes("TRIAGE")
  const hasConsultationRole = roles.some((role) =>
    ["DOCTOR", "OPHTHALMOLOGIST", "SPECIALIST", "ADMIN"].includes(role),
  )
  const hasClinicianOrDoctorRole = roles.some((role) =>
    ["CLINICIAN", "DOCTOR"].includes(role),
  )
  const hasLabRole =
    hasRole(roles, "LAB_TECHNICIAN") || hasRole(roles, "LAB_MANAGER")
  const [medlabRequestsByVisit, setMedlabRequestsByVisit] = useState<
    Record<string, MedlabRequestSummaryItem[]>
  >({})
  const [clinicalFlagsByVisit, setClinicalFlagsByVisit] = useState<
    Record<string, ClinicalFlagItem[]>
  >({})
  const checkedFlagsVisitsRef = useRef<Set<string>>(new Set())
  const checkedMedlabVisitsRef = useRef<Set<string>>(new Set())
  const examMapRef = useRef<Map<string, LabExamination> | null>(null)
  const isReceptionistOnly =
    hasReceptionistRole &&
    !hasClinicianOrDoctorRole &&
    !hasLabRole &&
    !hasFinanceRole &&
    !hasNurseRole
  const canEditConsultationAnswers =
    hasClinicianOrDoctorRole && !hasLabRole && !hasManagerRole && !hasAdminRole
  const canViewPatientHistory = hasRole(roles, "CLINICIAN")
  // Billables visibility: detailed product names, counts, and items to bill are only visible to FINANCE, ADMIN, and MANAGER
  const canSeeBillables = hasFinanceRole || hasManagerRole || hasAdminRole
  // Products visibility: Receptionists cannot see products. Visible to CLINICIAN, DOCTOR, LAB, NURSE, FINANCE, ADMIN, MANAGER
  const canSeeProducts =
    !isReceptionistOnly &&
    (!hasReceptionistRole || hasFinanceRole || hasManagerRole || hasAdminRole || hasClinicianOrDoctorRole || hasLabRole || hasNurseRole)
  // All departments can see that a patient is in billing
  const canSeeBillingInfo = true
  const canSeeConsultButton = !isReceptionistOnly
  // Bill button: Finance role always sees billing, regardless of other roles
  const canSeeBillButton = hasFinanceRole
  // Add Department: only Receptionists can route a patient to a new department
  const canSeeAddDepartment = hasReceptionistRole
  const canSeeEditPatient = hasReceptionistRole || hasAdminRole || hasManagerRole
  const canSeeRegisterAndCreate = hasReceptionistRole
  const canSeeVisitActionButtons = !isReceptionistOnly
  // Discharge button: visible to FINANCE, MANAGER, and ADMIN when all departments are completed/finalised
  const canSeeDischargeButton = hasFinanceRole || hasManagerRole || hasAdminRole
  // Duration & Department times visibility: Manager, Admin, and Receptionist can see all department times,
  // while other users can only see time spent in their own assigned department.
  const canViewAllDeptTimes =
    hasManagerRole || hasAdminRole || hasReceptionistRole
  const isUserDept = (deptId?: string | null) => {
    if (!deptId) return false
    return userDepartmentIds.includes(String(deptId))
  }

  // Unread note visibility: if a visit is completed or finalised,
  // no unread note badges or counts are shown anywhere.
  const canSeeUnreadNotesForDept = (visit: Visit, dept: any) => {
    const isTerminalVisit =
      visit.status === "COMPLETED" ||
      visit.status === "FINALISED"
    if (isTerminalVisit) return false
    return true
  }

  const hasNonClinicianNonFinanceRoles = roles.some((r) =>
    ["RECEPTION", "RECEPTIONIST", "NURSE", "NURSING", "MANAGER", "ADMIN", "CLINIC_ADMIN", "STAFF"].includes(r)
  )
  const isSingleRoleClinician = hasClinicianOrDoctorRole && !hasFinanceRole && !hasNonClinicianNonFinanceRoles
  const isSingleRoleFinance = hasFinanceRole && !hasClinicianOrDoctorRole && !hasNonClinicianNonFinanceRoles
  const isSingleRoleNurse =
    hasNurseRole &&
    !hasClinicianOrDoctorRole &&
    !hasFinanceRole &&
    !hasReceptionistRole &&
    !hasManagerRole &&
    !hasAdminRole
  const isMultiRoleWithFinance = hasFinanceRole && (hasClinicianOrDoctorRole || hasNonClinicianNonFinanceRoles)
  const isMultiRoleWithClinician = hasClinicianOrDoctorRole && (hasFinanceRole || hasNonClinicianNonFinanceRoles)
  const canQueryAnswerState =
    (hasClinicianOrDoctorRole || hasManagerRole || hasAdminRole) &&
    !isReceptionistOnly &&
    !isSingleRoleFinance

  const isClinicianProcessorForDept = (dept: any) => {
    if (!dept) return false
    const processors = (dept as any).processors || []
    const isAssignedProcessor = processors.some(
      (p: any) => String(p?.id || "") === String(doctor?.id || ""),
    )
    const isDeptMember = userDepartmentIds.includes(
      String(dept.department?.id || dept.id || ""),
    )
    return isAssignedProcessor || isDeptMember
  }

  const canUserSeeDeptAnswerStatus = (dept: any) => {
    if (isReceptionistOnly || isSingleRoleFinance) return false
    if (hasManagerRole || hasAdminRole) return true
    if (hasClinicianOrDoctorRole) {
      return isClinicianProcessorForDept(dept)
    }
    return false
  }

  const isDeptFinalized = (d: any) => {
    if (!d) return false
    if (Boolean(d.hasFinalizedConsultationAnswers)) return true
    const st = String(d.status || "").toUpperCase()
    if (st === "FINALISED") return true
    const ansSt = String(d.answer?.status || "").toUpperCase()
    if (ansSt === "FINAL" || ansSt === "SUBMITTED") return true
    return false
  }

  const getVisitClinicianDepartment = (visit: Visit) => {
    return (
      flattenVisitDepartments(visit.departments || []).find((dept) => {
        return isClinicianProcessorForDept(dept)
      }) || null
    )
  }

  const getVisitAnswerState = (visit: Visit) => {
    if (visit.status === "CANCELLED") {
      return { isFinalised: false, hasDraft: false, isPending: false }
    }

    const nonCancelledDepts = (visit.departments || []).filter(
      (d) => d.status !== "CANCELLED",
    )
    if (nonCancelledDepts.length === 0) {
      return { isFinalised: false, hasDraft: false, isPending: false }
    }

    const clinicianDepts = nonCancelledDepts.filter((d) => isClinicianProcessorForDept(d))
    const targetDepts = clinicianDepts.length > 0 ? clinicianDepts : nonCancelledDepts

    const isFinalised = targetDepts.some(isDeptFinalized) || nonCancelledDepts.some(isDeptFinalized)
    const hasDraft =
      !isFinalised &&
      (targetDepts.some((d) => Boolean(d.answerId)) ||
        nonCancelledDepts.some((d) => Boolean(d.answerId)))

    return {
      isFinalised,
      hasDraft,
      isPending: !isFinalised,
    }
  }

  const isClinicianNew = (visit: Visit) => {
    if (visit.status === "COMPLETED" || visit.status === "CANCELLED") return false
    return flattenVisitDepartments(visit.departments || []).some((dept) => {
      const deptId = String(dept?.department?.id || dept?.id || "")
      if (!deptId || !userDepartmentIds.includes(deptId)) return false
      if (dept.status === "FINALISED" || dept.status === "CANCELLED" || dept.status === "COMPLETED") return false
      if (dept.status === "PENDING") return true
      const processors = (dept as any).processors || []
      const isAssignedToMe = processors.some((p: any) => String(p?.id || "") === String(doctor?.id || ""))
      return !isAssignedToMe
    })
  }

  const isClinicianInProgress = (visit: Visit) => {
    if (visit.status === "COMPLETED" || visit.status === "CANCELLED") return false
    return flattenVisitDepartments(visit.departments || []).some((dept) => {
      const deptId = String(dept?.department?.id || dept?.id || "")
      if (!deptId || !userDepartmentIds.includes(deptId)) return false
      if (dept.status === "FINALISED" || dept.status === "CANCELLED" || dept.status === "COMPLETED") return false
      if (dept.status === "PENDING") return false
      const processors = (dept as any).processors || []
      return processors.some((p: any) => String(p?.id || "") === String(doctor?.id || ""))
    })
  }

  const isFinanceNew = (visit: Visit) => {
    if (isVisitDischarged(visit) || visit.status === "CANCELLED") return false
    return visit.departments?.some((d) => d.status === "BILLING") || visitHasUnbilledProducts(visit)
  }

  const isFinanceOutstanding = (visit: Visit) => {
    if (isVisitDischarged(visit) || visit.status === "CANCELLED") return false
    if (isFinanceNew(visit)) return false
    const depts = visit.departments || []
    const hasOutstandingAmt = depts.some((d) => {
      const ibs = (d as any).billing?.insuranceBillings || []
      const deptOutstanding = Number((d as any).billing?.outstandingAmount ?? 0)
      return deptOutstanding > 0 || ibs.some((ib: any) => Number(ib.outstandingAmount ?? 0) > 0)
    })
    if (hasOutstandingAmt) return true
    return visit.status === "IN_PROGRESS"
  }

  const isFinanceInProgress = (visit: Visit) => {
    return isFinanceOutstanding(visit)
  }

  const isVisitBilling = (visit: Visit) => {
    return isFinanceNew(visit)
  }

  const isVisitConsultation = (visit: Visit) => {
    return isClinicianNew(visit)
  }

  const isNurseNew = (visit: Visit) => {
    if (isVisitDischarged(visit) || visit.status === "CANCELLED") return false
    const activeDepts = (visit.departments || []).filter(
      (d) => d.status !== "CANCELLED" && d.status !== "COMPLETED" && d.status !== "FINALISED",
    )
    if (activeDepts.length === 0) return true
    return activeDepts.some((d) => {
      const name = String(d?.department?.name || "").toLowerCase()
      return name.includes("triage") || name.includes("nurs")
    })
  }

  const isNurseInProgress = (visit: Visit) => {
    if (isVisitDischarged(visit) || visit.status === "CANCELLED") return false
    if (isNurseNew(visit)) return false
    return visit.status === "IN_PROGRESS" || visit.status === "CREATED"
  }

  const isVisitCompleted = (visit: Visit) => {
    return isVisitDischarged(visit)
  }

  const isVisitInProgress = (visit: Visit) => {
    if (isVisitDischarged(visit) || visit.status === "CANCELLED") return false
    const activeDepts = (visit.departments || []).filter((d) => d.status !== "CANCELLED")
    if (activeDepts.length === 0) return false
    return visit.status === "CREATED" || visit.status === "IN_PROGRESS" || (visit.status as string) === "BILLING" || hasUnbilledItems(visit)
  }

  const availableTabs = useMemo(() => {
    return getDashboardQueueTabs({
      hasReceptionistRole,
      hasNurseRole,
      hasFinanceRole,
      hasClinicianOrDoctorRole,
      hasLabRole,
    })
  }, [hasClinicianOrDoctorRole, hasFinanceRole, hasLabRole, hasNurseRole, hasReceptionistRole])

  useEffect(() => {
    if (!doctor?.id) return
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === statusFilter)) {
      setStatusFilter(availableTabs[0].id)
    }
  }, [doctor?.id, availableTabs, statusFilter])

  useEffect(() => {
    if (!doctor?.id || typeof window === "undefined") return
    if (availableTabs.some((t) => t.id === statusFilter)) {
      localStorage.setItem("dashboard_activeTab", statusFilter)
    }
  }, [doctor?.id, availableTabs, statusFilter])

  const toolbarContainerRef = useRef<HTMLDivElement>(null)
  const toolbarPillRef = useRef<HTMLDivElement>(null)
  const restingPillWidthRef = useRef<number | null>(null)
  const [visibleTabLabelCount, setVisibleTabLabelCount] = useState<number>(4)
  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null)
  const hoverLeaveTimerRef = useRef<number | null>(null)
  const isToolbarSearchExpanded = compactSearchExpanded || searchQuery.trim().length > 0

  const handleTabHoverEnter = useCallback((tabId: string) => {
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current)
      hoverLeaveTimerRef.current = null
    }
    setHoveredTabId(tabId)
  }, [])

  const handleTabHoverLeave = useCallback(() => {
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current)
    }
    hoverLeaveTimerRef.current = window.setTimeout(() => {
      setHoveredTabId(null)
      hoverLeaveTimerRef.current = null
    }, 90)
  }, [])

  useEffect(() => {
    return () => {
      if (hoverLeaveTimerRef.current !== null) {
        window.clearTimeout(hoverLeaveTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const el = toolbarContainerRef.current
    if (!el) return

    const recompute = () => {
      restingPillWidthRef.current = null
      const containerWidth = el.clientWidth
      // Account for px-12 / px-14 clearance on left and right floating header buttons
      const horizontalClearance = containerWidth < 640 ? 96 : 112
      const availableBarWidth = Math.max(0, containerWidth - horizontalClearance)
      const reservedToolsWidth = isToolbarSearchExpanded ? 240 : containerWidth < 768 ? 56 : 100
      const tabCount = Math.max(1, availableTabs.length)
      const remainingForTabs = availableBarWidth - reservedToolsWidth - 20
      const allFitWidth = tabCount * 62 + tabCount * 88
      if (remainingForTabs >= allFitWidth) {
        setVisibleTabLabelCount(tabCount)
      } else {
        // Reserve room for active + hovered labels so all tab icons stay visible without clipping
        const extraForStaticLabels = remainingForTabs - tabCount * 62 - 170
        const maxLabels = Math.max(0, Math.floor(extraForStaticLabels / 90))
        setVisibleTabLabelCount(Math.min(2, maxLabels))
      }
    }

    recompute()
    const observer = new ResizeObserver(recompute)
    observer.observe(el)
    return () => observer.disconnect()
  }, [availableTabs.length, isToolbarSearchExpanded])

  useEffect(() => {
    if (!hoveredTabId && !isToolbarSearchExpanded && toolbarPillRef.current) {
      restingPillWidthRef.current = toolbarPillRef.current.offsetWidth
    }
  }, [hoveredTabId, isToolbarSearchExpanded, visibleTabLabelCount, availableTabs.length])

  // Historical Discharged / Completed Visits Infinite Continuous Loading
  const [getOlderCompletedVisits, { loading: loadingOlderCompleted }] = useLazyQuery(VISITS_QUERY, {
    fetchPolicy: "network-only",
  })
  const [completedPage, setCompletedPage] = useState(0)
  const [hasMoreCompleted, setHasMoreCompleted] = useState(true)
  const [extraCompletedVisits, setExtraCompletedVisits] = useState<Visit[]>([])
  const isFetchingCompletedRef = useRef(false)

  const fetchNextCompletedPage = async (pageToFetch: number) => {
    if (isFetchingCompletedRef.current) return
    if (!hasMoreCompleted && pageToFetch > 0) return
    isFetchingCompletedRef.current = true
    try {
      let minAge: number | undefined
      let maxAge: number | undefined
      if (ageRange === "pediatric") {
        minAge = 0
        maxAge = 17
      } else if (ageRange === "adult") {
        minAge = 18
        maxAge = 64
      } else if (ageRange === "senior") {
        minAge = 65
      } else if (ageRange === "custom") {
        if (customAgeMin.trim()) {
          const parsed = parseInt(customAgeMin.trim(), 10)
          if (!Number.isNaN(parsed)) minAge = parsed
        }
        if (customAgeMax.trim()) {
          const parsed = parseInt(customAgeMax.trim(), 10)
          if (!Number.isNaN(parsed)) maxAge = parsed
        }
      }

      const res = await getOlderCompletedVisits({
        variables: {
          input: {
            status: "COMPLETED",
            patientName: searchQuery.trim() || undefined,
            answersFilter:
              canQueryAnswerState && answersFilter !== "all"
                ? answersFilter
                : undefined,
            gender:
              genderFilter !== "all" ? (genderFilter as any) : undefined,
            dob: dobFilter.trim() || undefined,
            minAge,
            maxAge,
            insuranceId: selectedInsuranceIds.length === 1 ? selectedInsuranceIds[0] : undefined,
            insuranceIds: selectedInsuranceIds.length > 0 ? selectedInsuranceIds : undefined,
            isPrivateOnly: isPrivateOnly ? true : undefined,
            page: pageToFetch,
            size: 20,
          },
        },
      })
      const fetchedRaw = (res.data?.visits?.data || []) as any[]
      const totalPages = res.data?.visits?.pagination?.totalPages || 0
      if (pageToFetch >= totalPages - 1 || fetchedRaw.length === 0) {
        setHasMoreCompleted(false)
      }
      const mapped: Visit[] = fetchedRaw.map((v) => {
        const m = mapGqlVisitListItem(v)
        m.vitalSigns = normalizeVisitVitalSigns(v.vitalSigns || [])
        return m
      })
      setExtraCompletedVisits((prev) => {
        if (pageToFetch === 0) return mapped
        const existingIds = new Set(prev.map((v) => v.id))
        const combined = [...prev]
        for (const item of mapped) {
          if (!existingIds.has(item.id)) {
            combined.push(item)
            existingIds.add(item.id)
          }
        }
        return combined
      })
      setCompletedPage(pageToFetch)
    } catch (err) {
      console.error("Failed to fetch older completed visits:", err)
    } finally {
      isFetchingCompletedRef.current = false
    }
  }

  // When switching to COMPLETED tab or changing filters while on COMPLETED tab, ensure fresh completed visits are loaded
  useEffect(() => {
    if (statusFilter === "COMPLETED") {
      setExtraCompletedVisits([])
      setCompletedPage(0)
      setHasMoreCompleted(true)
      void fetchNextCompletedPage(0)
    }
  }, [
    statusFilter,
    answersFilter,
    genderFilter,
    selectedInsuranceIds,
    isPrivateOnly,
    ageRange,
    customAgeMin,
    customAgeMax,
    dobFilter,
    canQueryAnswerState,
  ])

  // Sentinel ref for automatic continuous scroll loading via IntersectionObserver
  const completedSentinelRef = useRef<HTMLDivElement | null>(null)

  // IntersectionObserver for seamless auto-fetching as user scrolls near the bottom of Discharged visits
  useEffect(() => {
    if (statusFilter !== "COMPLETED" || !hasMoreCompleted) return
    const sentinel = completedSentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries
        if (entry.isIntersecting && !isFetchingCompletedRef.current && hasMoreCompleted) {
          void fetchNextCompletedPage(completedPage + 1)
        }
      },
      { root: null, rootMargin: "350px", threshold: 0.05 }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [statusFilter, completedPage, hasMoreCompleted])

  const handleVisitsContainerScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (statusFilter !== "COMPLETED" || !hasMoreCompleted || isFetchingCompletedRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    if (scrollHeight - scrollTop - clientHeight < 300) {
      void fetchNextCompletedPage(completedPage + 1)
    }
  }

  // Deep Historical Backend Search Query
  const [fetchHistoricalVisits, { loading: loadingHistoricalSearch }] = useLazyQuery(VISITS_QUERY, {
    fetchPolicy: "network-only",
  })

  useEffect(() => {
    const shouldFetch = searchAllHistorical || (statusFilter === "COMPLETED" && Boolean(searchQuery.trim()))
    if (!shouldFetch) {
      if (!searchAllHistorical) {
        setBackendHistoricalVisits([])
      }
      return
    }

    let isMounted = true
    const doFetch = async () => {
      try {
        let minAge: number | undefined
        let maxAge: number | undefined
        if (ageRange === "pediatric") {
          minAge = 0
          maxAge = 17
        } else if (ageRange === "adult") {
          minAge = 18
          maxAge = 64
        } else if (ageRange === "senior") {
          minAge = 65
        } else if (ageRange === "custom") {
          if (customAgeMin.trim()) {
            const parsed = parseInt(customAgeMin.trim(), 10)
            if (!Number.isNaN(parsed)) minAge = parsed
          }
          if (customAgeMax.trim()) {
            const parsed = parseInt(customAgeMax.trim(), 10)
            if (!Number.isNaN(parsed)) maxAge = parsed
          }
        }

        const res = await fetchHistoricalVisits({
          variables: {
            input: {
              patientName: searchQuery.trim() || undefined,
              status:
                statusFilter !== "all" &&
                statusFilter !== "NEW" &&
                statusFilter !== "BILLING" &&
                statusFilter !== "CONSULTATION"
                  ? (statusFilter as any)
                  : undefined,
              answersFilter:
                canQueryAnswerState && answersFilter !== "all"
                  ? answersFilter
                  : undefined,
              gender:
                genderFilter !== "all" ? (genderFilter as any) : undefined,
              dob: dobFilter.trim() || undefined,
              minAge,
              maxAge,
              insuranceId: selectedInsuranceIds.length === 1 ? selectedInsuranceIds[0] : undefined,
              insuranceIds: selectedInsuranceIds.length > 0 ? selectedInsuranceIds : undefined,
              isPrivateOnly: isPrivateOnly ? true : undefined,
              recentDays: 0, // 0 = all historical records from backend
              page: 0,
              size: 50,
            },
          },
        })
        if (!isMounted) return
        const raw = (res.data?.visits?.data || []) as any[]
        const mapped: Visit[] = raw.map((v) => {
          const m = mapGqlVisitListItem(v)
          m.vitalSigns = normalizeVisitVitalSigns(v.vitalSigns || [])
          return m
        })
        setBackendHistoricalVisits(mapped)
      } catch (err) {
        console.error("Historical visits query error:", err)
      }
    }

    // Immediate execution when toggling filter or tab, minimal debounce for typing
    const delay =
      searchQuery.trim() ||
      dobFilter.trim() ||
      customAgeMin.trim() ||
      customAgeMax.trim()
        ? 150
        : 0
    if (delay === 0) {
      void doFetch()
      return () => {
        isMounted = false
      }
    }

    const timer = setTimeout(doFetch, delay)
    return () => {
      isMounted = false
      clearTimeout(timer)
    }
  }, [
    searchAllHistorical,
    searchQuery,
    statusFilter,
    answersFilter,
    genderFilter,
    selectedInsuranceIds,
    isPrivateOnly,
    ageRange,
    customAgeMin,
    customAgeMax,
    dobFilter,
    canQueryAnswerState,
    fetchHistoricalVisits,
  ])
  // Modal states
  const [showPatientRegistrationModal, setShowPatientRegistrationModal] =
    useState(false)
  const [showVisitCreationModal, setShowVisitCreationModal] = useState(false)
  const [registeredPatientId, setRegisteredPatientId] = useState<string | null>(
    null,
  )
  const [locallyCreatedVisits, setLocallyCreatedVisits] = useState<Visit[]>([])
  const [addDepartmentModalOpen, setAddDepartmentModalOpen] = useState(false)
  const [selectedVisitForDepartment, setSelectedVisitForDepartment] =
    useState<Visit | null>(null)
  const [profileDialogOpen, setProfileDialogOpen] = useState(false)
  const [profileDialogVisit, setProfileDialogVisit] = useState<Visit | null>(null)
  const [profileDialogLoading, setProfileDialogLoading] = useState(false)
  const [profileDialogProfiles, setProfileDialogProfiles] = useState<DepartmentProfile[]>([])
  const [previewConsultationOpen, setPreviewConsultationOpen] = useState(false)
  const [previewConsultationContext, setPreviewConsultationContext] = useState<{
    answerId: string | null
    departmentName: string
    patientName: string
    visitId: string | null
    visitDepartmentId: string | null
    visitDepartment: Visit["departments"][number] | null
    previewStartedAt: number
  } | null>(null)
  const [patientHistoryOpen, setPatientHistoryOpen] = useState(false)
  const [patientHistoryVisit, setPatientHistoryVisit] = useState<Visit | null>(
    null,
  )
  const [settingsVisit, setSettingsVisit] = useState<Visit | null>(null)
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)
  const [departmentToCancel, setDepartmentToCancel] = useState<{
    visit: Visit
    dept: any
  } | null>(null)
  const [cancelingDept, setCancelingDept] = useState(false)
  const [departmentToUncancel, setDepartmentToUncancel] = useState<{
    visit: Visit
    dept: any
  } | null>(null)
  const [uncancelingDept, setUncancelingDept] = useState(false)
  const [visitToCancel, setVisitToCancel] = useState<Visit | null>(null)
  const [cancelingVisit, setCancelingVisit] = useState(false)

  const canUserCancelDepartment = (dept: any, visit?: Visit) => {
    if (!dept || !dept.id) return false
    const status = String(dept.status || "").toUpperCase()
    if (status === "COMPLETED" || status === "FINALISED" || status === "CANCELLED") return false

    const hasActiveChild = (dept.childVisitDepartments || []).some(
      (c: any) => String(c?.status || "").toUpperCase() !== "CANCELLED",
    )
    if (hasActiveChild) return false

    const isRootDept = !dept.parentVisitDepartmentId
    if (isRootDept && visit?.id && (medlabRequestsByVisit[visit.id] || []).length > 0) {
      return false
    }

    const canRoleCancel = hasReceptionistRole || hasFinanceRole || hasManagerRole || hasAdminRole
    if (!canRoleCancel) return false

    if (!hasManagerRole && !hasAdminRole) {
      const deptProducts = dept.products || []
      if (deptProducts.length > 0) return false
      if (dept.billingSnapshot && dept.billingSnapshot.status === "BILLED") return false
    }
    return true
  }

  const canUserUncancelDepartment = (visit: Visit, dept: any) => {
    if (!dept || !dept.id || !visit || !visit.id) return false
    const visitStatus = String(visit.status || "").toUpperCase()
    if (visitStatus === "COMPLETED" || visitStatus === "FINALISED" || visitStatus === "CANCELLED") {
      return false
    }
    const deptStatus = String(dept.status || "").toUpperCase()
    if (deptStatus !== "CANCELLED") return false

    const canRoleUncancel =
      hasReceptionistRole ||
      hasFinanceRole ||
      hasManagerRole ||
      hasAdminRole ||
      hasNurseRole ||
      hasClinicianOrDoctorRole
    return canRoleUncancel
  }

  const canUserCancelWholeVisit = (visit: Visit) => {
    if (!visit || !visit.id) return false
    if (visit.status === "COMPLETED" || visit.status === "FINALISED" || visit.status === "CANCELLED") {
      return false
    }
    const canRoleCancel = hasReceptionistRole || hasFinanceRole || hasManagerRole || hasAdminRole
    if (!canRoleCancel) return false

    if (countBilledProducts(visit) > 0 || countUnbilledProducts(visit) > 0) {
      return false
    }
    if (visitHasBillableProducts(visit)) {
      return false
    }
    const allDepts = flattenVisitDepartments(visit.departments || [])
    const hasCompletedDept = allDepts.some((d: any) => d.status === "COMPLETED" || d.status === "FINALISED")
    if (hasCompletedDept) return false

    return true
  }

  const handleConfirmCancelDepartment = async () => {
    if (!departmentToCancel || cancelingDept) return
    setCancelingDept(true)
    try {
      const res = await updateDepartmentStatus(departmentToCancel.dept.id, "CANCELLED")
      if (res?.status === "SUCCESS") {
        toast.success(`${departmentToCancel.dept.department?.name || "Department"} cancelled successfully`)
        await refetchVisits()
      } else {
        toast.error(res?.message || "Failed to cancel department")
      }
    } catch (err: any) {
      console.error("Cancel department error:", err)
      toast.error(err?.message || "Failed to cancel department")
    } finally {
      setCancelingDept(false)
      setDepartmentToCancel(null)
    }
  }

  const handleConfirmUncancelDepartment = async () => {
    if (!departmentToUncancel || uncancelingDept) return
    setUncancelingDept(true)
    try {
      const res = await updateDepartmentStatus(departmentToUncancel.dept.id, "PENDING")
      if (res?.status === "SUCCESS") {
        toast.success(`${departmentToUncancel.dept.department?.name || "Department"} re-enabled successfully`)
        await refetchVisits()
      } else {
        toast.error(res?.message || "Failed to re-enable department")
      }
    } catch (err: any) {
      console.error("Re-enable department error:", err)
      toast.error(err?.message || "Failed to re-enable department")
    } finally {
      setUncancelingDept(false)
      setDepartmentToUncancel(null)
    }
  }

  const handleConfirmCancelVisit = async () => {
    if (!visitToCancel || cancelingVisit) return
    setCancelingVisit(true)
    try {
      const res = await cancelVisit(visitToCancel.id)
      if (res?.status === "SUCCESS") {
        toast.success("Visit cancelled successfully")
        await refetchVisits()
      } else {
        toast.error(res?.message || "Failed to cancel visit")
      }
    } catch (err: any) {
      console.error("Cancel visit error:", err)
      toast.error(err?.message || "Failed to cancel visit")
    } finally {
      setCancelingVisit(false)
      setVisitToCancel(null)
    }
  }

  const openVisitCreationModal = () => {
    setRegisteredPatientId(null)
    setShowVisitCreationModal(true)
  }
  const closeVisitCreationModal = () => {
    setShowVisitCreationModal(false)
    setRegisteredPatientId(null)
  }
  const hasUnbilledItems = (visit: Visit) => {
    if (visitProductsFullySettled(visit)) return false
    return visitHasUnbilledProducts(visit)
  }
  const hasNoBillables = (visit: Visit) => !visitHasBillableProducts(visit)
  const countUnbilledProducts = countUnbilledVisitProducts
  const countBilledProducts = countBilledVisitProducts
  const getUnbilledProductNames = getUnbilledVisitProductNames
  const getBilledProductNames = getBilledVisitProductNames
  const hasDepartmentReadyForBilling = visitHasDepartmentReadyForBilling
  const formatProductsToBillLabel = (count: number) => {
    if (count === 0) return "No products to bill"
    return count === 1 ? "1 product to bill" : `${count} products to bill`
  }
  const formatProductsBilledLabel = (count: number) => {
    if (count === 0) return "No products billed"
    return count === 1 ? "1 product billed" : `${count} products billed`
  }
  const canPreviewVisitInvoice = (visit: Visit) => {
    const isTerminal = visit.status === "COMPLETED" || visit.status === "FINALISED"
    if (isTerminal) return true
    const hasDeptEditing = (visit.departments || []).some((d: any) => d.status === "DEPARTMENT_EDITING")
    if (hasDeptEditing) return false
    if (hasNoBillables(visit)) return false
    return countUnbilledProducts(visit) === 0 && (countBilledProducts(visit) > 0 || visitProductsFullySettled(visit))
  }
  const getBillingDisplayStatus = (visit: Visit) => {
    const hasDeptEditing = (visit.departments || []).some((d: any) => d.status === "DEPARTMENT_EDITING")

    // If user does not have Finance, Admin, or Manager role, show clean status without billable item details/counts
    if (!canSeeBillables) {
      if (hasDeptEditing) return "In billing (Editing)"
      if (hasDepartmentReadyForBilling(visit)) return "In billing"
      const unbilledCount = countUnbilledProducts(visit)
      const billedCount = countBilledProducts(visit)
      if (
        visitProductsFullySettled(visit) ||
        (unbilledCount === 0 && billedCount > 0)
      ) {
        return "Billed"
      }
      if (hasNoBillables(visit) || (unbilledCount === 0 && billedCount === 0)) {
        return "No billing required"
      }
      return "In billing"
    }

    if (hasDeptEditing) return "Editing billing"
    if (hasDepartmentReadyForBilling(visit)) return "Ready for billing"
    const unbilledCount = countUnbilledProducts(visit)
    const billedCount = countBilledProducts(visit)
    const pendingConfirmations = countPendingOperatorConfirmations(visit)
    if (
      visitProductsFullySettled(visit) ||
      (unbilledCount === 0 && billedCount > 0)
    ) {
      if (pendingConfirmations > 0) {
        return `All products billed (${pendingConfirmations} pending confirmation)`
      }
      return "All products billed"
    }

    if (hasNoBillables(visit)) return formatProductsToBillLabel(0)
    if (unbilledCount > 0 && billedCount > 0) {
      const base = `${formatProductsToBillLabel(unbilledCount)} · ${billedCount} billed`
      return pendingConfirmations > 0 ? `${base} (${pendingConfirmations} pending)` : base
    }

    const base = formatProductsToBillLabel(unbilledCount)
    return pendingConfirmations > 0 ? `${base} (${pendingConfirmations} pending)` : base
  }
  const renderBillingTooltipContent = (
    visit: Visit,
    unbilledCount: number,
    unbilledNames: string[],
    billedCount: number,
    billedNames: string[],
    departmentsReady: string[],
  ) => {
    if (!canSeeBillables) {
      const hasDeptEditing = (visit.departments || []).some((d: any) => d.status === "DEPARTMENT_EDITING")
      const isReady = departmentsReady.length > 0 || hasDepartmentReadyForBilling(visit)
      const isBilled = visitProductsFullySettled(visit) || (unbilledCount === 0 && billedCount > 0)
      const isPending = unbilledCount > 0 || isReady || hasDeptEditing

      return (
        <div className="space-y-1.5 text-xs py-0.5">
          {isPending ? (
            <div>
              <p className="font-semibold text-blue-600 dark:text-blue-400">
                Patient is in billing
              </p>
              <p className="text-muted-foreground text-[12px] mt-0.5">
                {hasDeptEditing
                  ? "Finance is currently editing invoice."
                  : isReady
                  ? "Orders sent to billing."
                  : "Pending billing processing."}
              </p>
            </div>
          ) : isBilled ? (
            <div>
              <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                Billing completed
              </p>
              <p className="text-muted-foreground text-[12px] mt-0.5">
                All services have been billed.
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground">No active billing required.</p>
          )}
        </div>
      )
    }

    const showAllBilledSummary =
      unbilledCount === 0 && billedCount > 0 && departmentsReady.length === 0
    return (
      <div className="space-y-2 text-xs">
        {departmentsReady.length > 0 && (
          <div>
            <p className="font-medium text-emerald-600 dark:text-emerald-400">
              Ready for billing
            </p>
            <ul className="list-disc pl-4 text-muted-foreground mt-0.5">
              {departmentsReady.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}

        {unbilledCount > 0 && (
          <div>
            <p className="font-medium">
              {formatProductsToBillLabel(unbilledCount)}
            </p>
            <ul className="list-disc pl-4 text-muted-foreground mt-0.5">
              {unbilledNames.map((name, index) => (
                <li key={`unbilled-${name}-${index}`}>{name}</li>
              ))}
            </ul>
          </div>
        )}

        {billedCount > 0 && (
          <div>
            <p className="font-medium text-muted-foreground">
              {showAllBilledSummary
                ? "All products billed"
                : formatProductsBilledLabel(billedCount)}
            </p>
            <ul className="list-disc pl-4 text-muted-foreground mt-0.5">
              {billedNames.map((name, index) => (
                <li key={`billed-${name}-${index}`}>{name}</li>
              ))}
            </ul>
          </div>
        )}

        {unbilledCount === 0 && billedCount === 0 && !hasNoBillables(visit) && (
          <p className="text-muted-foreground">No billable products</p>
        )}

        {hasNoBillables(visit) && (
          <p className="text-muted-foreground">
            {formatProductsToBillLabel(0)}
          </p>
        )}
      </div>
    )
  }

  const renderDepartmentProductsHover = (dept: any) => {
    if (!canSeeProducts || !dept) return null
    const deptProducts = (dept.products || []) as any[]
    const childProducts = ((dept.childVisitDepartments || []) as any[]).flatMap((c: any) => c.products || [])
    const allProducts = [...deptProducts, ...childProducts]

    return (
      <div className="space-y-2 text-xs max-w-xs min-w-[210px]">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
          <p className="font-semibold text-foreground text-xs truncate">
            {dept.department?.name || "Department"} Products
          </p>
          <span className="text-[11px] text-muted-foreground font-mono bg-muted/60 px-1.5 py-0.5 rounded border border-border/40">
            {allProducts.length} {allProducts.length === 1 ? "item" : "items"}
          </span>
        </div>
        {allProducts.length === 0 ? (
          <p className="text-muted-foreground text-[12px] italic py-0.5">No products added</p>
        ) : (
          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
            {allProducts.map((p: any, idx: number) => {
              const billingStateStr = String(p.billingState || "UNBILLED").toUpperCase()
              return (
                <div
                  key={p.id || idx}
                  className="flex items-center justify-between gap-2 text-[12px] py-1 px-1.5 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                >
                  <span
                    className="text-foreground font-medium truncate flex-1"
                    title={p.product?.name}
                  >
                    {p.product?.name || p.product?.code || "Product"}
                  </span>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {p.quantity && (
                      <span className="text-muted-foreground font-mono text-[11px]">
                        x{p.quantity}
                      </span>
                    )}
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        billingStateStr === "BILLED"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                          : billingStateStr === "CORRECTING"
                            ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/20"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                      }`}
                    >
                      {billingStateStr}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const renderPatientDemographicsHover = (visit: Visit) => {
    const patient = visit.patient
    if (!patient) return null

    const fullName = getPatientDisplayName(patient)
    const age = getPatientAge(patient)
    const formattedDob = patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString() : null
    const genderLabel = patient.gender ? formatPatientGender(patient.gender) : null
    const phone = getPatientPhone(patient)
    const linkedInsurances = visit.linkedInsurances || []
    const locationParts = [patient.district, patient.cell, patient.village].filter(Boolean)

    return (
      <div className="space-y-2.5 text-xs max-w-sm min-w-[250px] p-0.5">
        {/* Header: Full Name & Patient ID */}
        <div className="border-b border-border/60 pb-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-foreground truncate">
              {fullName}
            </h4>
            {patient.patientIdentifier && (
              <span className="font-mono text-[11px] bg-primary/10 text-primary font-semibold px-2 py-0.5 rounded-md border border-primary/20 shrink-0">
                {patient.patientIdentifier}
              </span>
            )}
          </div>
        </div>

        {/* Demographics Details */}
        <div className="space-y-1.5 bg-muted/30 rounded-xl p-2.5 border border-border/40">
          <p className="text-[11px] uppercase font-bold text-muted-foreground tracking-wider mb-1">
            Demographics
          </p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
            <div>
              <span className="text-muted-foreground">Age / DOB:</span>{" "}
              <span className="font-medium text-foreground">
                {age !== null ? `${age} yrs` : "—"} {formattedDob ? `(${formattedDob})` : ""}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Gender:</span>{" "}
              <span className="font-medium text-foreground">
                {genderLabel || "—"}
              </span>
            </div>
            {phone && (
              <div className="col-span-2">
                <span className="text-muted-foreground">Phone:</span>{" "}
                <span className="font-mono font-medium text-foreground">
                  {phone}
                </span>
              </div>
            )}
            {patient.nationalIdNumber && (
              <div className="col-span-2">
                <span className="text-muted-foreground">National ID:</span>{" "}
                <span className="font-mono font-medium text-foreground">
                  {patient.nationalIdNumber}
                </span>
              </div>
            )}
            {locationParts.length > 0 && (
              <div className="col-span-2">
                <span className="text-muted-foreground">Location:</span>{" "}
                <span className="font-medium text-foreground">
                  {locationParts.join(", ")}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Insurance Applied to this Visit */}
        <div className="space-y-1.5 bg-muted/30 rounded-xl p-2.5 border border-border/40">
          <div className="flex items-center justify-between gap-1 mb-1">
            <div className="flex items-center gap-1.5 text-[11px] uppercase font-bold text-muted-foreground tracking-wider">
              <Shield className="w-3.5 h-3.5 text-primary" />
              <span>Applied Insurance</span>
            </div>
            <span className="text-[11px] font-medium text-muted-foreground">
              {linkedInsurances.length > 0 ? `${linkedInsurances.length} linked` : "Self-pay"}
            </span>
          </div>

          {linkedInsurances.length > 0 ? (
            <div className="space-y-1.5 pt-0.5">
              {linkedInsurances.map((ins, idx) => {
                const providerName = ins.insuranceProvider?.insuranceName || "Insurance Provider"
                const acronym = ins.insuranceProvider?.acronym
                return (
                  <div
                    key={ins.id || idx}
                    className="p-2 rounded-lg bg-card/80 border border-border/60 shadow-2xs space-y-1 text-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 font-bold text-foreground"
                        title={providerName}
                      >
                        <Shield className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>{acronym || providerName}</span>
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        {ins.principalMember ? "Principal" : "Beneficiary"}
                      </span>
                    </div>
                    {ins.insuranceCardNumber && (
                      <p className="text-[11px] text-muted-foreground">
                        Card No: <span className="font-mono font-medium text-foreground">{ins.insuranceCardNumber}</span>
                      </p>
                    )}
                    {ins.providingCompanyOrEmployer && (
                      <p className="text-[11px] text-muted-foreground">
                        Employer: <span className="font-medium text-foreground">{ins.providingCompanyOrEmployer}</span>
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="p-2 rounded-lg bg-card/60 border border-border/40 text-[12px] text-muted-foreground space-y-0.5">
              <p className="font-semibold text-foreground">
                Private / Self-paying
              </p>
              <p className="text-[11px]">
                No insurance applied to this visit (Patient settles directly).
              </p>
            </div>
          )}
        </div>
      </div>
    )
  }

  const hasIncompleteDepartments = (visit: Visit) => {
    return flattenVisitDepartments(visit.departments || []).some(
      (dept) => dept.status !== "COMPLETED",
    )
  }
  const canDischargeVisit = (visit: Visit) => {
    return canDischargeVisitUtil(visit)
  }
  const isDischarged = (visit: Visit) =>
    (visit.status === "COMPLETED" || visit.status === "FINALISED") && !hasUnbilledItems(visit)
  const canFinaliseVisit = (visit: Visit) => {
    return getFinaliseBlockers(visit).length === 0
  }

  /** Returns a list of human-readable reasons why a visit cannot be finalised. */
  const getFinaliseBlockers = (visit: Visit): string[] => {
    const blockers: string[] = []
    if (visit.status !== "COMPLETED") return ["Visit is not completed yet"]
    if (!visit.departments || visit.departments.length === 0) {
      blockers.push("No departments assigned")
      return blockers
    }
    const nonCancelledDepts = (visit.departments || []).filter(
      (d) => d.status !== "CANCELLED",
    )
    if (nonCancelledDepts.length === 0) {
      blockers.push("No active departments")
      return blockers
    }

    const hasAnyAnswer = nonCancelledDepts.some(
      (d) => Boolean(d.answerId || d.hasFinalizedConsultationAnswers),
    )
    if (!hasAnyAnswer) {
      blockers.push("Visit has no recorded consultation answers yet")
    }

    // Check each department
    for (const dept of nonCancelledDepts) {
      if (dept.status !== "COMPLETED") {
        blockers.push(`${dept.department.name} is not completed (${dept.status})`)
      }
      if (dept.hasBillableProducts) {
        blockers.push(`${dept.department.name} has unbilled products`)
      }
      if (dept.answerId && !dept.hasFinalizedConsultationAnswers) {
        blockers.push(`${dept.department.name} has draft consultation answers`)
      }
    }
    return blockers
  }
  const handleFinaliseVisit = async (visit: Visit) => {
    await finaliseVisitMutation({ variables: { visitId: visit.id } })
  }
  const isVisitDepartmentBillingOrCompleted = (
    visit: Visit,
    departmentStatus: string,
  ) => {
    const normalizedDepartmentStatus = String(
      departmentStatus || "",
    ).toUpperCase()
    return normalizedDepartmentStatus === "FINALISED"
  }
  const getMatchingUserDepartment = (
    visit: Visit,
    options?: { mustBeClosed?: boolean },
  ) => {
    const mustBeClosed = Boolean(options?.mustBeClosed)
    const matchingDepartments = flattenVisitDepartments(visit.departments || []).filter((dept) =>
      userDepartmentIds.includes(String(dept.department?.id || dept.id || "")),
    )
    if (matchingDepartments.length === 0) return null
    if (mustBeClosed) {
      return (
        matchingDepartments.find((dept) =>
          isVisitDepartmentBillingOrCompleted(visit, dept.status),
        ) || null
      )
    }

    return (
      matchingDepartments.find((dept) => {
        const normalizedDepartmentStatus = String(
          dept.status || "",
        ).toUpperCase()
        if (
          normalizedDepartmentStatus === "FINALISED" ||
          normalizedDepartmentStatus === "CANCELLED"
        ) {
          return false
        }

        return true
      }) || null
    )
  }
  const canConsultVisit = (visit: Visit) => {
    // Check if user has CLINICIAN or DOCTOR role
    if (!hasClinicianOrDoctorRole) return false
    // Check if user has at least one department assigned
    if (userDepartmentIds.length === 0) return false
    // Check if visit has departments
    if (!visit.departments || visit.departments.length === 0) return false
    // Eligible when any visit department matches a user's department and is not completed/cancelled.
    const matchingDepartment = getMatchingUserDepartment(visit, {
      mustBeClosed: false,
    })
    const match = Boolean(matchingDepartment)

    return match
  }
  const handlePreviewConsultation = (visit: Visit) => {
    const previewStartedAt = Date.now()
    const isDeptFinalized = (d: any) => {
      if (!d) return false
      if (Boolean(d.hasFinalizedConsultationAnswers)) return true
      const st = String(d.status || "").toUpperCase()
      if (st === "FINALISED") return true
      const ansSt = String(d.answer?.status || "").toUpperCase()
      if (ansSt === "FINAL" || ansSt === "SUBMITTED") return true
      return false
    }
    const matchedDepartment =
      (visit.departments || []).find((dept) => {
        const deptId = String(dept?.department?.id || dept?.id || "")
        return (
          deptId &&
          userDepartmentIds.includes(deptId) &&
          (Boolean(dept.answerId) || isDeptFinalized(dept))
        )
      }) ||
      (visit.departments || []).find((dept) =>
        Boolean(dept.answerId) || isDeptFinalized(dept),
      ) ||
      getMatchingUserDepartment(visit, { mustBeClosed: true }) ||
      visit.departments?.[0]
    const answerId = matchedDepartment?.answerId
      ? String(matchedDepartment.answerId)
      : null
    const departmentName =
      matchedDepartment?.department?.name || "Department"
    setPreviewConsultationContext({
      answerId,
      departmentName,
      patientName:
        `${visit.patient.firstName} ${visit.patient.lastName}`.trim(),
      visitId: String(visit.id),
      visitDepartmentId: matchedDepartment?.id
        ? String(matchedDepartment.id)
        : null,
      visitDepartment: matchedDepartment || null,
      previewStartedAt,
    })
    setPreviewConsultationOpen(true)
  }
  const parseTimestamp = (time?: string | number | null): number | null => {
    if (!time) return null
    if (typeof time === "number") {
      return isNaN(time) ? null : time
    }
    const str = String(time).trim()
    if (!str) return null
    if (/^\d+$/.test(str)) {
      const num = Number(str)
      return isNaN(num) ? null : num
    }
    const parsed = new Date(str).getTime()
    return isNaN(parsed) ? null : parsed
  }
  const formatDepartmentTime = (
    time?: string | number | null,
    fallbackTime?: string | number | null,
  ) => {
    const ts = parseTimestamp(time) || parseTimestamp(fallbackTime)
    if (!ts) return "-"
    return new Date(ts).toLocaleString()
  }
  const getTriageDuration = (visit: Visit) => {
    const startedAt = parseTimestamp(visit.visitDate)
    if (!startedAt) return "Triage"
    const elapsedMs = Math.max(Date.now() - startedAt, 0)
    const totalMinutes = Math.floor(elapsedMs / 60000)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    if (hours <= 0) {
      return `Triage • ${minutes}m`
    }

    return `Triage • ${hours}h ${minutes}m`
  }
  const formatDepartmentDuration = (
    startTime?: string | number | null,
    endTime?: string | number | null,
    fallbackStartTime?: string | number | null,
  ) => {
    const start = parseTimestamp(startTime) || parseTimestamp(fallbackStartTime)
    if (!start) return "-"
    const end = parseTimestamp(endTime) || Date.now()
    const diffMs = Math.max(end - start, 0)
    const totalMinutes = Math.floor(diffMs / 60000)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    if (hours <= 0) {
      return `${minutes}m`
    }
    return `${hours}h ${minutes}m`
  }
  const getVisitActiveDepartmentInfo = (visit: Visit) => {
    const allDepts = flattenVisitDepartments(visit.departments || [])
    const parsedLocs = parseCurrentLocations((visit as any).currentLocations)

    const isVisitTerminal =
      (visit as any).isDischarged === true ||
      visit.status === "COMPLETED" ||
      visit.status === "FINALISED"

    // 1. Trust the backend visit flow state (`visit.currentLocations`) uniformly for every user
    if (!isVisitTerminal && parsedLocs.length > 0) {
      const primaryLoc =
        parsedLocs.find((l) => {
          const st = String(l.status || "").toUpperCase()
          return st === "BILLING" || st === "DEPARTMENT_EDITING"
        }) ||
        parsedLocs.find((l) => {
          const st = String(l.status || "").toUpperCase()
          return (st === "ACTIVE" || st === "IN_PROGRESS") && l.isChild
        }) ||
        parsedLocs.find((l) => {
          const st = String(l.status || "").toUpperCase()
          return st === "ACTIVE" || st === "IN_PROGRESS"
        }) ||
        parsedLocs[0]

      const matchedDept =
        primaryLoc.id && primaryLoc.id !== "triage"
          ? allDepts.find((d) => String(d.id) === String(primaryLoc.id)) || null
          : null

      const locStatus = String(primaryLoc.status || "ACTIVE").toUpperCase()
      const isTriage = Boolean(primaryLoc.isTriage || primaryLoc.kind === "TRIAGE")
      const sinceTs =
        primaryLoc.since ||
        (matchedDept as any)?.awaitingSince ||
        (locStatus === "ACTIVE" ? matchedDept?.startedAt : null) ||
        matchedDept?.createdAt ||
        (visit as any).lastFlowActivityAt ||
        visit.createdAt ||
        visit.visitDate

      return {
        activeDept: matchedDept,
        displayName: isTriage ? "Triage / Check-in" : primaryLoc.name,
        status: locStatus,
        isTriage,
        duration:
          locStatus === "PENDING" && !primaryLoc.since && !(matchedDept as any)?.awaitingSince
            ? null
            : formatDepartmentDuration(sinceTs, null, visit.visitDate),
        previousDepartmentName: primaryLoc.previousDepartmentName,
        lastRoutingAction: primaryLoc.lastRoutingAction,
        awaitingRole: primaryLoc.awaitingRole,
        allDepts,
      }
    }

    if (allDepts.length === 0) {
      return {
        activeDept: null,
        displayName: "Triage / Check-in",
        status: isVisitTerminal ? "COMPLETED" : "IN_PROGRESS",
        isTriage: !isVisitTerminal,
        duration: formatDepartmentDuration(
          (visit as any).lastFlowActivityAt || visit.createdAt || visit.visitDate,
          null,
          visit.visitDate,
        ),
        allDepts: [],
      }
    }

    const buildInfo = (dept: Visit["departments"][number]) => {
      const s = String(dept.status || "ACTIVE").toUpperCase()
      const sinceTimestamp =
        (dept as any).awaitingSince ||
        (s === "ACTIVE" ? dept.startedAt : null) ||
        dept.createdAt
      return {
        activeDept: dept,
        displayName: dept.department?.name || (s === "PENDING" ? "Pending Department" : "Active Department"),
        status: dept.status || "ACTIVE",
        isTriage: false,
        duration:
          s === "PENDING" && !(dept as any).awaitingSince
            ? null
            : formatDepartmentDuration(sinceTimestamp, null, visit.visitDate),
        allDepts,
      }
    }

    // Legacy fallback when `currentLocations` is empty
    const billingOrActiveDept =
      allDepts.find((d) => {
        const s = String(d.status || "").toUpperCase()
        return s === "BILLING" || s === "DEPARTMENT_EDITING"
      }) ||
      allDepts.find((d) => {
        const s = String(d.status || "").toUpperCase()
        return s === "ACTIVE" || s === "IN_PROGRESS" || s === "ON_HOLD"
      }) ||
      allDepts.find((d) => String(d.status || "").toUpperCase() === "PENDING")

    if (billingOrActiveDept) {
      return buildInfo(billingOrActiveDept)
    }

    const lastDept = allDepts[allDepts.length - 1]
    const allCompleted = allDepts.every((dept) => {
      const s = String(dept.status || "").toUpperCase()
      return s === "COMPLETED" || s === "FINALISED"
    })

    return {
      activeDept: lastDept,
      displayName: lastDept?.department?.name || "Completed",
      status: allCompleted ? "COMPLETED" : (lastDept?.status || "COMPLETED"),
      isTriage: false,
      duration: lastDept
        ? formatDepartmentDuration(
            lastDept.createdAt,
            lastDept.completedAt,
            visit.visitDate,
          )
        : null,
      allDepts,
    }
  }
  const combinedVisitsList = useMemo(() => {
    const serverVisitIds = new Set<string>()
    const baseList: Visit[] = []
    const sources = [
      ...visits,
      ...locallyCreatedVisits,
      ...extraCompletedVisits,
      ...backendHistoricalVisits,
    ]
    for (const visit of sources) {
      if (visit && visit.id && !serverVisitIds.has(visit.id)) {
        serverVisitIds.add(visit.id)
        baseList.push(visit)
      }
    }
    return baseList
  }, [visits, locallyCreatedVisits, extraCompletedVisits, backendHistoricalVisits])

  // Fetch MedLab queue for Lab, Clinicians, Nurses, Managers, Admins, and Receptionists
  // so parent-department users also see active Lab child status & hierarchy on the dashboard.
  const canLoadMedlabQueue =
    hasLabRole ||
    hasClinicianOrDoctorRole ||
    hasNurseRole ||
    hasManagerRole ||
    hasAdminRole ||
    hasReceptionistRole

  useEffect(() => {
    if (!canLoadMedlabQueue) return
    let cancelled = false

    const loadQueue = async () => {
      if (!examMapRef.current) {
        try {
          const examRes = await listExaminations()
          const map = new Map<string, LabExamination>()
          for (const ex of examRes.data || []) {
            map.set(ex.id, ex)
          }
          examMapRef.current = map
        } catch {
          examMapRef.current = new Map()
        }
      }

      try {
        const queueRes = await listLabQueue()
        if (cancelled) return
        const byVisit: Record<string, Array<{ name: string; billingRequired: boolean; billed: boolean; status?: string }>> = {}
        for (const o of queueRes.data || []) {
          if (!o.visitId || String(o.status || "").toUpperCase() === "CANCELLED") continue
          const items = (o.items || [])
            .filter((it) => String(it.status || "").toUpperCase() !== "CANCELLED")
            .map((it) => {
              const exam = examMapRef.current?.get(it.examinationId)
              const billingRequired = Boolean(exam?.externalProductId || exam?.linkedProductIds?.length || it.externalOrderItemRef)
              return {
                name: exam?.name || exam?.code || "Lab Examination",
                billingRequired,
                billed: it.billingStatus === "BILLED",
                status: String(it.status || "").toUpperCase(),
                orderedAt: it.orderedAt || o.orderedAt || null,
              }
            })
          if (!byVisit[o.visitId]) byVisit[o.visitId] = []
          byVisit[o.visitId].push(...items)
          checkedMedlabVisitsRef.current.add(o.visitId)
        }
        if (Object.keys(byVisit).length > 0) {
          setMedlabRequestsByVisit((prev) => ({ ...prev, ...byVisit }))
        }
      } catch {
        // ignore queue lookup errors
      }
    }

    void loadQueue()

    const handleSseRefresh = (e: Event) => {
      const detail = (e as CustomEvent<{ type?: string }>).detail
      if (
        detail?.type === "LAB_RESULTS_RELEASED" ||
        detail?.type === "VISIT_DEPARTMENT_STATE_CHANGED" ||
        detail?.type === "VISIT_ROUTED" ||
        detail?.type === "BILLING_COMPLETED"
      ) {
        void loadQueue()
      }
    }
    window.addEventListener("clinic-sse-event", handleSseRefresh)
    return () => {
      cancelled = true
      window.removeEventListener("clinic-sse-event", handleSseRefresh)
    }
  }, [canLoadMedlabQueue])

  // Fallback per-visit MedLab lookup only for newly seen visits with a Lab VisitDepartment
  useEffect(() => {
    if (!hasLabRole) return
    const visitsToCheck = combinedVisitsList.filter((visit) => {
      if (!visit?.id || checkedMedlabVisitsRef.current.has(visit.id)) return false
      const allDepts = flattenVisitDepartments(visit.departments || [])
      return allDepts.some(
        (d) =>
          isLabVisitDepartment(d) &&
          String(d.status || "").toUpperCase() !== "CANCELLED",
      )
    })
    if (visitsToCheck.length === 0) return

    let cancelled = false
    for (const visit of visitsToCheck) {
      checkedMedlabVisitsRef.current.add(visit.id)
    }
    const run = async () => {
      if (!examMapRef.current) {
        try {
          const examRes = await listExaminations()
          const map = new Map<string, LabExamination>()
          for (const ex of examRes.data || []) {
            map.set(ex.id, ex)
          }
          examMapRef.current = map
        } catch {
          examMapRef.current = new Map()
        }
      }
      for (const visit of visitsToCheck) {
        listLabOrdersByVisit(visit.id)
          .then((res) => {
            if (cancelled) return
            const orders = res.data || []
            const reqItems = orders.flatMap((o) =>
              (o.items || [])
                .filter((it) => String(it.status || "").toUpperCase() !== "CANCELLED")
                .map((it) => {
                  const exam = examMapRef.current?.get(it.examinationId)
                  const billingRequired = Boolean(exam?.externalProductId || exam?.linkedProductIds?.length || it.externalOrderItemRef)
                  return {
                    name: exam?.name || exam?.code || "Lab Examination",
                    billingRequired,
                    billed: it.billingStatus === "BILLED",
                    status: String(it.status || "").toUpperCase(),
                    orderedAt: it.orderedAt || o.orderedAt || null,
                  }
                }),
            )
            setMedlabRequestsByVisit((prev) => ({
              ...prev,
              [visit.id]: reqItems,
            }))
          })
          .catch(() => {
            // ignore per-visit lookup errors
          })
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [hasLabRole, combinedVisitsList])

  // Fetch active unresolved clinical flags for Lab, Clinicians, and Nurses (icon shown only if active flags exist)
  const canViewClinicalFlags = hasLabRole || hasClinicianOrDoctorRole || hasNurseRole
  useEffect(() => {
    if (!canViewClinicalFlags) return
    const toFetch = combinedVisitsList.filter(
      (v) => v?.id && v?.patient?.id && !checkedFlagsVisitsRef.current.has(v.id),
    )
    if (toFetch.length === 0) return

    let cancelled = false
    for (const v of toFetch) {
      void apolloClient
        .query<{ clinicalFlags?: { status: string; data?: ClinicalFlagItem[] } }>({
          query: GET_CLINICAL_FLAGS_QUERY,
          variables: {
            patientId: String(v.patient.id),
            visitId: String(v.id),
            includeResolved: false,
          },
          fetchPolicy: "network-only",
        })
        .then((res) => {
          if (cancelled) return
          checkedFlagsVisitsRef.current.add(v.id)
          const active = (res.data?.clinicalFlags?.data || []).filter(
            (f) => String(f.status || "").toUpperCase() === "ACTIVE",
          )
          setClinicalFlagsByVisit((prev) => ({
            ...prev,
            [v.id]: active,
          }))
        })
        .catch(() => {
          // ignore per-visit flag fetch error
        })
    }
    return () => {
      cancelled = true
    }
  }, [canViewClinicalFlags, combinedVisitsList, apolloClient])

  const availableInsurances = useMemo(() => {
    const map = new Map<string, { id: string; name: string; insuranceName: string; acronym?: string | null }>()

    // 1. Add clinic-configured insurances
    for (const ins of clinicInsurances || []) {
      if (ins.id) {
        map.set(String(ins.id), {
          id: String(ins.id),
          name: ins.insuranceName || "Unknown",
          insuranceName: ins.insuranceName || "Unknown",
          acronym: ins.acronym || null,
        })
      }
    }

    // 2. Also harvest any insurances present on loaded visits
    for (const visit of combinedVisitsList || []) {
      const linked = visit.linkedInsurances || []
      for (const item of linked) {
        const prov = item.insuranceProvider
        if (prov && prov.id) {
          const provId = String(prov.id)
          if (!map.has(provId)) {
            map.set(provId, {
              id: provId,
              name: prov.insuranceName || "Unknown",
              insuranceName: prov.insuranceName || "Unknown",
              acronym: prov.acronym || null,
            })
          }
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      (a.acronym || a.name).localeCompare(b.acronym || b.name)
    )
  }, [clinicInsurances, combinedVisitsList])

  const applyGeneralFilters = (list: Visit[]) => {
    let result = list

    // 1. Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter((visit) => {
        const name = `${visit.patient?.firstName || ""} ${visit.patient?.lastName || ""}`.toLowerCase()
        const idStr = String(visit.patient?.patientIdentifier || "").toLowerCase()
        return name.includes(q) || idStr.includes(q)
      })
    }

    // 2. Consultation Answers Filter
    if (canQueryAnswerState && answersFilter !== "all") {
      if (answersFilter === "finalised") {
        result = result.filter(
          (visit) =>
            visit.status !== "CANCELLED" &&
            getVisitAnswerState(visit).isFinalised,
        )
      } else if (answersFilter === "pending") {
        result = result.filter(
          (visit) =>
            visit.status !== "CANCELLED" &&
            getVisitAnswerState(visit).isPending,
        )
      }
    }

    // 3. Gender Filter
    if (genderFilter !== "all") {
      result = result.filter((visit) => {
        const g = String(visit.patient?.gender || "").toUpperCase()
        if (genderFilter === "OTHER") {
          return g !== "MALE" && g !== "FEMALE"
        }
        return g === genderFilter
      })
    }

    // 4. Insurance Filter
    if (isPrivateOnly) {
      result = result.filter((visit) => {
        const linked = visit.linkedInsurances || []
        return linked.length === 0
      })
    } else if (selectedInsuranceIds.length > 0) {
      const selectedSet = new Set(selectedInsuranceIds.map((id) => id.toLowerCase()))
      result = result.filter((visit) => {
        const linked = visit.linkedInsurances || []
        return linked.some((item) => {
          const provId = item.insuranceProvider?.id ? String(item.insuranceProvider.id).toLowerCase() : null
          const provName = item.insuranceProvider?.insuranceName?.toLowerCase()
          const provAcronym = item.insuranceProvider?.acronym?.toLowerCase()
          return (
            (provId && selectedSet.has(provId)) ||
            (provName && selectedSet.has(provName)) ||
            (provAcronym && selectedSet.has(provAcronym))
          )
        })
      })
    }

    // 4. Age & Date of Birth Filter
    if (dobFilter.trim()) {
      const q = dobFilter.trim().toLowerCase()
      result = result.filter((visit) => {
        const patientDob = String(visit.patient?.dateOfBirth || "").trim().toLowerCase()
        if (!patientDob) return false
        if (patientDob.includes(q)) return true
        const parsed = new Date(patientDob)
        if (!isNaN(parsed.getTime()) && parsed.getFullYear().toString() === q) {
          return true
        }
        return false
      })
    } else if (ageRange !== "all") {
      result = result.filter((visit) => {
        const patientAge =
          getPatientAge(visit.patient) ??
          (typeof visit.patient?.age === "number" ? visit.patient.age : null)
        if (patientAge === null || patientAge === undefined) return false
        if (ageRange === "pediatric") {
          return patientAge >= 0 && patientAge <= 17
        }
        if (ageRange === "adult") {
          return patientAge >= 18 && patientAge <= 64
        }
        if (ageRange === "senior") {
          return patientAge >= 65
        }
        if (ageRange === "custom") {
          const min = customAgeMin.trim() !== "" ? Number(customAgeMin) : null
          const max = customAgeMax.trim() !== "" ? Number(customAgeMax) : null
          if (min !== null && !isNaN(min) && patientAge < min) return false
          if (max !== null && !isNaN(max) && patientAge > max) return false
          return true
        }
        return true
      })
    }

    // 5. Lab-only users: show visits that have either an active MedLab order
    // OR at least one non-cancelled Laboratory department with billing products
    if (
      hasLabRole &&
      !hasManagerRole &&
      !hasAdminRole &&
      !hasFinanceRole &&
      !hasReceptionistRole
    ) {
      result = result.filter((visit) => {
        if ((medlabRequestsByVisit[visit.id] || []).length > 0) return true
        const allDepts = flattenVisitDepartments(visit.departments || [])
        return allDepts.some(
          (d) =>
            isLabVisitDepartment(d) &&
            String(d.status || "").toUpperCase() !== "CANCELLED" &&
            (d.products || []).length > 0,
        )
      })
    }

    return result
  }

  const isLabCompleted = (visit: Visit) =>
    isLabCompletedUtil(visit, medlabRequestsByVisit[visit.id] || [])

  const isLabOnHold = (visit: Visit) =>
    isLabOnHoldUtil(visit, medlabRequestsByVisit[visit.id] || [])

  const isLabInCare = (visit: Visit) =>
    isLabInCareUtil(visit, medlabRequestsByVisit[visit.id] || [])

  const isLabNeedsMe = (visit: Visit) =>
    isLabNeedsMeUtil(visit, medlabRequestsByVisit[visit.id] || [])

  const filterCounts = useMemo(() => {
    const searchedList = applyGeneralFilters(combinedVisitsList)

    const clinicianNeedsMeCount = searchedList.filter((v) =>
      hasLabRole ? isLabNeedsMe(v) : isClinicianNeedsMe(v, doctor?.id, userDepartmentIds)
    ).length
    const clinicianInCareCount = searchedList.filter((v) =>
      hasLabRole ? isLabInCare(v) : isClinicianInCare(v, doctor?.id, userDepartmentIds)
    ).length
    const clinicianOnHoldCount = searchedList.filter((v) =>
      hasLabRole ? isLabOnHold(v) : isClinicianOnHold(v)
    ).length
    const financeNewCount = searchedList.filter(isFinanceNew).length
    const financeOutstandingCount = searchedList.filter(isFinanceOutstanding).length
    const nurseNewCount = searchedList.filter(isNurseNew).length
    const nurseInProgressCount = searchedList.filter(isNurseInProgress).length
    const dischargedCount = searchedList.filter((v) =>
      hasLabRole ? isLabCompleted(v) : isVisitDischarged(v)
    ).length
    const allActiveCount = searchedList.filter((v) =>
      hasLabRole
        ? (isLabNeedsMe(v) || isLabInCare(v) || isLabOnHold(v))
        : (!isVisitDischarged(v) && v.status !== "CANCELLED")
    ).length

    const counts: Record<string, number> = {
      all: allActiveCount,
      NEEDS_ME: clinicianNeedsMeCount,
      IN_CARE: clinicianInCareCount,
      IN_SERVICE: clinicianInCareCount,
      ON_HOLD: clinicianOnHoldCount,
      TO_BILL: financeNewCount,
      BILLING: financeNewCount,
      OUTSTANDING: financeOutstandingCount,
      TRIAGE: nurseNewCount,
      IN_PROGRESS: nurseInProgressCount,
      COMPLETED: dischargedCount,
    }
    return counts
  }, [
    combinedVisitsList,
    searchQuery,
    answersFilter,
    genderFilter,
    selectedInsuranceIds,
    isPrivateOnly,
    ageRange,
    customAgeMin,
    customAgeMax,
    dobFilter,
    canQueryAnswerState,
    userDepartmentIds,
    doctor?.id,
    medlabRequestsByVisit,
  ])

  const allVisits = useMemo(() => {
    const filtered = applyGeneralFilters(combinedVisitsList)

    switch (statusFilter) {
      case "NEEDS_ME": {
        const needsMeList = filtered.filter((v) =>
          hasLabRole ? isLabNeedsMe(v) : isClinicianNeedsMe(v, doctor?.id, userDepartmentIds)
        )
        return needsMeList.sort((a, b) => {
          const aRet = isVisitReturnedFromBilling(a) ? 1 : 0
          const bRet = isVisitReturnedFromBilling(b) ? 1 : 0
          if (aRet !== bRet) return bRet - aRet
          const aTime = a.lastFlowActivityAt ? new Date(a.lastFlowActivityAt).getTime() : 0
          const bTime = b.lastFlowActivityAt ? new Date(b.lastFlowActivityAt).getTime() : 0
          return bTime - aTime
        })
      }
      case "IN_CARE":
      case "IN_SERVICE":
        return filtered.filter((v) =>
          hasLabRole ? isLabInCare(v) : isClinicianInCare(v, doctor?.id, userDepartmentIds)
        )
      case "ON_HOLD":
        return filtered.filter((v) => (hasLabRole ? isLabOnHold(v) : isClinicianOnHold(v)))
      case "TRIAGE":
        return filtered.filter(isNurseNew)
      case "TO_BILL":
      case "BILLING":
        return filtered.filter(isFinanceNew)
      case "OUTSTANDING":
        return filtered.filter(isFinanceOutstanding)
      case "IN_PROGRESS":
        return filtered.filter(isNurseInProgress)
      case "COMPLETED":
        return filtered.filter((v) => (hasLabRole ? isLabCompleted(v) : isVisitDischarged(v)))
      case "all":
      default:
        return filtered.filter((v) =>
          hasLabRole
            ? (isLabNeedsMe(v) || isLabInCare(v) || isLabOnHold(v))
            : (!isVisitDischarged(v) && v.status !== "CANCELLED")
        )
    }
  }, [
    combinedVisitsList,
    searchQuery,
    answersFilter,
    genderFilter,
    selectedInsuranceIds,
    isPrivateOnly,
    ageRange,
    customAgeMin,
    customAgeMax,
    dobFilter,
    statusFilter,
    canQueryAnswerState,
    userDepartmentIds,
    doctor?.id,
    medlabRequestsByVisit,
  ])
  const handleConsultVisit = async (visit: Visit) => {
    // Check if the matching department has profiles (include child request departments like Lab/Imaging)
    const flattened = flattenVisitDepartments(visit.departments || [])
    const matchingDept = flattened.find((d) => {
      const deptId = String(d?.department?.id || d?.id || "")
      const isDepartmentOpen = d?.status !== "FINALISED" && d?.status !== "CANCELLED"
      const processors = d?.processors || []
      const isOwnDepartment = userDepartmentIds.includes(deptId)
      const isAssignedProcessor = processors.some((processor) => processor.id === doctor?.id)
      const isUnassigned = processors.length === 0
      return deptId && isDepartmentOpen && (isOwnDepartment || isAssignedProcessor || isUnassigned)
    }) || flattened.find((d) => {
      const deptId = String(d?.department?.id || d?.id || "")
      const processors = d?.processors || []
      return deptId && (userDepartmentIds.includes(deptId) ||
        processors.some((processor) => processor.id === doctor?.id) ||
        processors.length === 0)
    })
    const profiles = matchingDept?.department?.profiles || []
    // Answers do not imply that a profile was assigned. A department with
    // multiple profiles must always select one before consultation starts.
    const alreadyHasProfile = Boolean(matchingDept?.profile?.id)
    if (profiles.length > 1 && !alreadyHasProfile) {
      // Show profile selection dialog
      setNavigatingVisitId(null)
      setProfileDialogVisit(visit)
      setProfileDialogProfiles(profiles)
      setProfileDialogOpen(true)
    } else {
      notifyNavigationStart(
        undefined,
        "Starting consultation…",
        "Consultation is taking longer than usual…",
      )
      // Direct consultation or continue: call consultVisit mutation to mark ACTIVE & add processor
      if (matchingDept?.id) {
        try {
          const singleProfileId =
            !alreadyHasProfile && profiles.length === 1 ? profiles[0].id : undefined
          const res = await consultVisit(matchingDept.id, singleProfileId)
          if (res?.status !== "SUCCESS") {
            finishNavigationFeedback()
            toast.error(res?.message || "Failed to start consultation")
            setNavigatingVisitId(null)
            return
          }
        } catch (err: any) {
          finishNavigationFeedback()
          console.error("Failed to start consultation:", err)
          toast.error(err?.message || "Failed to start consultation")
          setNavigatingVisitId(null)
          return
        }
      }
      const targetRoute = isLabVisitDepartment(matchingDept) ? "/lab" : "/consultation"
      router.push(`${targetRoute}?visitId=${visit.id}${matchingDept?.id ? `&visitDepartmentId=${matchingDept.id}` : ""}`)
    }
  }
  const handleProfileSelected = async (profile: DepartmentProfile) => {
    const visit = profileDialogVisit
    if (!visit) return
    setProfileDialogLoading(true)
    notifyNavigationStart(
      undefined,
      "Starting consultation…",
      "Consultation is taking longer than usual…",
    )
    let matchingDeptId: string | undefined
    let isLabDept = false
    try {
      const matchingDept = flattenVisitDepartments(visit.departments || []).find((d) => {
        const deptId = String(d?.department?.id || d?.id || "")
        const isDepartmentOpen = d?.status !== "FINALISED" && d?.status !== "CANCELLED"
        return deptId && userDepartmentIds.includes(deptId) && isDepartmentOpen
      })
      matchingDeptId = matchingDept?.id
      isLabDept = isLabVisitDepartment(matchingDept)
      if (matchingDept) {
        // Single unified consultVisit mutation: applies profile, sets ACTIVE on 1st time, adds processor
        const res = await consultVisit(matchingDept.id, profile.id)
        if (res?.status !== "SUCCESS") {
          finishNavigationFeedback()
          toast.error(res?.message || "Failed to start consultation")
          setProfileDialogLoading(false)
          return
        }
      }
      refetchVisits()
    } catch (err: any) {
      finishNavigationFeedback()
      console.error("Failed to apply profile and start consultation:", err)
      toast.error(err?.message || "Failed to apply profile and start consultation")
      setProfileDialogLoading(false)
      return
    }
    setProfileDialogLoading(false)
    setProfileDialogOpen(false)
    setProfileDialogVisit(null)
    setProfileDialogProfiles([])
    const targetRoute = isLabDept ? "/lab" : "/consultation"
    router.push(`${targetRoute}?visitId=${visit.id}${matchingDeptId ? `&visitDepartmentId=${matchingDeptId}` : ""}`)
  }
  const handleTriageVisit = (visit: Visit) => {
    router.push(`/triage?visitId=${visit.id}`)
  }
  const canAddDepartment = (visit: Visit) => {
    return (
      visit.status !== "COMPLETED" &&
      visit.status !== "CANCELLED"
    )
  }
  const handleAddDepartment = (visit: Visit) => {
    setSelectedVisitForDepartment(visit)
    setAddDepartmentModalOpen(true)
  }
  const handleAddDepartmentSuccess = () => {
    // Refresh visits data after successful department addition
    const visitId = selectedVisitForDepartment?.id
    if (visitId) {
      setLocallyCreatedVisits((current) =>
        current.filter((v) => v.id !== visitId)
      )
    }
    void refetchVisits()
  }
  const handleGoToBilling = (visit: Visit) => {
    router.push(`/billing?visitId=${visit.id}&patientId=${visit.patient.id}`)
  }
  const handleDownloadInvoice = async (
    departmentInsuranceBillingId: string,
    copyType?: string,
  ) => {
    setDownloadingInvoiceId(departmentInsuranceBillingId)
    try {
      const invoiceUrl = await resolveInvoiceUrl(
        departmentInsuranceBillingId,
        generateInvoice,
        copyType,
      )
      openInvoicePreview(invoiceUrl)
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to generate invoice"
      toast.error(message)
    } finally {
      setDownloadingInvoiceId(null)
    }
  }
  const handlePreviewInvoice = async (visit: Visit) => {
    try {
      setPrintingVisitId(visit.id)
      const billRes = await getVisitBillings({
        variables: { visitId: visit.id },
      })
      const gqlVisitBilling = billRes.data?.visitBilling?.data
      if (!gqlVisitBilling) {
        toast.error("No bill found for this visit.")
        return
      }

      setPreviewVisitBilling(mapGqlVisitBilling(gqlVisitBilling))
      setPreviewVisit(visit)
      setPreviewStartedAt(Date.now())
      setPreviewOpen(true)
    } catch (err: unknown) {
      console.error("Preview invoice error:", err)
      const message =
        err instanceof Error ? err.message : "Failed to load bill for preview"
      toast.error(message)
    } finally {
      setPrintingVisitId(null)
    }
  }
  const handleEditConsultation = (visit: Visit) => {
    const matchingDept = flattenVisitDepartments(visit.departments || []).find((d) => {
      const deptId = String(d?.department?.id || d?.id || "")
      return deptId && userDepartmentIds.includes(deptId)
    }) || visit.departments?.[0]
    const targetRoute = isLabVisitDepartment(matchingDept) ? "/lab" : "/consultation"
    router.push(`${targetRoute}?visitId=${visit.id}${matchingDept?.id ? `&visitDepartmentId=${matchingDept.id}` : ""}`)
  }
  const handleOpenSettings = (visit: Visit) => {
    setSettingsVisit(visit)
    setSettingsPanelOpen(true)
  }
  const handleManagerPreviewConsultation = (visit: Visit) => {
    // Find any completed department with an answerId for preview
    const completedDept = (visit.departments || []).find((dept) => {
      const normalizedStatus = String(dept.status || "").toUpperCase()
      return (
        Boolean(dept.answerId) &&
        (normalizedStatus === "COMPLETED" || normalizedStatus === "FINALISED")
      )
    })
    const answerId = completedDept?.answerId ? String(completedDept.answerId) : null
    const departmentName = completedDept?.department?.name || "Department"
    setPreviewConsultationContext({
      answerId,
      departmentName,
      patientName: `${visit.patient.firstName} ${visit.patient.lastName}`.trim(),
      visitId: String(visit.id),
      visitDepartmentId: completedDept?.id ? String(completedDept.id) : null,
      visitDepartment: completedDept || null,
      previewStartedAt: Date.now(),
    })
    setPreviewConsultationOpen(true)
  }
  const handleViewPatientHistory = (visit: Visit) => {
    setPatientHistoryVisit(visit)
    setPatientHistoryOpen(true)
  }
  const [dischargeConfirmVisit, setDischargeConfirmVisit] = useState<Visit | null>(null)
  // In-flight discharge — keeps the confirm dialog open with a spinner so the
  // department-status completion loop can't be triggered twice.
  const [discharging, setDischarging] = useState(false)

  const handleDischargeVisit = async (visit: Visit) => {
    if (discharging) return
    setDischarging(true)
    try {
      const res = await completeVisit(visit.id)
      if (res?.status === "SUCCESS") {
        toast.success("Patient discharged successfully")
        await refetchVisits()
      } else {
        toast.error(res?.message || "Failed to discharge patient")
      }
    } catch (err: any) {
      console.error("Discharge visit error:", err)
      toast.error(err?.message || "Failed to discharge patient")
    } finally {
      setDischarging(false)
      setDischargeConfirmVisit(null)
    }
  }
  const handlePatientRegistered = (
    patientId: string,
    _insurances: any[],
    proceedToVisit: boolean,
    createdVisit?: Visit,
  ) => {
    setShowPatientRegistrationModal(false)
    if (createdVisit) {
      setRegisteredPatientId(null)
      setShowVisitCreationModal(false)
      setLocallyCreatedVisits((current) => [
        createdVisit,
        ...current.filter((visit) => visit.id !== createdVisit.id),
      ])
      refetchVisits()
      return
    }

    if (proceedToVisit) {
      setRegisteredPatientId(patientId)
      setShowVisitCreationModal(true)
    }
  }
  const handleVisitCreated = (newVisitId?: string) => {
    refetchVisits()
    if (newVisitId) {
      closeVisitCreationModal()
      router.push(`/triage?visitId=${newVisitId}`)
    }
  }
  return (
    <div className="h-screen bg-background overflow-hidden flex flex-col">
      <FloatingHeader doctor={doctor} />

      <div className="flex-1 flex flex-col min-h-0 pt-3 sm:pt-3.5 pb-2 sm:pb-4 px-1.5 sm:px-3 lg:px-5 overflow-hidden">
        {/* Top-Center Floating Queue & Search Panel — vertically aligned with left/right floating header buttons */}
        <div ref={toolbarContainerRef} className="shrink-0 mb-3 px-12 sm:px-14 flex items-center justify-center min-h-10">
          <div
            ref={toolbarPillRef}
            style={
              isToolbarSearchExpanded && restingPillWidthRef.current
                ? { width: restingPillWidthRef.current }
                : undefined
            }
            onMouseLeave={handleTabHoverLeave}
            className="h-10 inline-flex items-center justify-between gap-1 sm:gap-1.5 bg-card/90 dark:bg-slate-900/90 backdrop-blur-xl border border-border/60 rounded-full p-1 shadow-md max-w-full min-w-0 overflow-hidden transition-all duration-200 ease-out"
          >
                {/* Queue Tabs: smooth label expand on hover/active without collapsing sibling tabs */}
                <div
                  className={`items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1 ${
                    isToolbarSearchExpanded && visibleTabLabelCount === 0 ? "hidden" : "flex"
                  }`}
                >
                  {availableTabs.map((tab, tabIndex) => {
                      const isHovered = hoveredTabId === tab.id
                      const isActive = statusFilter === tab.id
                      const showLabel =
                        isToolbarSearchExpanded && visibleTabLabelCount === 0
                          ? false
                          : tabIndex < visibleTabLabelCount || isActive || isHovered
                      const count = filterCounts[tab.id] ?? 0
                      const isCompletedTab = tab.id === "COMPLETED"
                      const isToBillTab = tab.id === "TO_BILL" || tab.id === "BILLING"
                      const isOutstandingTab = tab.id === "OUTSTANDING"
                      const isTriageTab = tab.id === "TRIAGE"
                      const isNeedsMeTab = tab.id === "NEEDS_ME"
                      const isInCareTab = tab.id === "IN_CARE" || tab.id === "IN_SERVICE"
                      const isOnHoldTab = tab.id === "ON_HOLD"
                      const isInProgressTab = tab.id === "IN_PROGRESS"

                      const TabIcon = isCompletedTab
                        ? CheckCircle
                        : isToBillTab
                        ? ReceiptText
                        : isOutstandingTab
                        ? AlertCircle
                        : isNeedsMeTab
                        ? UserPen
                        : isInCareTab
                        ? Stethoscope
                        : isOnHoldTab
                        ? PauseCircle
                        : isTriageTab
                        ? Clock
                        : Activity

                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStatusFilter(tab.id)}
                          onMouseEnter={() => handleTabHoverEnter(tab.id)}
                          title={`${tab.label} (${count})`}
                          aria-label={`${tab.label} (${count})`}
                          className={`h-8 inline-flex items-center gap-1 md:gap-1.5 px-2.5 md:px-3 rounded-full text-xs font-medium transition-colors duration-150 cursor-pointer shrink-0 whitespace-nowrap ${
                            isActive
                              ? isCompletedTab
                                ? "bg-emerald-600 text-white shadow-sm"
                                : isToBillTab
                                ? "bg-amber-600 text-white shadow-sm"
                                : isOutstandingTab
                                ? "bg-orange-600 text-white shadow-sm"
                                : isTriageTab
                                ? "bg-rose-600 text-white shadow-sm"
                                : isNeedsMeTab
                                ? "bg-indigo-600 text-white shadow-sm"
                                : isInCareTab || isInProgressTab
                                ? "bg-violet-600 text-white shadow-sm"
                                : isOnHoldTab
                                ? "bg-slate-600 text-white shadow-sm"
                                : "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                          }`}
                        >
                          <TabIcon className="h-3.5 w-3.5 shrink-0" />
                          <span
                            className={`truncate whitespace-nowrap overflow-hidden transition-[max-width,opacity] duration-200 ease-out ${
                              showLabel ? "max-w-[110px] opacity-100" : "max-w-0 opacity-0"
                            }`}
                          >
                            {tab.label}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold tabular-nums ${
                              isActive
                                ? "bg-white/25 text-white"
                                : isCompletedTab
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : isToBillTab
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : isOutstandingTab
                                ? "bg-orange-500/15 text-orange-600 dark:text-orange-400"
                                : isTriageTab
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                : isNeedsMeTab
                                ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                                : isInCareTab || isInProgressTab
                                ? "bg-violet-500/15 text-violet-600 dark:text-violet-400"
                                : isOnHoldTab
                                ? "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                                : "bg-muted-foreground/15 text-muted-foreground"
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      )
                    })}
                </div>

                <div
                  className={`h-4 w-px bg-border/60 shrink-0 ${
                    isToolbarSearchExpanded && visibleTabLabelCount === 0 ? "hidden" : "block"
                  }`}
                />

                {/* Expandable Search + Filter: uses existing pill width (never grows panel); fills pill on narrow screens */}
                {isToolbarSearchExpanded ? (
                  <div
                    className={`flex items-center gap-1 min-w-0 ${
                      visibleTabLabelCount === 0 ? "flex-1 w-full" : "shrink-0"
                    }`}
                  >
                    <div
                      className={`relative flex items-center min-w-0 ${
                        visibleTabLabelCount === 0 ? "flex-1" : "w-32 sm:w-44"
                      }`}
                    >
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        autoFocus
                        placeholder="Search..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setSearchQuery("")
                            setCompactSearchExpanded(false)
                          }
                        }}
                        onBlur={(e) => {
                          const nextFocus = e.relatedTarget as HTMLElement | null
                          const stayedInToolbarOrPopover = Boolean(
                            nextFocus &&
                              (toolbarContainerRef.current?.contains(nextFocus) ||
                                nextFocus.closest("[data-radix-popper-content-wrapper]") ||
                                nextFocus.closest('[role="dialog"]')),
                          )
                          if (!searchQuery.trim() && !stayedInToolbarOrPopover) {
                            setCompactSearchExpanded(false)
                          }
                        }}
                        className="w-full h-8 pl-8 pr-7 bg-background/80 dark:bg-slate-950/60 border border-border/50 rounded-full text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-xs"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault()
                          setSearchQuery("")
                          setCompactSearchExpanded(false)
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full hover:bg-muted/60 cursor-pointer"
                        aria-label="Close search"
                        title="Close search"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>

                    <DashboardFilterPopover
                      canQueryAnswerState={canQueryAnswerState}
                      answersFilter={answersFilter}
                      setAnswersFilter={setAnswersFilter}
                      genderFilter={genderFilter}
                      setGenderFilter={setGenderFilter}
                      selectedInsuranceIds={selectedInsuranceIds}
                      setSelectedInsuranceIds={setSelectedInsuranceIds}
                      isPrivateOnly={isPrivateOnly}
                      setIsPrivateOnly={setIsPrivateOnly}
                      availableInsurances={availableInsurances}
                      insurancesLoading={insurancesLoading}
                      ageRange={ageRange}
                      setAgeRange={setAgeRange}
                      customAgeMin={customAgeMin}
                      setCustomAgeMin={setCustomAgeMin}
                      customAgeMax={customAgeMax}
                      setCustomAgeMax={setCustomAgeMax}
                      dobFilter={dobFilter}
                      setDobFilter={setDobFilter}
                      searchAllHistorical={searchAllHistorical}
                      setSearchAllHistorical={setSearchAllHistorical}
                      showDatabaseSearch={statusFilter === "COMPLETED"}
                      activeFilterCount={activeFilterCount}
                      handleResetFilters={handleResetFilters}
                      loadingHistoricalSearch={loadingHistoricalSearch}
                      matchCount={filterCounts.all}
                    />
                  </div>
                ) : (
                  <>
                    {/* On smaller/tablet panels, Search & Filter can be collapsed into a single toggle */}
                    {!compactToolsExpanded && activeFilterCount === 0 && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="rounded-full h-8 w-8 shrink-0 md:hidden"
                        onClick={() => setCompactToolsExpanded(true)}
                        title="Show search & filters"
                        aria-label="Show search & filters"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </Button>
                    )}

                    <div
                      className={`items-center gap-1 shrink-0 ${
                        compactToolsExpanded || activeFilterCount > 0
                          ? "flex"
                          : "hidden md:flex"
                      }`}
                    >
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="rounded-full h-8 w-8 shrink-0"
                        onClick={() => {
                          if (toolbarPillRef.current) {
                            restingPillWidthRef.current = toolbarPillRef.current.offsetWidth
                          }
                          setCompactSearchExpanded(true)
                        }}
                        title="Search by patient name"
                        aria-label="Search by patient name"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </Button>

                      <DashboardFilterPopover
                        canQueryAnswerState={canQueryAnswerState}
                        answersFilter={answersFilter}
                        setAnswersFilter={setAnswersFilter}
                        genderFilter={genderFilter}
                        setGenderFilter={setGenderFilter}
                        selectedInsuranceIds={selectedInsuranceIds}
                        setSelectedInsuranceIds={setSelectedInsuranceIds}
                        isPrivateOnly={isPrivateOnly}
                        setIsPrivateOnly={setIsPrivateOnly}
                        availableInsurances={availableInsurances}
                        insurancesLoading={insurancesLoading}
                        ageRange={ageRange}
                        setAgeRange={setAgeRange}
                        customAgeMin={customAgeMin}
                        setCustomAgeMin={setCustomAgeMin}
                        customAgeMax={customAgeMax}
                        setCustomAgeMax={setCustomAgeMax}
                        dobFilter={dobFilter}
                        setDobFilter={setDobFilter}
                        searchAllHistorical={searchAllHistorical}
                        setSearchAllHistorical={setSearchAllHistorical}
                        showDatabaseSearch={statusFilter === "COMPLETED"}
                        activeFilterCount={activeFilterCount}
                        handleResetFilters={handleResetFilters}
                        loadingHistoricalSearch={loadingHistoricalSearch}
                        matchCount={filterCounts.all}
                      />

                      {compactToolsExpanded && activeFilterCount === 0 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="rounded-full h-8 w-8 shrink-0 md:hidden text-muted-foreground"
                          onClick={() => setCompactToolsExpanded(false)}
                          title="Hide search & filters"
                          aria-label="Hide search & filters"
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </>
                )}
          </div>
        </div>

        <div className="w-full max-w-[110rem] mx-auto flex-1 flex flex-col min-h-0">
          {(canSeeRegisterAndCreate || showMetrics) ? (
            <div className="shrink-0 mb-3 space-y-3">
              <DashboardHeader
                canSeeRegisterAndCreate={canSeeRegisterAndCreate}
                onRegisterNewPatient={() => setShowPatientRegistrationModal(true)}
                onCreateVisit={openVisitCreationModal}
              />

              <DashboardStats
                showMetrics={showMetrics}
                loading={dashboardStatsLoading}
                totalOpen={dashboardStats?.totalOpen ?? 0}
                totalCompleted={dashboardStats?.totalCompleted ?? 0}
                totalWaitingForBilling={
                  dashboardStats?.totalWaitingForBilling ?? 0
                }
              />
            </div>
          ) : null}

          <div className="flex-1 min-h-0 bg-card/60 backdrop-blur-xl border border-border/50 rounded-3xl shadow-lg flex flex-col overflow-hidden">
              {/* Visits list - scrollable inside the container */}
              <div
                onScroll={handleVisitsContainerScroll}
                className={`flex-1 min-h-0 overflow-y-auto p-2 sm:p-4 md:p-6 ${mobileSearchActive ? "hidden md:block" : ""}`}
              >
                {/* Visits / Patients view */}
                <div
                    className={
                      viewMode === "grid"
                        ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3"
                        : "space-y-2"
                    }
                  >
                    {loading && visitsTakingLonger && (
                      <p
                        role="status"
                        aria-live="polite"
                        className={`px-2 py-1 text-sm text-muted-foreground ${viewMode === "grid" ? "col-span-full" : ""}`}
                      >
                        Visits are taking longer than usual to load. Check your connection; you can keep waiting.
                      </p>
                    )}
                    {loading ? (
                      viewMode === "grid" ? (
                        <div className="col-span-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                          {[...Array(6)].map((_, idx) => (
                            <div
                              key={idx}
                              className="p-4 bg-card/80 dark:bg-slate-900/70 backdrop-blur-sm border border-border/50 dark:border-slate-800 rounded-2xl h-full"
                            >
                              <div className="h-full flex flex-col justify-between gap-4">
                                <div className="space-y-3">
                                  <div className="flex items-center gap-3">
                                    <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                                    <div className="min-w-0 flex-1 space-y-2">
                                      <Skeleton className="h-4 w-3/5 max-w-40" />
                                      <Skeleton className="h-3 w-1/2 max-w-28" />
                                    </div>
                                  </div>
                                  <div className="space-y-2">
                                    <Skeleton className="h-3 w-full max-w-52" />
                                    <Skeleton className="h-3 w-2/3 max-w-40" />
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <Skeleton className="h-8 w-24 rounded-full" />
                                  <Skeleton className="h-8 w-20 rounded-full" />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {[...Array(5)].map((_, idx) => (
                            <div
                              key={idx}
                              className="p-4 bg-card/80 dark:bg-slate-900/70 backdrop-blur-sm border border-border/50 dark:border-slate-800 rounded-2xl"
                            >
                              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                                  <div className="min-w-0 flex-1 space-y-2">
                                    <Skeleton className="h-4 w-3/5 max-w-64" />
                                    <Skeleton className="h-3 w-2/5 max-w-40" />
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Skeleton className="h-8 w-24 rounded-full" />
                                  <Skeleton className="h-8 w-24 rounded-full" />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : error ? (
                      <div className="text-center py-8">
                        <AlertCircle className="w-8 h-8 text-destructive mx-auto mb-2" />
                        <InlineTryAgain
                          onTryAgain={() => {
                            void refetchVisits()
                          }}
                        />
                      </div>
                    ) : allVisits.length === 0 ? (
                      <div
                        className={`text-center py-8 ${viewMode === "grid" ? "col-span-full" : ""}`}
                      >
                        <User className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                        <p className="text-muted-foreground">No visits found</p>
                      </div>
                    ) : (
                      allVisits.map((visit: Visit) => {
                        const unbilledProductCount =
                          countUnbilledProducts(visit)
                        const unbilledProductNames =
                          getUnbilledProductNames(visit)
                        const billedProductCount = countBilledProducts(visit)
                        const billedProductNames = getBilledProductNames(visit)
                        const departmentsReadyForBilling =
                          getDepartmentsReadyForBilling(visit)
                        const totalNewNotes = (visit.departments || [])
                          .filter((dept) => canSeeUnreadNotesForDept(visit, dept))
                          .reduce(
                            (sum, dept) => sum + (dept.notes?.newNotes || 0),
                            0,
                          )
                        const cardFlags = clinicalFlagsByVisit[visit.id] || []
                        const cardHasCriticalFlag = cardFlags.some(
                          (f) => String(f.severity || "").toUpperCase() === "CRITICAL",
                        )
                        return (
                          <div
                            key={visit.id}
                            className={`relative p-3 sm:p-4 bg-card/80 dark:bg-slate-900/70 backdrop-blur-sm border border-border/50 dark:border-slate-800 rounded-2xl hover:bg-card/90 dark:hover:bg-slate-900/90 hover:shadow-md transition-all duration-200 ${viewMode === "grid" ? "h-full" : ""}`}
                          >
                            {canViewClinicalFlags && cardFlags.length > 0 && (
                              <div className="absolute top-2.5 right-2.5 z-10">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span
                                      className={`relative inline-flex items-center justify-center h-7 w-7 rounded-full border shrink-0 cursor-default ${
                                        cardHasCriticalFlag
                                          ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                                          : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                                      }`}
                                      aria-label={`${cardFlags.length} active clinical flag(s)`}
                                    >
                                      <span
                                        className={`animate-ping absolute -top-0.5 -right-0.5 inline-flex h-2 w-2 rounded-full opacity-80 ${
                                          cardHasCriticalFlag ? "bg-rose-500" : "bg-amber-500"
                                        }`}
                                      />
                                      <span
                                        className={`absolute -top-0.5 -right-0.5 inline-flex h-2 w-2 rounded-full ${
                                          cardHasCriticalFlag ? "bg-rose-500" : "bg-amber-500"
                                        }`}
                                      />
                                      <Flag className="w-3.5 h-3.5 animate-pulse" />
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-xs p-2.5 z-[150]">
                                    <div className="space-y-1.5 text-xs">
                                      <p className="font-semibold text-foreground">
                                        Active Clinical Flags ({cardFlags.length})
                                      </p>
                                      <div className="space-y-1">
                                        {cardFlags.map((flag) => (
                                          <div key={flag.id} className="flex items-start gap-2">
                                            <span
                                              className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                                                String(flag.severity).toUpperCase() === "CRITICAL"
                                                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                              }`}
                                            >
                                              {flag.severity}
                                            </span>
                                            <div className="min-w-0">
                                              <div className="font-medium text-foreground truncate">
                                                {flag.title}
                                              </div>
                                              {flag.details && (
                                                <div className="text-[11px] text-muted-foreground line-clamp-2">
                                                  {flag.details}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                            )}
                            <div
                              className={
                                viewMode === "grid"
                                  ? "h-full flex flex-col justify-between items-center text-center gap-3"
                                  : "flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 lg:gap-3"
                              }
                            >
                              <div
                                className={
                                  viewMode === "grid"
                                    ? "w-full flex flex-col items-center text-center space-y-1.5"
                                    : "flex items-center gap-3 flex-1"
                                }
                              >
                                <div
                                  className={
                                    viewMode === "grid"
                                      ? "flex items-center justify-center gap-2 flex-wrap"
                                      : "contents"
                                  }
                                >
                                  {hasClinicianOrDoctorRole ? (
                                    (() => {
                                      const ansState = getVisitAnswerState(visit)
                                      if (ansState.isFinalised) {
                                        return (
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <span
                                                className="inline-flex items-center justify-center flex-shrink-0 cursor-help"
                                                aria-label="Consultation answers finalised"
                                              >
                                                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 stroke-[2.5]" />
                                              </span>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                              <p className="text-xs">Consultation answers finalised</p>
                                            </TooltipContent>
                                          </Tooltip>
                                        )
                                      }
                                      return (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span
                                              className="inline-flex items-center justify-center flex-shrink-0 cursor-help"
                                              aria-label="Consultation answers draft or pending"
                                            >
                                              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 dark:bg-amber-300 ring-2 ring-amber-400/20" />
                                            </span>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            <p className="text-xs">
                                              {ansState.hasDraft
                                                ? "Consultation answers in draft"
                                                : "Consultation answers pending"}
                                            </p>
                                          </TooltipContent>
                                        </Tooltip>
                                      )
                                    })()
                                  ) : (
                                    <>
                                      {visit.status === "CREATED" && (
                                        <AlertCircle className="w-4 h-4 text-secondary flex-shrink-0" />
                                      )}
                                      {visit.status === "IN_PROGRESS" && (
                                        <Clock className="w-4 h-4 text-accent flex-shrink-0" />
                                      )}
                                      {visit.status === "COMPLETED" && (
                                        <CheckCircle className="w-4 h-4 text-primary flex-shrink-0" />
                                      )}
                                      {visit.status === "FINALISED" && (
                                        <CheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 flex-shrink-0" />
                                      )}
                                      {visit.status === "CANCELLED" && (
                                        <AlertCircle className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                                      )}
                                    </>
                                  )}
                                  {totalNewNotes > 0 && (
                                    <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 bg-red-500 text-white text-[11px] font-bold rounded-full">
                                      {totalNewNotes}
                                    </span>
                                  )}
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <h3 className="min-w-0 whitespace-normal break-words font-medium text-foreground cursor-help">
                                          {getPatientDisplayName(visit.patient)}
                                        </h3>
                                      </TooltipTrigger>
                                      <TooltipContent className="max-w-sm p-3 z-[150]">
                                        {renderPatientDemographicsHover(visit)}
                                      </TooltipContent>
                                    </Tooltip>
                                    {canSeeEditPatient && !isDischarged(visit) && visit.status !== "CANCELLED" && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          setSelectedPatientForEdit(visit.patient)
                                          setEditPatientModalOpen(true)
                                        }}
                                        className="text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-md hover:bg-muted/60 shrink-0"
                                        title={`Edit ${getPatientDisplayName(visit.patient)}'s information`}
                                        aria-label="Edit Patient Details"
                                      >
                                        <UserPen className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className={`min-w-0 ${viewMode === "grid" ? "flex flex-col items-center w-full space-y-1.5" : ""}`}>
                                  <VisitDateLabel visitDate={visit.visitDate} />
                                  {(() => {
                                    const activeDeptInfo =
                                      getVisitActiveDepartmentInfo(visit)
                                    const isPillActive =
                                      activeDeptInfo.status === "ACTIVE" ||
                                      activeDeptInfo.status === "IN_PROGRESS" ||
                                      activeDeptInfo.status ===
                                        "DEPARTMENT_EDITING" ||
                                      activeDeptInfo.status === "BILLING"
                                    const isPillPending =
                                      activeDeptInfo.status === "PENDING"
                                    const isPillCompleted =
                                      activeDeptInfo.status === "COMPLETED" ||
                                      activeDeptInfo.status === "FINALISED"
                                    const isPillCancelled =
                                      activeDeptInfo.status === "CANCELLED"
                                    const isUserActiveDept =
                                      (activeDeptInfo.activeDept &&
                                        (isUserDept(
                                          activeDeptInfo.activeDept.department
                                            ?.id,
                                        ) ||
                                          isUserDept(
                                            activeDeptInfo.activeDept.id,
                                          ))) ||
                                      (hasLabRole &&
                                        activeDeptInfo.displayName ===
                                          "Laboratory")
                                    const canSeeActivePillDuration =
                                      canViewAllDeptTimes ||
                                      Boolean(isUserActiveDept)
                                    const canSeeTriageTimes =
                                      canViewAllDeptTimes ||
                                      hasNurseRole ||
                                      hasReceptionistRole

                                    const canUncancelActivePill = Boolean(
                                      activeDeptInfo.activeDept &&
                                      canUserUncancelDepartment(visit, activeDeptInfo.activeDept)
                                    )

                                    const medlabItemsForHierarchy =
                                      medlabRequestsByVisit[visit.id] || []
                                    const hasRealLabDeptInHierarchy =
                                      activeDeptInfo.allDepts.some(
                                        (d) =>
                                          isLabVisitDepartment(d) &&
                                          String(d.status || "").toUpperCase() !==
                                            "CANCELLED",
                                      )
                                    const hasVirtualLabChild =
                                      medlabItemsForHierarchy.length > 0 &&
                                      !hasRealLabDeptInHierarchy
                                    const totalHierarchyCount =
                                      activeDeptInfo.allDepts.length +
                                      (hasVirtualLabChild ? 1 : 0)

                                    const isAtBilling =
                                      String(activeDeptInfo.status || "").toUpperCase() === "BILLING" ||
                                      String(activeDeptInfo.status || "").toUpperCase() === "DEPARTMENT_EDITING"
                                    const billingDuration = activeDeptInfo.duration

                                    const pillButton = (
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          e.stopPropagation()
                                        }
                                        onDoubleClick={(e) => {
                                          if (canUncancelActivePill && activeDeptInfo.activeDept) {
                                            e.stopPropagation()
                                            setDepartmentToUncancel({ visit, dept: activeDeptInfo.activeDept })
                                          }
                                        }}
                                        className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-all shadow-2xs cursor-pointer select-none whitespace-nowrap max-w-full border ${
                                          isAtBilling
                                            ? "bg-blue-500/15 hover:bg-blue-500/25 text-blue-700 dark:text-blue-300 border-blue-500/30"
                                            : "bg-secondary/15 hover:bg-secondary/25 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-foreground border-border/60 hover:border-border"
                                        } ${
                                          canUncancelActivePill ? "hover:border-rose-400" : ""
                                        }`}
                                        title={
                                          canUncancelActivePill
                                            ? "Double-click to re-enable this cancelled department, or click to view details"
                                            : "Click to view department timeline & details"
                                        }
                                        aria-label={`View department timeline for ${getPatientDisplayName(visit.patient)}`}
                                      >
                                        <span className="relative flex h-2 w-2 flex-shrink-0">
                                          {isAtBilling ? (
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                                          ) : isPillActive ? (
                                            <>
                                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                            </>
                                          ) : isPillPending ? (
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                                          ) : isPillCancelled ? (
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                          ) : (
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
                                          )}
                                        </span>
                                        <span className="font-semibold truncate max-w-[115px] sm:max-w-[170px]">
                                          {isAtBilling ? "At Billing" : "Departments"}
                                        </span>
                                        {isAtBilling && billingDuration && (
                                          <span className="text-[11px] opacity-80 font-normal whitespace-nowrap shrink-0">
                                            • {billingDuration}
                                          </span>
                                        )}
                                        {totalHierarchyCount > 0 && (
                                          <span className="text-[11px] bg-primary/10 text-primary font-bold px-1.5 py-0.2 rounded-full">
                                            {totalHierarchyCount}
                                          </span>
                                        )}
                                        <ChevronDown className="w-3 h-3 text-muted-foreground group-hover:text-foreground transition-colors ml-0.5 flex-shrink-0" />
                                      </button>
                                    )

                                    return (
                                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                        <Popover>
                                          <PopoverTrigger asChild>
                                            {pillButton}
                                          </PopoverTrigger>
                                          <PopoverContent
                                            align="start"
                                            sideOffset={6}
                                            className="w-72 sm:w-80 p-3 shadow-xl z-[150] bg-popover/95 backdrop-blur-xl border border-border/80"
                                          >
                                            <div className="space-y-2">
                                              <div className="flex items-center justify-between pb-1.5 border-b border-border/40">
                                                <h4 className="font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">
                                                  Departments
                                                </h4>
                                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                                                  {totalHierarchyCount}
                                                </span>
                                              </div>

                                              {totalHierarchyCount === 0 ? (
                                                <div className="flex items-start gap-3 p-3 rounded-xl bg-muted/40 border border-border/40">
                                                  <div className="mt-0.5 h-7 w-7 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                                                    <Clock className="w-3.5 h-3.5" />
                                                  </div>
                                                  <div className="flex-1 min-w-0 space-y-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                      <span className="font-semibold text-xs text-foreground">
                                                        Triage / Check-in
                                                      </span>
                                                      <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                                        In Progress
                                                      </span>
                                                    </div>
                                                    {canSeeTriageTimes && (
                                                      <>
                                                        <p className="text-[12px] text-muted-foreground">
                                                          Checked in:{" "}
                                                          {formatDepartmentTime(
                                                            visit.visitDate,
                                                          )}
                                                        </p>
                                                        <p className="text-[12px] font-medium text-blue-600 dark:text-blue-400">
                                                          Time in triage:{" "}
                                                          {formatDepartmentDuration(
                                                            visit.visitDate,
                                                          )}
                                                        </p>
                                                      </>
                                                    )}
                                                  </div>
                                                </div>
                                              ) : (
                                                <div className="space-y-1.5">
                                                  {(() => {
                                                    const rootDepts =
                                                      visit.departments || []
                                                    const orderedEntries: Array<{
                                                      dept: Visit["departments"][number]
                                                      isChild: boolean
                                                    }> = []
                                                    for (const rootDept of rootDepts) {
                                                      orderedEntries.push({
                                                        dept: rootDept,
                                                        isChild: false,
                                                      })
                                                      for (const child of rootDept.childVisitDepartments ||
                                                        []) {
                                                        orderedEntries.push({
                                                          dept: child,
                                                          isChild: true,
                                                        })
                                                      }
                                                    }
                                                    if (
                                                      orderedEntries.length === 0
                                                    ) {
                                                      for (const d of activeDeptInfo.allDepts) {
                                                        orderedEntries.push({
                                                          dept: d,
                                                          isChild: false,
                                                        })
                                                      }
                                                    }
                                                    return orderedEntries
                                                  })().map(
                                                    ({ dept, isChild }, idx) => {
                                                      const status = String(
                                                        dept.status || "",
                                                      ).toUpperCase()
                                                      const isPending =
                                                        status === "PENDING"
                                                      const isCompleted =
                                                        status ===
                                                          "COMPLETED" ||
                                                        status === "FINALISED"
                                                      const isCancelled =
                                                        status === "CANCELLED"
                                                      const isActive =
                                                        !isPending &&
                                                        !isCompleted &&
                                                        !isCancelled
                                                      const isThisUserDept =
                                                        isUserDept(
                                                          dept.department?.id,
                                                        ) ||
                                                        isUserDept(dept.id)
                                                      const canSeeThisDeptTimes =
                                                        canViewAllDeptTimes ||
                                                        Boolean(isThisUserDept) ||
                                                        (hasLabRole &&
                                                          isLabVisitDepartment(
                                                            dept,
                                                          ))
                                                      const canUncancelThisDept =
                                                        canUserUncancelDepartment(visit, dept)

                                                      return (
                                                        <div
                                                          key={dept.id || idx}
                                                          className={`relative group ${isChild ? "ml-3 pl-2.5 border-l border-border/70" : ""}`}
                                                        >
                                                          <div
                                                            onDoubleClick={(e) => {
                                                              e.stopPropagation()
                                                              if (canUncancelThisDept) {
                                                                setDepartmentToUncancel({ visit, dept })
                                                              }
                                                            }}
                                                            className={`px-2.5 py-1.5 rounded-lg border transition-colors ${
                                                              canUncancelThisDept
                                                                ? "cursor-pointer hover:border-rose-400/80 dark:hover:border-rose-500/80"
                                                                : ""
                                                            } ${
                                                              isActive
                                                                ? "bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/60 dark:border-blue-800/40"
                                                                : isCompleted
                                                                  ? "bg-emerald-50/30 dark:bg-emerald-950/10 border-border/40"
                                                                  : isCancelled
                                                                    ? "bg-rose-50/30 dark:bg-rose-950/10 border-border/40"
                                                                    : "bg-muted/20 border-border/40"
                                                            }`}
                                                          >
                                                            <div className="flex items-center justify-between gap-2">
                                                              <div className="flex items-center gap-1.5 min-w-0">
                                                                <span
                                                                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                                                    isActive
                                                                      ? "bg-blue-500"
                                                                      : isCompleted
                                                                        ? "bg-emerald-500"
                                                                        : isCancelled
                                                                          ? "bg-rose-500"
                                                                          : "bg-amber-400"
                                                                  }`}
                                                                />
                                                                <span className="font-medium text-xs text-foreground truncate">
                                                                  {dept.department
                                                                    ?.name ||
                                                                    "Unknown Department"}
                                                                </span>
                                                              </div>
                                                              <div className="flex items-center gap-1 flex-shrink-0">
                                                                {canUserSeeDeptAnswerStatus(dept) && (
                                                                  dept.hasFinalizedConsultationAnswers ? (
                                                                    <Check
                                                                      className="w-3 h-3 text-emerald-600 dark:text-emerald-400 stroke-[2.5]"
                                                                      aria-label="Finalised"
                                                                    />
                                                                  ) : dept.answerId ? (
                                                                    <span
                                                                      className="w-1.5 h-1.5 rounded-full bg-amber-400"
                                                                      title="Draft answers"
                                                                    />
                                                                  ) : null
                                                                )}
                                                                <span
                                                                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                                                    isActive
                                                                      ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                                                                      : isCompleted
                                                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                                                        : isCancelled
                                                                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                                                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                                                  }`}
                                                                >
                                                                  {isPending
                                                                    ? "Pending"
                                                                    : isCompleted
                                                                      ? "Done"
                                                                      : isCancelled
                                                                        ? canUncancelThisDept
                                                                          ? "Cancelled (2x click)"
                                                                          : "Cancelled"
                                                                        : "In Progress"}
                                                                </span>
                                                                {canUserCancelDepartment(dept, visit) && (
                                                                  <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                      e.stopPropagation()
                                                                      setDepartmentToCancel({ visit, dept })
                                                                    }}
                                                                    title={`Cancel ${dept.department?.name || "department"}`}
                                                                    aria-label={`Cancel ${dept.department?.name || "department"}`}
                                                                    className="p-0.5 rounded-full text-muted-foreground hover:text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                                                  >
                                                                    <X className="w-3 h-3" />
                                                                  </button>
                                                                )}
                                                              </div>
                                                            </div>

                                                            {canSeeThisDeptTimes && (
                                                              <div className="mt-1.5 space-y-0.5 text-[12px] text-muted-foreground">
                                                                <div className="flex items-center justify-between">
                                                                  <span>
                                                                    Created:
                                                                  </span>
                                                                  <span className="font-mono text-[11px]">
                                                                    {formatDepartmentTime(
                                                                      dept.createdAt,
                                                                      visit.visitDate,
                                                                    )}
                                                                  </span>
                                                                </div>

                                                                {isCompleted &&
                                                                  dept.completedAt && (
                                                                    <div className="flex items-center justify-between">
                                                                      <span>
                                                                        Completed:
                                                                      </span>
                                                                      <span className="font-mono text-[11px]">
                                                                        {formatDepartmentTime(
                                                                          dept.completedAt,
                                                                        )}
                                                                      </span>
                                                                    </div>
                                                                  )}

                                                                {isActive && (
                                                                  <div className="flex items-center justify-between font-medium text-blue-600 dark:text-blue-400">
                                                                    <span>
                                                                      Time in
                                                                      department:
                                                                    </span>
                                                                    <span>
                                                                      {formatDepartmentDuration(
                                                                        dept.createdAt,
                                                                        null,
                                                                        visit.visitDate,
                                                                      )}
                                                                    </span>
                                                                  </div>
                                                                )}

                                                                {isCompleted && (
                                                                  <div className="flex items-center justify-between font-medium text-emerald-600 dark:text-emerald-400">
                                                                    <span>
                                                                      Total
                                                                      duration:
                                                                    </span>
                                                                    <span>
                                                                      {formatDepartmentDuration(
                                                                        dept.createdAt,
                                                                        dept.completedAt,
                                                                        visit.visitDate,
                                                                      )}
                                                                    </span>
                                                                  </div>
                                                                )}

                                                                {isPending && (
                                                                  <div className="text-amber-600 dark:text-amber-400 font-medium pt-0.5">
                                                                    Status:
                                                                    Pending (Not
                                                                    yet started)
                                                                  </div>
                                                                )}
                                                              </div>
                                                            )}

                                                            {!canSeeThisDeptTimes &&
                                                              isPending && (
                                                                <div className="mt-1.5 text-[12px] text-amber-600 dark:text-amber-400 font-medium">
                                                                  Status:
                                                                  Pending (Not
                                                                  yet started)
                                                                </div>
                                                              )}

                                                            {dept.notes &&
                                                              dept.notes
                                                                .newNotes >
                                                                0 &&
                                                              canSeeUnreadNotesForDept(
                                                                visit,
                                                                dept,
                                                              ) && (
                                                                <div className="mt-1.5 pt-1.5 border-t border-border/30 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                                                                  {
                                                                    dept.notes
                                                                      .newNotes
                                                                  }{" "}
                                                                  new note(s)
                                                                </div>
                                                              )}

                                                            {canSeeProducts && (() => {
                                                              const deptProducts = (dept.products || []) as any[]
                                                              const childProducts = ((dept.childVisitDepartments || []) as any[]).flatMap(
                                                                (c: any) => c.products || [],
                                                              )
                                                              const allDeptProducts = [...deptProducts, ...childProducts]
                                                              if (allDeptProducts.length === 0) return null
                                                              return (
                                                                <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between">
                                                                  <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary/15 hover:bg-secondary/30 text-[12px] text-foreground font-medium cursor-help transition-all border border-border/50 shadow-2xs hover:border-border">
                                                                        <Package className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                                                                        <span>
                                                                          {allDeptProducts.length} product{allDeptProducts.length === 1 ? "" : "s"}
                                                                        </span>
                                                                      </div>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent side="right" align="start" className="max-w-xs p-2.5 z-[150]">
                                                                      {renderDepartmentProductsHover(dept)}
                                                                    </TooltipContent>
                                                                  </Tooltip>
                                                                </div>
                                                              )
                                                            })()}
                                                          </div>
                                                        </div>
                                                      )
                                                    },
                                                  )}
                                                  {hasVirtualLabChild && (() => {
                                                    const labDone = isLabCompletedUtil(visit, medlabItemsForHierarchy)
                                                    const labHold = isLabOnHoldUtil(visit, medlabItemsForHierarchy)
                                                    const labActive = isLabInCareUtil(visit, medlabItemsForHierarchy)
                                                    const labReleased = medlabItemsForHierarchy.filter((i) => i.status === "RELEASED").length
                                                    const earliestLabTime = medlabItemsForHierarchy
                                                      .map((it) => it.orderedAt)
                                                      .filter((v): v is string => Boolean(v))
                                                      .sort()[0]
                                                    const canSeeLabTime = canViewAllDeptTimes || hasLabRole
                                                    return (
                                                      <div
                                                        key="virtual-lab-child"
                                                        className="relative group ml-3 pl-2.5 border-l border-border/70"
                                                      >
                                                        <div
                                                          className={`px-2.5 py-1.5 rounded-lg border transition-colors ${
                                                            labActive
                                                              ? "bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/60 dark:border-blue-800/40"
                                                              : labDone
                                                                ? "bg-emerald-50/30 dark:bg-emerald-950/10 border-border/40"
                                                                : "bg-muted/20 border-border/40"
                                                          }`}
                                                        >
                                                          <div className="flex items-center justify-between gap-2">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                              <span
                                                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                                                  labActive
                                                                    ? "bg-blue-500"
                                                                    : labDone
                                                                      ? "bg-emerald-500"
                                                                      : "bg-amber-400"
                                                                }`}
                                                              />
                                                              <span className="font-medium text-xs text-foreground truncate">
                                                                Laboratory
                                                              </span>
                                                              <span className="text-[10px] text-muted-foreground shrink-0">
                                                                {labReleased}/{medlabItemsForHierarchy.length}
                                                              </span>
                                                            </div>
                                                            <span
                                                              className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
                                                                labActive
                                                                  ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                                                                  : labDone
                                                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                                                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                                              }`}
                                                            >
                                                              {labDone
                                                                ? "Done"
                                                                : labHold
                                                                  ? "On Hold"
                                                                  : labActive
                                                                    ? "In Progress"
                                                                    : "Pending"}
                                                            </span>
                                                          </div>
                                                          {canSeeLabTime && earliestLabTime && (
                                                            <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                                                              <span>Ordered: {formatDepartmentTime(earliestLabTime)}</span>
                                                              <span className="font-medium text-blue-600 dark:text-blue-400">
                                                                {formatDepartmentDuration(earliestLabTime, null)}
                                                              </span>
                                                            </div>
                                                          )}
                                                        </div>
                                                      </div>
                                                    )
                                                  })()}
                                                </div>
                                              )}
                                              {activeDeptInfo.previousDepartmentName && (
                                                <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                                                  From:{" "}
                                                  <span className="font-medium text-foreground">
                                                    {activeDeptInfo.previousDepartmentName}
                                                  </span>
                                                </div>
                                              )}
                                              {(() => {
                                                const nextLocs = parseNextLocations((visit as any).nextLocations)
                                                if (nextLocs.length === 0) return null
                                                return (
                                                  <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                                                    Next:{" "}
                                                    <span className="font-medium text-foreground">
                                                      {nextLocs.map((n) => n.name).join(", ")}
                                                    </span>
                                                  </div>
                                                )
                                              })()}
                                              <VisitFlowHistory visitId={visit.id} />
                                            </div>
                                          </PopoverContent>
                                        </Popover>
                                        {getVisitFlowBadges(visit)
                                          .filter((badge) => !badge.id.startsWith("loc_"))
                                          .map((badge) => {
                                          if (badge.id === "returned_from_billing") {
                                            const returnReason = (visit as any).lastReturnReason?.trim() || ""
                                            return (
                                              <Tooltip key={badge.id}>
                                                <TooltipTrigger asChild>
                                                  <span
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shadow-2xs select-none bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40 ring-1 ring-amber-500/20 animate-in fade-in cursor-help"
                                                  >
                                                    <RotateCcw className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                                    <span>{badge.label}</span>
                                                    {returnReason && (
                                                      <span className="hidden sm:inline-block max-w-[150px] truncate text-[10px] font-normal text-amber-700 dark:text-amber-300 opacity-90 border-l border-amber-500/30 pl-1.5 ml-0.5">
                                                        “{returnReason}”
                                                      </span>
                                                    )}
                                                  </span>
                                                </TooltipTrigger>
                                                <TooltipContent side="top" className="max-w-xs text-xs p-2.5 z-[150] bg-popover/95 backdrop-blur-md">
                                                  <div className="space-y-1">
                                                    <p className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                                      <RotateCcw className="w-3.5 h-3.5" />
                                                      Returned from Billing
                                                    </p>
                                                    {returnReason ? (
                                                      <p className="text-foreground text-[11px] leading-relaxed">
                                                        <span className="font-medium text-muted-foreground">Reason: </span>
                                                        {returnReason}
                                                      </p>
                                                    ) : (
                                                      <p className="text-muted-foreground text-[11px]">
                                                        Patient was returned to consultation for order or prescription adjustment.
                                                      </p>
                                                    )}
                                                  </div>
                                                </TooltipContent>
                                              </Tooltip>
                                            )
                                          }

                                          return (
                                            <span
                                              key={badge.id}
                                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shadow-2xs select-none ${
                                                badge.variant === "amber"
                                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                                  : badge.variant === "emerald"
                                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                                    : badge.variant === "sky"
                                                      ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                                                      : badge.variant === "purple"
                                                        ? "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30"
                                                        : badge.variant === "teal"
                                                          ? "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30"
                                                          : badge.variant === "blue"
                                                            ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                                                            : "bg-muted text-muted-foreground border-border/50"
                                              }`}
                                            >
                                              {badge.iconName === "rotate-ccw" && (
                                                <RotateCcw className="w-3 h-3" />
                                              )}
                                              {badge.iconName === "flask" && (
                                                <Activity className="w-3 h-3" />
                                              )}
                                              {badge.iconName === "activity" && (
                                                <Activity className="w-3 h-3" />
                                              )}
                                              {badge.iconName === "bed" && (
                                                <Calendar className="w-3 h-3" />
                                              )}
                                              {badge.iconName === "receipt" && (
                                                <ReceiptText className="w-3 h-3" />
                                              )}
                                              {badge.iconName === "check" && (
                                                <CheckCircle className="w-3 h-3" />
                                              )}
                                              <span>{badge.label}</span>
                                            </span>
                                          )
                                        })}
                                      </div>
                                    )
                                  })()}
                                </div>
                              </div>
                              <div
                                className={`flex items-center gap-2 flex-wrap ${viewMode === "grid" ? "justify-center w-full" : "justify-end lg:justify-start lg:flex-nowrap"}`}
                              >
                                {(() => {
                                  const allFlattenedDepts = flattenVisitDepartments(visit.departments || [])
                                  const matchingClinicianDepts = allFlattenedDepts.filter((d) => {
                                    const deptId = String(d?.department?.id || d?.id || "")
                                    const processors = (d as any)?.processors || []
                                    const isAssigned = processors.some(
                                      (p: any) => String(p?.id || "") === String(doctor?.id || ""),
                                    )
                                    return (deptId && userDepartmentIds.includes(deptId)) || isAssigned
                                  })

                                  const matchingLabDept =
                                    allFlattenedDepts.find((d) => {
                                      const deptId = String(d?.department?.id || d?.id || "")
                                      return isLabVisitDepartment(d) && deptId && userDepartmentIds.includes(deptId)
                                    }) || allFlattenedDepts.find((d) => isLabVisitDepartment(d))

                                  const matchingActiveDept =
                                    matchingClinicianDepts.find((d) => {
                                      const st = String(d.status || "").toUpperCase()
                                      return st !== "FINALISED" && st !== "CANCELLED" && st !== "COMPLETED"
                                    }) ||
                                    getMatchingUserDepartment(visit, { mustBeClosed: false }) ||
                                    (visit.departments || []).find((d) => {
                                      const deptId = String(d?.department?.id || d?.id || "")
                                      const st = String(d.status || "").toUpperCase()
                                      return deptId && userDepartmentIds.includes(deptId) && st !== "FINALISED" && st !== "CANCELLED"
                                    })

                                  const matchedClosedDepartment =
                                    matchingClinicianDepts.find((d) => {
                                      const st = String(d.status || "").toUpperCase()
                                      return st === "FINALISED" || st === "COMPLETED"
                                    }) ||
                                    getMatchingUserDepartment(visit, { mustBeClosed: true })

                                  const ansState = getVisitAnswerState(visit)
                                  const hasAnyFinalizedDept = (visit.departments || []).some(isDeptFinalized)
                                  const hasUserFinalizedDept = matchingClinicianDepts.some(isDeptFinalized)

                                  const hasFinalizedAnswer = Boolean(
                                    ansState.isFinalised ||
                                      hasUserFinalizedDept ||
                                      hasAnyFinalizedDept,
                                  )

                                  const hasDraftAnswer = Boolean(
                                    !hasFinalizedAnswer &&
                                      (ansState.hasDraft ||
                                        matchingActiveDept?.answerId ||
                                        matchedClosedDepartment?.answerId),
                                  )

                                  const isEligibleForContinue = Boolean(
                                    matchingActiveDept &&
                                      matchingActiveDept.status !== "FINALISED" &&
                                      matchingActiveDept.status !== "CANCELLED",
                                  )

                                  const isCompletedDepartment =
                                    String(matchingActiveDept?.status || "").toUpperCase() === "COMPLETED" ||
                                    String(matchedClosedDepartment?.status || "").toUpperCase() === "COMPLETED" ||
                                    visit.status === "COMPLETED"

                                  const consultButtonLabel =
                                    matchingActiveDept?.status === "BILLING" ||
                                    matchingActiveDept?.status === "ACTIVE" ||
                                    (hasDraftAnswer && isEligibleForContinue)
                                      ? "Continue"
                                      : "Start Consult"

                                  const showClinicianActions =
                                    !hasLabRole &&
                                    canSeeVisitActionButtons &&
                                    canSeeConsultButton &&
                                    hasClinicianOrDoctorRole

                                  const labProducts = matchingLabDept?.products || []
                                  const medlabRequestItems = medlabRequestsByVisit[visit.id] || []
                                  const medlabOrderItemCount = medlabRequestItems.length
                                  const medlabReleasedCount = medlabRequestItems.filter(
                                    (it) => it.status === "RELEASED",
                                  ).length
                                  const medlabInProgressCount = medlabRequestItems.filter(
                                    (it) =>
                                      it.status === "IN_PROGRESS" ||
                                      it.status === "RESULTED" ||
                                      it.status === "VERIFIED",
                                  ).length
                                  const hasLabProgress =
                                    medlabReleasedCount > 0 || medlabInProgressCount > 0
                                  const isLabAllDone =
                                    medlabOrderItemCount > 0 &&
                                    medlabReleasedCount === medlabOrderItemCount
                                  const isLabContinue =
                                    hasLabProgress ||
                                    String(matchingLabDept?.status || "").toUpperCase() ===
                                      "IN_PROGRESS" ||
                                    String(matchingLabDept?.status || "").toUpperCase() ===
                                      "ACTIVE"
                                  const labBilledCount = labProducts.filter(
                                    (p: any) => getVisitProductBillingState(p) === "BILLED",
                                  ).length
                                  const labUnbilledCount = labProducts.length - labBilledCount
                                  const labTooltipItems: Array<MedlabRequestSummaryItem> =
                                    labProducts.length > 0
                                      ? labProducts.map((p: any) => {
                                          const pName = p.product?.name || "Lab Examination"
                                          const matched = medlabRequestItems.find(
                                            (m) => m.name.toLowerCase() === String(pName).toLowerCase(),
                                          )
                                          return {
                                            name: pName,
                                            billingRequired: true,
                                            billed: getVisitProductBillingState(p) === "BILLED",
                                            status: matched?.status,
                                          }
                                        })
                                      : medlabRequestItems
                                  const labBillingBadge =
                                    labProducts.length === 0
                                      ? medlabOrderItemCount > 0
                                        ? isLabAllDone
                                          ? {
                                              label: `Lab Completed (${medlabReleasedCount}/${medlabOrderItemCount})`,
                                              tooltip: `All ${medlabOrderItemCount} lab exam(s) released`,
                                              className:
                                                "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
                                            }
                                          : hasLabProgress
                                            ? {
                                                label: `${medlabReleasedCount}/${medlabOrderItemCount} Done`,
                                                tooltip: `${medlabReleasedCount} released, ${medlabInProgressCount} in progress of ${medlabOrderItemCount} exam(s)`,
                                                className:
                                                  "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
                                              }
                                            : {
                                                label: `${medlabOrderItemCount} Lab Request${medlabOrderItemCount === 1 ? "" : "s"}`,
                                                tooltip: `${medlabOrderItemCount} ordered lab exam(s) in MedLab`,
                                                className:
                                                  "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800",
                                              }
                                        : {
                                            label: "No Exams",
                                            tooltip: "No lab exams ordered on this department yet",
                                            className:
                                              "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
                                          }
                                      : labUnbilledCount === 0
                                      ? {
                                          label: isLabAllDone
                                            ? `Lab Completed (${medlabReleasedCount}/${medlabOrderItemCount})`
                                            : hasLabProgress
                                              ? `${medlabReleasedCount}/${medlabOrderItemCount} Done`
                                              : "Exams Billed",
                                          tooltip: `All ${labBilledCount} lab exam(s) have been billed`,
                                          className:
                                            "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
                                        }
                                      : labBilledCount > 0
                                      ? {
                                          label: `Partially Billed (${labBilledCount}/${labProducts.length})`,
                                          tooltip: `${labBilledCount} billed, ${labUnbilledCount} not yet billed`,
                                          className:
                                            "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
                                        }
                                      : {
                                          label: "Not Billed",
                                          tooltip: `${labUnbilledCount} lab exam(s) not yet billed`,
                                          className:
                                            "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
                                        }

                                  return (
                                    <>
                                      {hasLabRole && (matchingLabDept || (medlabRequestsByVisit[visit.id] || []).length > 0) && (
                                        <>
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <span
                                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${labBillingBadge.className}`}
                                              >
                                                {labBillingBadge.label}
                                              </span>
                                            </TooltipTrigger>
                                            <TooltipContent className="max-w-xs p-2.5">
                                              {labTooltipItems.length === 0 ? (
                                                <p className="text-xs">{labBillingBadge.tooltip}</p>
                                              ) : (
                                                <div className="space-y-1.5 text-xs">
                                                  <p className="font-semibold text-foreground">
                                                    Lab Requests ({labTooltipItems.length})
                                                  </p>
                                                  <div className="space-y-1">
                                                    {labTooltipItems.map((item, idx) => {
                                                      const st = String(item.status || "").toUpperCase()
                                                      const statusLabel =
                                                        st === "RELEASED"
                                                          ? "Completed"
                                                          : st === "VERIFIED"
                                                            ? "Verified"
                                                            : st === "IN_PROGRESS" || st === "RESULTED"
                                                              ? "In Progress"
                                                              : !item.billingRequired
                                                                ? "Pending"
                                                                : item.billed
                                                                  ? "Pending"
                                                                  : "Requires billing"
                                                      const statusTone =
                                                        st === "RELEASED"
                                                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                                          : st === "VERIFIED" || st === "IN_PROGRESS" || st === "RESULTED"
                                                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                                            : !item.billingRequired || item.billed
                                                              ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                                                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                                      return (
                                                        <div
                                                          key={idx}
                                                          className="flex items-center justify-between gap-3"
                                                        >
                                                          <span className="truncate">{item.name}</span>
                                                          <span
                                                            className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full ${statusTone}`}
                                                          >
                                                            {statusLabel}
                                                          </span>
                                                        </div>
                                                      )
                                                    })}
                                                  </div>
                                                </div>
                                              )}
                                            </TooltipContent>
                                          </Tooltip>

                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation()
                                                  setNavigatingVisitId(visit.id)
                                                  router.push(
                                                    matchingLabDept
                                                      ? `/lab?visitId=${visit.id}&visitDepartmentId=${matchingLabDept.id}`
                                                      : `/lab?visitId=${visit.id}`,
                                                  )
                                                }}
                                                disabled={navigatingVisitId === visit.id}
                                                title={isLabAllDone ? "View Lab" : isLabContinue ? "Continue" : "Lab"}
                                                aria-label={isLabAllDone ? "View Lab" : isLabContinue ? "Continue" : "Lab"}
                                                className="h-8 w-8 sm:h-9 sm:w-9 bg-cyan-600 hover:bg-cyan-700 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                              >
                                                {navigatingVisitId === visit.id ? (
                                                  <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                                ) : isLabContinue && !isLabAllDone ? (
                                                  <Play className="w-4 h-4 flex-shrink-0" />
                                                ) : (
                                                  <FlaskConical className="w-4 h-4 flex-shrink-0" />
                                                )}
                                              </button>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                              <p>
                                                {isLabAllDone
                                                  ? "View Lab"
                                                  : isLabContinue
                                                    ? "Continue"
                                                    : "Lab"}
                                              </p>
                                            </TooltipContent>
                                          </Tooltip>
                                        </>
                                      )}
                                      {canViewPatientHistory && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                handleViewPatientHistory(visit)
                                              }}
                                              title="View Patient History"
                                              aria-label="View Patient History"
                                              className="h-8 w-8 sm:h-9 sm:w-9 bg-amber-600 hover:bg-amber-700 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                            >
                                              <History className="w-4 h-4 flex-shrink-0" />
                                            </button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            <p>View Patient History</p>
                                          </TooltipContent>
                                        </Tooltip>
                                      )}

                                      {showClinicianActions && hasFinalizedAnswer && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                handlePreviewConsultation(visit)
                                              }}
                                              title="Preview Consultation"
                                              aria-label="Preview Consultation"
                                              className="h-8 w-8 sm:h-9 sm:w-9 bg-slate-500 hover:bg-slate-600 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                            >
                                              <Eye className="w-4 h-4 flex-shrink-0" />
                                            </button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            <p>Preview Consultation</p>
                                          </TooltipContent>
                                        </Tooltip>
                                      )}

                                      {showClinicianActions && canConsultVisit(visit) && !isCompletedDepartment && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                setNavigatingVisitId(visit.id)
                                                handleConsultVisit(visit)
                                              }}
                                              title={
                                                navigatingVisitId === visit.id
                                                  ? "Starting consultation…"
                                                  : consultButtonLabel
                                              }
                                              aria-label={
                                                navigatingVisitId === visit.id
                                                  ? "Starting consultation"
                                                  : consultButtonLabel
                                              }
                                              disabled={navigatingVisitId === visit.id}
                                              className="h-8 w-8 sm:h-9 sm:w-9 bg-green-500 hover:bg-green-600 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                            >
                                              {navigatingVisitId === visit.id ? (
                                                <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                              ) : (
                                                <Stethoscope className="w-4 h-4 flex-shrink-0" />
                                              )}
                                            </button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            <p>
                                              {navigatingVisitId === visit.id
                                                ? "Starting consultation…"
                                                : consultButtonLabel}
                                            </p>
                                          </TooltipContent>
                                        </Tooltip>
                                      )}

                                      {showClinicianActions &&
                                        canEditConsultationAnswers &&
                                        (isCompletedDepartment || matchedClosedDepartment) && (
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation()
                                                  handleEditConsultation(visit)
                                                }}
                                                title="Edit Consultation"
                                                aria-label="Edit Consultation"
                                                className="h-8 w-8 sm:h-9 sm:w-9 bg-slate-700 hover:bg-slate-800 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                              >
                                                <FilePenLine className="w-4 h-4 flex-shrink-0" />
                                              </button>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                              <p>Edit Consultation</p>
                                            </TooltipContent>
                                          </Tooltip>
                                        )}
                                    </>
                                  )
                                })()}

                                {canSeeVisitActionButtons &&
                                  hasNurseRole &&
                                  (visit.status === "CREATED" ||
                                    visit.status === "IN_PROGRESS") && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setNavigatingVisitId(visit.id)
                                            handleTriageVisit(visit)
                                          }}
                                          title="Open Triage"
                                          aria-label="Open Triage"
                                          disabled={navigatingVisitId === visit.id}
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                        >
                                          {navigatingVisitId === visit.id ? (
                                            <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                          ) : (
                                            <Activity className="w-4 h-4 flex-shrink-0" />
                                          )}
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Triage</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                {canSeeAddDepartment &&
                                  canAddDepartment(visit) &&
                                  !isDischarged(visit) && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleAddDepartment(visit)
                                          }}
                                          title="Add Department"
                                          aria-label="Add Department"
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-purple-500 hover:bg-purple-600 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                        >
                                          <Plus className="w-4 h-4 flex-shrink-0" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Add Department</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                {canSeeDischargeButton &&
                                  canDischargeVisit(visit) && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setDischargeConfirmVisit(visit)
                                          }}
                                          title="Discharge Patient"
                                          aria-label="Discharge Patient"
                                          disabled={discharging}
                                          className="px-2 sm:px-4 py-1.5 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-medium rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center gap-1 sm:gap-2 whitespace-nowrap"
                                        >
                                          {discharging && dischargeConfirmVisit?.id === visit.id ? (
                                            <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                          ) : (
                                            <CheckCircle className="w-4 h-4 flex-shrink-0" />
                                          )}
                                          <span className="hidden sm:inline lg:hidden">
                                            Discharge
                                          </span>
                                          <span className="hidden lg:inline">
                                            Discharge
                                          </span>
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Discharge Patient (set visit to completed)</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                {canSeeBillButton && (
                                  isVisitBeingEditedForBilling(visit) ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setNavigatingVisitId(visit.id)
                                            handleGoToBilling(visit)
                                          }}
                                          title="Continue billing"
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-amber-500 hover:bg-amber-600 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center relative"
                                        >
                                          {navigatingVisitId === visit.id ? (
                                            <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                          ) : (
                                            <ReceiptText className="w-4 h-4 flex-shrink-0" />
                                          )}
                                          <span className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center border border-white">
                                            ✎
                                          </span>
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Continue billing (Edit mode)</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : isVisitStillUnderConsultation(visit) ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            toast.info("This visit is currently under consultation and has not been sent to billing yet.")
                                          }}
                                          title="Under Consultation — Not yet sent to billing (Coming Soon)"
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-full border border-dashed border-amber-400 dark:border-amber-600 transition-all duration-200 flex items-center justify-center"
                                        >
                                          <Clock className="w-4 h-4 flex-shrink-0 text-amber-500 animate-pulse" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Under Consultation — Coming soon for billing</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : hasUnbilledItems(visit) && isVisitSentForBillingOrEditing(visit) ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setNavigatingVisitId(visit.id)
                                            handleGoToBilling(visit)
                                          }}
                                          title="Bill Visit"
                                          disabled={navigatingVisitId === visit.id}
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-blue-500 hover:bg-blue-600 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                        >
                                          {navigatingVisitId === visit.id ? (
                                            <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                          ) : (
                                            <ReceiptText className="w-4 h-4 flex-shrink-0" />
                                          )}
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        {renderBillingTooltipContent(
                                          visit,
                                          unbilledProductCount,
                                          unbilledProductNames,
                                          billedProductCount,
                                          billedProductNames,
                                          departmentsReadyForBilling,
                                        )}
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : canPreviewVisitInvoice(visit) ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            void handlePreviewInvoice(visit)
                                          }}
                                          title={
                                            visit.linkedInsurances && visit.linkedInsurances.length > 0
                                              ? "Preview Invoices (Insurance & Patient)"
                                              : "Preview Invoice"
                                          }
                                          disabled={
                                            printingVisitId === visit.id
                                          }
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center relative"
                                        >
                                          <ReceiptText
                                            className={`w-4 h-4 flex-shrink-0 ${printingVisitId === visit.id ? "animate-spin" : ""}`}
                                          />
                                          <span className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center border border-white">
                                            ✓
                                          </span>
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>
                                          {visit.linkedInsurances && visit.linkedInsurances.length > 0
                                            ? "Preview Invoices (Insurance & Patient)"
                                            : "Preview Invoice"}
                                        </p>
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : null
                                )}

                                {/* Manager role buttons */}
                                {(hasManagerRole || hasAdminRole) && (
                                  <>
                                    {/* Manager: Preview Consultation */}
                                    {(visit.status === "COMPLETED" ||
                                      visit.status === "IN_PROGRESS" ||
                                      visit.status === "CREATED") &&
                                      (visit.departments || []).some(
                                        (d) => d.answerId,
                                      ) && (
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              handleManagerPreviewConsultation(visit)
                                            }}
                                            title="Preview Consultation"
                                            aria-label="Preview Consultation"
                                            className="h-8 w-8 sm:h-9 sm:w-9 bg-slate-500 hover:bg-slate-600 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                          >
                                            <Eye className="w-4 h-4 flex-shrink-0" />
                                          </button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          <p>Preview Consultation</p>
                                        </TooltipContent>
                                      </Tooltip>
                                    )}

                                    {/* Manager: Finalise Visit */}
                                    {(visit.status === "COMPLETED" || visit.status === "FINALISED") && (
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              if (canFinaliseVisit(visit)) {
                                                void handleFinaliseVisit(visit)
                                              }
                                            }}
                                            title="Finalise Visit"
                                            aria-label="Finalise Visit"
                                            disabled={finalisingVisit || !canFinaliseVisit(visit)}
                                            className={`px-2 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-full shadow-md transition-all duration-200 whitespace-nowrap flex items-center gap-1 sm:gap-2 ${
                                              canFinaliseVisit(visit)
                                                ? "bg-teal-600 hover:bg-teal-700 text-white hover:shadow-lg"
                                                : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed"
                                            }`}
                                          >
                                            {finalisingVisit ? (
                                              <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin" />
                                            ) : canFinaliseVisit(visit) ? (
                                              <CheckCircle className="w-4 h-4 flex-shrink-0" />
                                            ) : (
                                              <Info className="w-4 h-4 flex-shrink-0" />
                                            )}
                                            <span className="hidden sm:inline lg:hidden">
                                              Finalise
                                            </span>
                                            <span className="hidden lg:inline">
                                              {finalisingVisit ? "Finalising…" : canFinaliseVisit(visit) ? "Finalise Visit" : "Not Ready"}
                                            </span>
                                          </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="bottom" className="max-w-xs">
                                          {canFinaliseVisit(visit) ? (
                                            <p>Finalise Visit — locks all departments, no more edits</p>
                                          ) : (
                                            <div>
                                              <p className="font-medium mb-1">Cannot finalise yet:</p>
                                              <ul className="list-disc list-inside space-y-0.5">
                                                {getFinaliseBlockers(visit).map((reason, i) => (
                                                  <li key={i} className="text-xs">• {reason}</li>
                                                ))}
                                              </ul>
                                            </div>
                                          )}
                                        </TooltipContent>
                                      </Tooltip>
                                    )}

                                    {/* Manager: Manage & Audit Detailed View */}
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            router.push(`/visits/manage?visitId=${visit.id}`)
                                          }}
                                          title="Manage & Audit Visit"
                                          aria-label="Manage & Audit Visit"
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                        >
                                          <SlidersHorizontal className="w-4 h-4 flex-shrink-0" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Manage &amp; Audit Visit</p>
                                      </TooltipContent>
                                    </Tooltip>

                                    {/* Manager: Settings */}
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleOpenSettings(visit)
                                          }}
                                          title="Visit Settings"
                                          aria-label="Visit Settings"
                                          className="h-8 w-8 sm:h-9 sm:w-9 bg-slate-700 hover:bg-slate-800 text-white rounded-full shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center"
                                        >
                                          <Settings className="w-4 h-4 flex-shrink-0" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Visit Settings</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </>
                                )}

                                {/* Cancel Visit button: for RECEPTION, FINANCE, MANAGER, ADMIN when no products/billing exist */}
                                {canUserCancelWholeVisit(visit) && (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          setVisitToCancel(visit)
                                        }}
                                        title="Cancel Visit"
                                        aria-label="Cancel Visit"
                                        className="h-8 w-8 sm:h-9 sm:w-9 bg-rose-100 hover:bg-rose-200 text-rose-700 dark:bg-rose-950/40 dark:hover:bg-rose-950/80 dark:text-rose-400 rounded-full border border-rose-300 dark:border-rose-900/60 shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center cursor-pointer"
                                      >
                                        <Ban className="w-4 h-4 flex-shrink-0 text-rose-600 dark:text-rose-400" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>Cancel Visit — No products or services billed</p>
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>

                  {/* Discharged Tab Automatic Continuous Scroll Sentinel & Status */}
                  {statusFilter === "COMPLETED" && (
                    <div
                      ref={completedSentinelRef}
                      className="w-full py-2"
                    >
                      {loadingOlderCompleted ? (
                        viewMode === "grid" ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {[1, 2, 3].map((idx) => (
                              <div
                                key={`completed-skeleton-grid-${idx}`}
                                className="p-4 bg-card/80 dark:bg-slate-900/70 backdrop-blur-sm border border-border/50 dark:border-slate-800 rounded-2xl animate-pulse h-full"
                              >
                                <div className="space-y-4">
                                  <div className="space-y-3">
                                    <div className="flex items-center gap-3">
                                      <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                                      <div className="min-w-0 flex-1 space-y-2">
                                        <Skeleton className="h-4 w-3/5 max-w-40" />
                                        <Skeleton className="h-3 w-1/2 max-w-28" />
                                      </div>
                                    </div>
                                    <div className="space-y-2">
                                      <Skeleton className="h-3 w-full max-w-52" />
                                      <Skeleton className="h-3 w-2/3 max-w-40" />
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <Skeleton className="h-8 w-24 rounded-full" />
                                    <Skeleton className="h-8 w-20 rounded-full" />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {[1, 2, 3].map((idx) => (
                              <div
                                key={`completed-skeleton-list-${idx}`}
                                className="p-4 bg-card/80 dark:bg-slate-900/70 backdrop-blur-sm border border-border/50 dark:border-slate-800 rounded-2xl animate-pulse"
                              >
                                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                                    <div className="min-w-0 flex-1 space-y-2">
                                      <Skeleton className="h-4 w-3/5 max-w-64" />
                                      <Skeleton className="h-3 w-2/5 max-w-40" />
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Skeleton className="h-8 w-24 rounded-full" />
                                    <Skeleton className="h-8 w-24 rounded-full" />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )
                      ) : null}
                    </div>
                  )}
              </div>
            </div>
          </div>
        </div>

      <DashboardMobileUi
        canSeeRegisterAndCreate={canSeeRegisterAndCreate}
        allVisits={allVisits}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        mobileSearchActive={mobileSearchActive}
        setMobileSearchActive={setMobileSearchActive}
        showMobileActionSheet={showMobileActionSheet}
        setShowMobileActionSheet={setShowMobileActionSheet}
        setShowPatientRegistrationModal={setShowPatientRegistrationModal}
        openVisitCreationModal={openVisitCreationModal}
      />

      {patientHistoryOpen && patientHistoryVisit && (
        <PatientHistorySidePane
          patientId={String(patientHistoryVisit.patient.id)}
          currentVisitId={String(patientHistoryVisit.id)}
          onPreviewDepartmentAnswers={({
            answerId,
            departmentName,
            patientName,
            visitId,
            visitDepartmentId,
            visitDepartment,
          }) => {
            setPreviewConsultationContext({
              answerId,
              departmentName,
              patientName,
              visitId: visitId || null,
              visitDepartmentId: visitDepartmentId || null,
              visitDepartment: visitDepartment || null,
              previewStartedAt: Date.now(),
            })
            setPreviewConsultationOpen(true)
          }}
          onClose={() => setPatientHistoryOpen(false)}
        />
      )}

      {/* Modals */}
      {showPatientRegistrationModal && (
        <PatientRegistrationModal
          isOpen={showPatientRegistrationModal}
          onClose={() => setShowPatientRegistrationModal(false)}
          onPatientRegistered={handlePatientRegistered}
          hideSearchPanel={
            typeof window !== "undefined" && window.innerWidth < 768
          }
        />
      )}

      {showVisitCreationModal && (
        <VisitCreationModal
          isOpen={showVisitCreationModal}
          onClose={closeVisitCreationModal}
          onVisitCreated={handleVisitCreated}
          preSelectedPatientId={registeredPatientId ?? undefined}
        />
      )}

      {selectedVisitForDepartment && addDepartmentModalOpen && (
        <AddDepartmentModal
          visit={selectedVisitForDepartment}
          isOpen={addDepartmentModalOpen}
          onClose={() => {
            setAddDepartmentModalOpen(false)
            setSelectedVisitForDepartment(null)
          }}
          onSuccess={handleAddDepartmentSuccess}
        />
      )}

      <ConsultationPreviewSheet
        open={previewConsultationOpen}
        onOpenChange={(open) => {
          setPreviewConsultationOpen(open)
          if (!open) {
            setPreviewConsultationContext(null)
          }
        }}
        answerId={previewConsultationContext?.answerId || null}
        departmentName={previewConsultationContext?.departmentName}
        patientName={previewConsultationContext?.patientName}
        visitId={previewConsultationContext?.visitId}
        visitDepartmentId={previewConsultationContext?.visitDepartmentId}
        visitDepartment={previewConsultationContext?.visitDepartment || null}
        previewStartedAt={previewConsultationContext?.previewStartedAt || null}
      />
      <BillingPreviewSheet
        open={previewOpen}
        onOpenChange={(open) => {
          setPreviewOpen(open)
          if (!open) {
            setPreviewVisitBilling(null)
            setPreviewDepartmentId(null)
            setPreviewVisit(null)
            setPreviewStartedAt(null)
          }
        }}
        visit={previewVisit}
        billingData={null}
        visitBilling={previewVisitBilling}
        selectedDepartmentId={previewDepartmentId}
        onDepartmentSelect={setPreviewDepartmentId}
        previewStartedAt={previewStartedAt}
        onPrintInvoice={handleDownloadInvoice}
        onDownloadInvoice={handleDownloadInvoice}
        canViewMore={hasFinanceRole}
        printingInvoice={Boolean(downloadingInvoiceId)}
        onViewMore={() => {
          if (previewVisit) {
            router.push(`/billing?visitId=${previewVisit.id}`)
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(dischargeConfirmVisit)}
        onOpenChange={(open) => {
          if (!open) setDischargeConfirmVisit(null)
        }}
        title="Discharge this patient?"
        description="Discharging will set the visit status to COMPLETED."
        confirmLabel="Discharge"
        busy={discharging}
        onConfirm={() => {
          if (!dischargeConfirmVisit || discharging) return
          void handleDischargeVisit(dischargeConfirmVisit)
        }}
      />

      <ConfirmDialog
        open={!!departmentToUncancel}
        onOpenChange={(open) => !open && setDepartmentToUncancel(null)}
        title="Re-enable Department"
        description={
          departmentToUncancel ? (
            <span>
              Are you sure you want to re-enable{" "}
              <strong className="text-foreground">
                {departmentToUncancel.dept?.department?.name || "this department"}
              </strong>{" "}
              for patient{" "}
              <strong className="text-foreground">
                {departmentToUncancel.visit.patient.firstName} {departmentToUncancel.visit.patient.lastName}
              </strong>? This department will be restored to active status on this visit.
            </span>
          ) : null
        }
        confirmLabel="Re-enable Department"
        cancelLabel="Cancel"
        busy={uncancelingDept}
        onConfirm={() => {
          void handleConfirmUncancelDepartment()
        }}
      />

      <ConfirmDialog
        open={!!departmentToCancel}
        onOpenChange={(open) => !open && setDepartmentToCancel(null)}
        title="Cancel Department"
        description={
          departmentToCancel ? (
            <span>
              Are you sure you want to cancel{" "}
              <strong className="text-foreground">
                {departmentToCancel.dept?.department?.name || "this department"}
              </strong>{" "}
              for patient{" "}
              <strong className="text-foreground">
                {departmentToCancel.visit.patient.firstName} {departmentToCancel.visit.patient.lastName}
              </strong>? This department will be marked as cancelled.
            </span>
          ) : null
        }
        confirmLabel="Cancel Department"
        cancelLabel="Keep Department"
        destructive
        busy={cancelingDept}
        onConfirm={() => {
          void handleConfirmCancelDepartment()
        }}
      />

      <ConfirmDialog
        open={!!visitToCancel}
        onOpenChange={(open) => !open && setVisitToCancel(null)}
        title="Cancel Visit"
        description={
          visitToCancel ? (
            <span>
              Are you sure you want to cancel the entire visit for{" "}
              <strong className="text-foreground">
                {visitToCancel.patient.firstName} {visitToCancel.patient.lastName}
              </strong>? Since no products or services have been billed, the visit and its departments will be marked as cancelled.
            </span>
          ) : null
        }
        confirmLabel="Cancel Visit"
        cancelLabel="Keep Visit"
        destructive
        busy={cancelingVisit}
        onConfirm={() => {
          void handleConfirmCancelVisit()
        }}
      />

      <ProfileSelectDialog
        open={profileDialogOpen}
        onClose={() => {
          if (!profileDialogLoading) {
            setProfileDialogOpen(false)
            setProfileDialogVisit(null)
            setProfileDialogProfiles([])
          }
        }}
        onSelect={handleProfileSelected}
        patientName={profileDialogVisit ? `${profileDialogVisit.patient.firstName} ${profileDialogVisit.patient.lastName}` : ""}
        profiles={profileDialogProfiles}
        loading={profileDialogLoading}
      />

      {settingsVisit && (
        <VisitSettingsPanel
          open={settingsPanelOpen}
          onOpenChange={(open) => {
            setSettingsPanelOpen(open)
            if (!open) setSettingsVisit(null)
          }}
          visit={settingsVisit}
          onVisitUpdated={() => {
            void refetchVisits()
          }}
        />
      )}

      {editPatientModalOpen && (
        <PatientEditModal
          isOpen={editPatientModalOpen}
          onClose={() => {
            setEditPatientModalOpen(false)
            setSelectedPatientForEdit(null)
          }}
          patient={selectedPatientForEdit}
          onPatientUpdated={() => {
            setEditPatientModalOpen(false)
            setSelectedPatientForEdit(null)
            void refetchVisits()
            if (searchAllHistorical || statusFilter === "COMPLETED") {
              void fetchHistoricalVisits()
            }
          }}
        />
      )}
    </div>
  )
}
