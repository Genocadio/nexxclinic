"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "react-toastify"
import {
  Plus,
  FlaskConical,
  Layers,
  TestTube2,
  Ruler,
  Search,
  X,
  SlidersHorizontal,
  ArrowLeft,
  Pencil,
  Trash2,
  Eye,
} from "lucide-react"
import { gql, useQuery } from "@apollo/client"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { LabExamWizardModal, type ProductOption } from "./lab-exam-wizard-modal"

const GET_LAB_PRODUCTS_QUERY = gql`
  query GetLabProducts($input: SearchProductsInput) {
    products(input: $input) {
      data {
        id
        name
        code
        type
        clinicPrice
      }
    }
  }
`
import { LabComponentWizardModal } from "./lab-component-wizard-modal"
import { LabExamPreviewModal } from "./lab-exam-preview-modal"
import {
  type LabDepartment,
  type LabSpecimenType,
  type LabUnit,
  type LabExamination,
  type LabComponentDefinition,
  type UcumSuggestion,
  type SnomedLabSuggestion,
  createLabDepartment,
  updateLabDepartment,
  deleteLabDepartment,
  createSpecimenType,
  updateSpecimenType,
  deleteSpecimenType,
  createUnit,
  updateUnit,
  deleteUnit,
  deleteExamination,
  deleteComponent,
  searchUcumUnits,
  searchSnomedSpecimens,
} from "@/lib/medlab-client"

interface LabCataloguePanelProps {
  departments: LabDepartment[]
  specimenTypes: LabSpecimenType[]
  units: LabUnit[]
  examinations: LabExamination[]
  components: LabComponentDefinition[]
  canManage: boolean
  loading?: boolean
  onRefresh: () => Promise<void>
}

type CatalogueSection = "home" | "examinations" | "components" | "departments" | "specimens" | "units"

function InfiniteScrollSentinel({
  hasMore,
  onLoadMore,
  shown,
  total,
}: {
  hasMore: boolean
  onLoadMore: () => void
  shown: number
  total: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!hasMore || !ref.current) return
    const el = ref.current
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore()
      },
      { rootMargin: "200px" },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, onLoadMore])

  if (total === 0) return null

  return (
    <div ref={ref} className="py-3 text-center text-[11px] text-muted-foreground">
      {hasMore ? `Loading more… (${shown} / ${total})` : `All ${total} items loaded`}
    </div>
  )
}

export function LabCataloguePanel({
  departments,
  specimenTypes,
  units,
  examinations,
  components,
  canManage,
  loading = false,
  onRefresh,
}: LabCataloguePanelProps) {
  const [section, setSection] = useState<CatalogueSection>("home")
  const [busy, setBusy] = useState(false)

  // Shared top-center search & inline create toggle (for simple sections)
  const [searchText, setSearchText] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)

  // Wizard & Preview modal states
  const [examWizardOpen, setExamWizardOpen] = useState(false)
  const [examWizardId, setExamWizardId] = useState<string | null>(null)
  const [previewExamId, setPreviewExamId] = useState<string | null>(null)

  const [compWizardOpen, setCompWizardOpen] = useState(false)
  const [compWizardId, setCompWizardId] = useState<string | null>(null)

  // Infinite scroll batch counts
  const BATCH_SIZE = 18
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE)

  // Examinations & shared inline edit/delete states
  const [examFilter, setExamFilter] = useState<"ALL" | "LINKED" | "UNLINKED">("ALL")
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editField1, setEditField1] = useState("")
  const [editField2, setEditField2] = useState("")

  // Lab section form
  const [deptCode, setDeptCode] = useState("")
  const [deptName, setDeptName] = useState("")
  const [deptDesc, setDeptDesc] = useState("")

  // Specimen type SNOMED lookup & form
  const [snomedSpecQuery, setSnomedSpecQuery] = useState("")
  const [snomedSpecHits, setSnomedSpecHits] = useState<SnomedLabSuggestion[]>([])
  const [snomedSpecLoading, setSnomedSpecLoading] = useState(false)
  const [specCode, setSpecCode] = useState("")
  const [specName, setSpecName] = useState("")
  const [specSnomed, setSpecSnomed] = useState("")

  // Unit lookup & optional manual form
  const [ucumQuery, setUcumQuery] = useState("")
  const [ucumHits, setUcumHits] = useState<UcumSuggestion[]>([])
  const [ucumLoading, setUcumLoading] = useState(false)
  const [showManualUnit, setShowManualUnit] = useState(false)
  const [unitCode, setUnitCode] = useState("")
  const [unitName, setUnitName] = useState("")
  const [unitUcum, setUnitUcum] = useState("")

  const { data: productsData, refetch: refetchProducts } = useQuery(GET_LAB_PRODUCTS_QUERY, {
    variables: { input: { page: 0, size: 500 } },
    fetchPolicy: "cache-and-network",
  })

  useEffect(() => {
    void refetchProducts()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setVisibleCount(BATCH_SIZE)
  }, [section, searchText, examFilter])

  useEffect(() => {
    if (section !== "units" || !showCreateForm) return
    let cancelled = false
    setUcumLoading(true)
    const timer = setTimeout(() => {
      searchUcumUnits({ q: ucumQuery.trim(), limit: 18 })
        .then((res) => {
          if (!cancelled) setUcumHits(res.data?.results || [])
        })
        .catch(() => {
          if (!cancelled) setUcumHits([])
        })
        .finally(() => {
          if (!cancelled) setUcumLoading(false)
        })
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [section, showCreateForm, ucumQuery])

  const existingUcumSet = useMemo(
    () => new Set(units.map((u) => u.ucumCode.trim().toLowerCase())),
    [units],
  )
  const existingUnitCodes = useMemo(
    () => new Set(units.map((u) => u.code.trim().toLowerCase())),
    [units],
  )
  const existingSpecimenCodes = useMemo(
    () => new Set(specimenTypes.map((s) => s.code.trim().toLowerCase())),
    [specimenTypes],
  )
  const existingSpecimenSnomed = useMemo(
    () => new Set(specimenTypes.map((s) => (s.snomedCode || "").trim()).filter(Boolean)),
    [specimenTypes],
  )
  const existingDeptCodes = useMemo(
    () => new Set(departments.map((d) => d.code.trim().toLowerCase())),
    [departments],
  )
  const existingDeptNames = useMemo(
    () => new Set(departments.map((d) => d.name.trim().toLowerCase())),
    [departments],
  )

  const deptDuplicateMsg = useMemo(() => {
    const c = deptCode.trim().toLowerCase()
    const n = deptName.trim().toLowerCase()
    if (c && existingDeptCodes.has(c)) return `Lab section code "${deptCode.trim().toUpperCase()}" already exists.`
    if (n && existingDeptNames.has(n)) return `Lab section "${deptName.trim()}" already exists.`
    return null
  }, [deptCode, deptName, existingDeptCodes, existingDeptNames])

  const specDuplicateMsg = useMemo(() => {
    const c = specCode.trim().toLowerCase()
    const sn = specSnomed.trim()
    if (c && existingSpecimenCodes.has(c)) return `Specimen code "${specCode.trim().toUpperCase()}" already exists.`
    if (sn && existingSpecimenSnomed.has(sn)) return `A specimen type with SNOMED CT code "${sn}" is already added.`
    return null
  }, [specCode, specSnomed, existingSpecimenCodes, existingSpecimenSnomed])

  const unitDuplicateMsg = useMemo(() => {
    const c = unitCode.trim().toLowerCase()
    const u = unitUcum.trim().toLowerCase()
    if (c && existingUnitCodes.has(c)) return `Unit code "${unitCode.trim()}" already exists.`
    if (u && existingUcumSet.has(u)) return `UCUM unit "${unitUcum.trim()}" is already added.`
    return null
  }, [unitCode, unitUcum, existingUnitCodes, existingUcumSet])

  useEffect(() => {
    const qStr = snomedSpecQuery.trim()
    if (section !== "specimens" || !showCreateForm || qStr.length < 2) {
      setSnomedSpecHits([])
      setSnomedSpecLoading(false)
      return
    }
    let cancelled = false
    setSnomedSpecLoading(true)
    const timer = setTimeout(() => {
      searchSnomedSpecimens(qStr, 10)
        .then((res) => {
          if (!cancelled) setSnomedSpecHits(res.data?.results || [])
        })
        .catch(() => {
          if (!cancelled) setSnomedSpecHits([])
        })
        .finally(() => {
          if (!cancelled) setSnomedSpecLoading(false)
        })
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [section, showCreateForm, snomedSpecQuery])

  const allProducts = useMemo(
    () => ((productsData?.products?.data || []) as ProductOption[]),
    [productsData],
  )

  const productById = useMemo(() => {
    const map = new Map<string, ProductOption>()
    for (const p of allProducts) {
      if (p?.id) map.set(String(p.id).toLowerCase(), p)
    }
    return map
  }, [allProducts])

  const deptById = useMemo(() => {
    const map = new Map<string, LabDepartment>()
    for (const d of departments) map.set(d.id, d)
    return map
  }, [departments])

  const getExamProductIds = (e: LabExamination): string[] => {
    if (e.linkedProductIds && e.linkedProductIds.length > 0) return e.linkedProductIds
    return e.externalProductId ? [e.externalProductId] : []
  }

  const q = searchText.trim().toLowerCase()

  const filteredExaminations = useMemo(() => {
    return examinations.filter((e) => {
      const pids = getExamProductIds(e)
      if (examFilter === "LINKED" && pids.length === 0) return false
      if (examFilter === "UNLINKED" && pids.length > 0) return false
      if (!q) return true
      const linkedNames = pids
        .map((id) => productById.get(id.toLowerCase())?.name || "")
        .join(" ")
        .toLowerCase()
      return e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q) || linkedNames.includes(q)
    })
  }, [examinations, examFilter, q, productById])

  const filteredComponents = useMemo(() => {
    if (!q) return components
    return components.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.defaultArchetype.toLowerCase().includes(q),
    )
  }, [components, q])

  const filteredDepartments = useMemo(() => {
    if (!q) return departments
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.description || "").toLowerCase().includes(q),
    )
  }, [departments, q])

  const filteredSpecimens = useMemo(() => {
    if (!q) return specimenTypes
    return specimenTypes.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.snomedCode || "").toLowerCase().includes(q),
    )
  }, [specimenTypes, q])

  const filteredUnits = useMemo(() => {
    if (!q) return units
    return units.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.ucumCode.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q),
    )
  }, [units, q])

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Catalogue action failed")
    } finally {
      setBusy(false)
    }
  }

  const openSection = (target: CatalogueSection) => {
    setSection(target)
    setSearchText("")
    setSearchFocused(false)
    setShowCreateForm(false)
    setConfirmDeleteId(null)
    setEditingItemId(null)
  }

  const handleFloatingNewClick = () => {
    if (section === "examinations") {
      setExamWizardId(null)
      setExamWizardOpen(true)
      return
    }
    if (section === "components") {
      setCompWizardId(null)
      setCompWizardOpen(true)
      return
    }
    setShowCreateForm((v) => !v)
  }

  const linkedCount = examinations.filter((e) => getExamProductIds(e).length > 0).length

  const dashboardCards: Array<{
    id: Exclude<CatalogueSection, "home">
    label: string
    description: string
    count: number
    countLabel: string
    icon: typeof FlaskConical
    searchPlaceholder: string
    newLabel: string
  }> = [
    {
      id: "examinations",
      label: "Examinations & Products",
      description: `${linkedCount} linked to clinic billing products`,
      count: examinations.length,
      countLabel: "exams",
      icon: FlaskConical,
      searchPlaceholder: "Search exam or product…",
      newLabel: "New Examination",
    },
    {
      id: "components",
      label: "Components & Ranges",
      description: "Reusable analytes, normal ranges & coded options",
      count: components.length,
      countLabel: "analytes",
      icon: SlidersHorizontal,
      searchPlaceholder: "Search analytes…",
      newLabel: "New Component",
    },
    {
      id: "units",
      label: "UCUM Units",
      description: "Pre-shipped standard clinical measurement units",
      count: units.length,
      countLabel: "units",
      icon: Ruler,
      searchPlaceholder: "Search unit or UCUM…",
      newLabel: "Custom Unit",
    },
    {
      id: "specimens",
      label: "Specimen Types",
      description: "Sample types & SNOMED CT codes",
      count: specimenTypes.length,
      countLabel: "types",
      icon: TestTube2,
      searchPlaceholder: "Search specimen types…",
      newLabel: "New Specimen Type",
    },
    {
      id: "departments",
      label: "Lab Sections",
      description: "Internal report groups (Hematology, Biochemistry…)",
      count: departments.length,
      countLabel: "sections",
      icon: Layers,
      searchPlaceholder: "Search lab sections…",
      newLabel: "New Lab Section",
    },
  ]

  const activeCard = dashboardCards.find((c) => c.id === section) || null
  const searchExpanded = searchFocused || searchText.length > 0

  const currentListCount =
    section === "examinations"
      ? filteredExaminations.length
      : section === "components"
        ? filteredComponents.length
        : section === "units"
          ? filteredUnits.length
          : section === "specimens"
            ? filteredSpecimens.length
            : section === "departments"
              ? filteredDepartments.length
              : 0

  return (
    <div className="space-y-4">
      {!canManage && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          Read-only view. Only <strong>LAB_MANAGER</strong> or <strong>ADMIN</strong> users can modify the laboratory catalogue.
        </div>
      )}

      {/* Top-Center Floating Control Panel + Floating New Button */}
      {section !== "home" && activeCard && (
        <div className="fixed top-3 sm:top-3.5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-8.5rem)] flex items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-full bg-card/90 dark:bg-slate-900/90 backdrop-blur-xl border border-border/60 shadow-md ring-2 ring-background/60 p-1">
            <button
              type="button"
              onClick={() => openSection("home")}
              title="Back to Laboratory"
              aria-label="Back to Laboratory"
              className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>

            <div className="h-4 w-px bg-border/60 mx-0.5 shrink-0" />

            <div className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold text-foreground shrink-0">
              <activeCard.icon className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">{activeCard.label}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-medium tabular-nums text-muted-foreground">
                {currentListCount}
              </span>
            </div>

            {section === "examinations" && (
              <>
                <div className="h-4 w-px bg-border/60 mx-0.5 shrink-0" />
                <div className="inline-flex items-center gap-0.5 shrink-0">
                  {(["ALL", "LINKED", "UNLINKED"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setExamFilter(f)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        examFilter === f
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      {f === "ALL" ? "All" : f === "LINKED" ? "Linked" : "Unlinked"}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="h-4 w-px bg-border/60 mx-0.5 shrink-0" />

            <div
              className={`relative flex items-center transition-all duration-200 ${
                searchExpanded ? "w-40 sm:w-52" : "w-7"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setSearchFocused(true)
                  setTimeout(() => searchInputRef.current?.focus(), 0)
                }}
                title={activeCard.searchPlaceholder}
                aria-label="Search"
                className={`h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground transition cursor-pointer shrink-0 ${
                  searchExpanded ? "pointer-events-none absolute left-0" : "hover:bg-muted/70"
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <input
                ref={searchInputRef}
                value={searchText}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={activeCard.searchPlaceholder}
                className={`h-7 rounded-full bg-muted/50 text-xs outline-none transition-all duration-200 ${
                  searchExpanded ? "w-full pl-7 pr-6 opacity-100" : "w-0 px-0 opacity-0 pointer-events-none"
                }`}
              />
              {searchText && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSearchText("")
                    setSearchFocused(false)
                  }}
                  aria-label="Clear search"
                  className="absolute right-1.5 h-4 w-4 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={handleFloatingNewClick}
              title={activeCard.newLabel}
              aria-label={activeCard.newLabel}
              className={`h-9 w-9 rounded-full flex items-center justify-center shadow-md ring-2 ring-background/60 transition cursor-pointer shrink-0 ${
                showCreateForm && section !== "examinations" && section !== "components"
                  ? "bg-muted text-foreground hover:bg-muted/80"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              }`}
            >
              {showCreateForm && section !== "examinations" && section !== "components" ? (
                <X className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Laboratory Home Dashboard */}
      {section === "home" && (
        <div className="w-full max-w-6xl mx-auto py-4 sm:py-8 space-y-8">
          <div className="text-center">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">Laboratory</h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {dashboardCards.map(({ id, label, description, count, countLabel, icon: Icon }) => (
              <div
                key={id}
                onClick={() => openSection(id)}
                className="bg-card/60 backdrop-blur-xl border border-border/50 rounded-3xl p-6 shadow-lg flex items-center justify-between gap-4 cursor-pointer hover:border-primary/50 hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all duration-200"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shadow-inner shrink-0">
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-foreground truncate">{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{description}</p>
                    <Badge variant="secondary" className="mt-2 text-[10px] tabular-nums">
                      {loading ? "…" : `${count} ${countLabel}`}
                    </Badge>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full bg-white dark:bg-slate-950 font-medium shrink-0"
                >
                  Open
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EXAMINATIONS & PRODUCTS */}
      {section === "examinations" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredExaminations.slice(0, visibleCount).map((exam) => {
              const pids = getExamProductIds(exam)
              const dept = deptById.get(exam.departmentId)

              return (
                <div key={exam.id} className="rounded-2xl border border-border bg-card p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (canManage) {
                            setExamWizardId(exam.id)
                            setExamWizardOpen(true)
                          } else {
                            setPreviewExamId(exam.id)
                          }
                        }}
                        className="text-left flex items-center gap-2 flex-wrap hover:text-primary transition cursor-pointer"
                      >
                        <span className="font-mono text-xs font-bold text-primary">{exam.code}</span>
                        <span className="text-sm font-semibold truncate">{exam.name}</span>
                      </button>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5 text-xs">
                        {dept && (
                          <Badge variant="outline" className="text-[10px] font-normal">
                            {dept.name}
                          </Badge>
                        )}
                        {pids.length > 0 ? (
                          <Badge
                            variant="secondary"
                            title={pids
                              .map((pid) => productById.get(pid.toLowerCase())?.name)
                              .filter(Boolean)
                              .join(", ")}
                            className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 tabular-nums"
                          >
                            {pids.length} {pids.length === 1 ? "linked product" : "linked products"}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400">
                            Not linked to billing product
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* Preview Answer Form Eye Icon */}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10"
                        title="Preview answer form"
                        onClick={() => setPreviewExamId(exam.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>

                      {canManage && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10"
                            title={`Edit ${exam.name}`}
                            onClick={() => {
                              setExamWizardId(exam.id)
                              setExamWizardOpen(true)
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>

                          {confirmDeleteId === exam.id ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-7 px-2 text-[11px]"
                                disabled={busy}
                                onClick={() =>
                                  runAction(async () => {
                                    const res = await deleteExamination(exam.id)
                                    setConfirmDeleteId(null)
                                    toast.info(res.data?.message || `Deleted ${exam.name}`)
                                  })
                                }
                              >
                                Confirm
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setConfirmDeleteId(null)}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              disabled={busy}
                              title={`Delete ${exam.name}`}
                              onClick={() => setConfirmDeleteId(exam.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <InfiniteScrollSentinel
            hasMore={visibleCount < filteredExaminations.length}
            onLoadMore={() => setVisibleCount((c) => c + BATCH_SIZE)}
            shown={Math.min(visibleCount, filteredExaminations.length)}
            total={filteredExaminations.length}
          />
        </div>
      )}

      {/* COMPONENTS & RANGES */}
      {section === "components" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredComponents.slice(0, visibleCount).map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-border bg-card px-3.5 py-3 flex items-center justify-between gap-2 text-xs hover:border-primary/40 transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    setCompWizardId(c.id)
                    setCompWizardOpen(true)
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <div className="font-semibold truncate group-hover:text-primary transition">{c.name}</div>
                  <div className="text-muted-foreground font-mono text-[11px]">{c.code}</div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <Badge variant="outline" className="text-[10px]">
                    {c.defaultArchetype}
                  </Badge>
                  {canManage && (
                    <>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10"
                        title={`Edit ${c.name}`}
                        onClick={() => {
                          setCompWizardId(c.id)
                          setCompWizardOpen(true)
                        }}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      {confirmDeleteId === c.id ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-6 px-2 text-[10px]"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                const res = await deleteComponent(c.id)
                                setConfirmDeleteId(null)
                                toast.info(res.data?.message || `Deleted ${c.name}`)
                              })
                            }
                          >
                            Confirm
                          </Button>
                          <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setConfirmDeleteId(null)}>
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          disabled={busy}
                          title={`Delete ${c.name}`}
                          onClick={() => setConfirmDeleteId(c.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <InfiniteScrollSentinel
            hasMore={visibleCount < filteredComponents.length}
            onLoadMore={() => setVisibleCount((c) => c + BATCH_SIZE)}
            shown={Math.min(visibleCount, filteredComponents.length)}
            total={filteredComponents.length}
          />
        </div>
      )}

      {/* LAB SECTIONS */}
      {section === "departments" && (
        <div className="space-y-3">
          {canManage && showCreateForm && (
            <div className="rounded-2xl border border-primary/30 bg-card p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="Code (e.g. MICRO)"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <input
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Name (e.g. Microbiology)"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <input
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  placeholder="Description (optional)"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
              </div>
              {deptDuplicateMsg && (
                <div className="text-xs text-destructive font-medium">{deptDuplicateMsg}</div>
              )}
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setShowCreateForm(false)}>Cancel</Button>
                <Button
                  size="sm"
                  disabled={busy || !deptCode.trim() || !deptName.trim() || Boolean(deptDuplicateMsg)}
                  onClick={() =>
                    runAction(async () => {
                      await createLabDepartment({ code: deptCode, name: deptName, description: deptDesc || undefined })
                      setDeptCode("")
                      setDeptName("")
                      setDeptDesc("")
                      setShowCreateForm(false)
                      toast.success("Lab section created")
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Save Lab Section
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredDepartments.slice(0, visibleCount).map((d) => {
              const isEditing = editingItemId === d.id
              return (
                <div key={d.id} className="rounded-2xl border border-border bg-card p-3.5 space-y-2">
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        value={editField1}
                        onChange={(e) => setEditField1(e.target.value)}
                        placeholder="Lab section name"
                        className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs"
                      />
                      <input
                        value={editField2}
                        onChange={(e) => setEditField2(e.target.value)}
                        placeholder="Description (optional)"
                        className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs"
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditingItemId(null)}>Cancel</Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          disabled={busy || !editField1.trim()}
                          onClick={() =>
                            runAction(async () => {
                              await updateLabDepartment(d.id, { name: editField1.trim(), description: editField2.trim() })
                              setEditingItemId(null)
                              toast.success("Lab section updated")
                            })
                          }
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-semibold text-sm truncate">{d.name}</span>
                          <Badge variant="secondary" className="font-mono text-[10px] shrink-0">{d.code}</Badge>
                        </div>
                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-primary"
                              onClick={() => {
                                setEditingItemId(d.id)
                                setEditField1(d.name)
                                setEditField2(d.description || "")
                              }}
                            >
                              <Pencil className="h-3 w-3" />
                            </Button>
                            {confirmDeleteId === d.id ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-6 px-2 text-[10px]"
                                  disabled={busy}
                                  onClick={() =>
                                    runAction(async () => {
                                      const res = await deleteLabDepartment(d.id)
                                      setConfirmDeleteId(null)
                                      toast.info(res.data?.message || `Deleted ${d.name}`)
                                    })
                                  }
                                >
                                  Confirm
                                </Button>
                                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setConfirmDeleteId(null)}>
                                  <X className="h-3 w-3" />
                                </Button>
                              </div>
                            ) : (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                onClick={() => setConfirmDeleteId(d.id)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                      {d.description && <p className="text-xs text-muted-foreground">{d.description}</p>}
                    </>
                  )}
                </div>
              )
            })}
          </div>

          <InfiniteScrollSentinel
            hasMore={visibleCount < filteredDepartments.length}
            onLoadMore={() => setVisibleCount((c) => c + BATCH_SIZE)}
            shown={Math.min(visibleCount, filteredDepartments.length)}
            total={filteredDepartments.length}
          />
        </div>
      )}

      {/* SPECIMEN TYPES */}
      {section === "specimens" && (
        <div className="space-y-3">
          {canManage && showCreateForm && (
            <div className="rounded-2xl border border-primary/30 bg-card p-4 space-y-3">
              {/* SNOMED CT Specimen Autocomplete */}
              <div className="space-y-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={snomedSpecQuery}
                    onChange={(e) => setSnomedSpecQuery(e.target.value)}
                    placeholder="Search SNOMED CT Specimen (e.g. Throat swab, Cerebrospinal fluid, Sputum) to auto-fill…"
                    className="h-9 w-full rounded-xl border border-primary/30 bg-primary/5 pl-8 pr-3 text-xs outline-none focus:border-primary"
                  />
                </div>
                {snomedSpecQuery.trim().length >= 2 && (
                  <div className="max-h-44 overflow-y-auto divide-y divide-border/40 rounded-xl border border-border bg-background">
                    {snomedSpecLoading && snomedSpecHits.length === 0 ? (
                      <div className="p-2.5 text-center text-xs text-muted-foreground">Searching SNOMED CT…</div>
                    ) : snomedSpecHits.length === 0 ? (
                      <div className="p-2.5 text-center text-xs text-muted-foreground">
                        No SNOMED matches (index builds once RF2 is extracted — you can still add manually below).
                      </div>
                    ) : (
                      snomedSpecHits.map((item) => {
                        const genCode = item.preferred
                          .toUpperCase()
                          .replace(/[^A-Z0-9]+/g, "_")
                          .replace(/^_|_$/g, "")
                          .slice(0, 32)
                        const alreadyAdded =
                          existingSpecimenSnomed.has(item.id.trim()) ||
                          existingSpecimenCodes.has(genCode.toLowerCase())
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => {
                              setSpecName(item.preferred)
                              setSpecSnomed(item.id)
                              setSpecCode(genCode)
                              setSnomedSpecQuery("")
                              setSnomedSpecHits([])
                            }}
                            className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 ${
                              alreadyAdded
                                ? "bg-emerald-500/5 text-muted-foreground cursor-default"
                                : "hover:bg-primary/10 cursor-pointer"
                            }`}
                          >
                            <span className="font-medium truncate">{item.preferred}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {alreadyAdded && (
                                <Badge variant="outline" className="text-[9px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                                  Added
                                </Badge>
                              )}
                              <Badge variant="outline" className="font-mono text-[10px]">SNOMED {item.id}</Badge>
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={specCode}
                  onChange={(e) => setSpecCode(e.target.value)}
                  placeholder="Code (e.g. SWAB_THROAT)"
                  className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs font-mono"
                />
                <input
                  value={specName}
                  onChange={(e) => setSpecName(e.target.value)}
                  placeholder="Name (e.g. Throat Swab)"
                  className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs"
                />
                <input
                  value={specSnomed}
                  onChange={(e) => setSpecSnomed(e.target.value)}
                  placeholder="SNOMED CT code (auto-filled)"
                  className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs font-mono"
                />
              </div>
              {specDuplicateMsg && (
                <div className="text-xs text-destructive font-medium">{specDuplicateMsg}</div>
              )}
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setShowCreateForm(false)}>Cancel</Button>
                <Button
                  size="sm"
                  disabled={busy || !specCode.trim() || !specName.trim() || Boolean(specDuplicateMsg)}
                  onClick={() =>
                    runAction(async () => {
                      await createSpecimenType({ code: specCode, name: specName, snomedCode: specSnomed || undefined })
                      setSpecCode("")
                      setSpecName("")
                      setSpecSnomed("")
                      setShowCreateForm(false)
                      toast.success("Specimen type created")
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Save Specimen Type
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredSpecimens.slice(0, visibleCount).map((s) => {
              const isEditing = editingItemId === s.id
              return (
                <div key={s.id} className="rounded-2xl border border-border bg-card p-3.5">
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        value={editField1}
                        onChange={(e) => setEditField1(e.target.value)}
                        placeholder="Specimen name"
                        className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs"
                      />
                      <input
                        value={editField2}
                        onChange={(e) => setEditField2(e.target.value)}
                        placeholder="SNOMED CT code"
                        className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditingItemId(null)}>Cancel</Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          disabled={busy || !editField1.trim()}
                          onClick={() =>
                            runAction(async () => {
                              await updateSpecimenType(s.id, { name: editField1.trim(), snomedCode: editField2.trim() })
                              setEditingItemId(null)
                              toast.success("Specimen type updated")
                            })
                          }
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{s.name}</div>
                        <div className="text-[11px] text-muted-foreground font-mono truncate">
                          {s.code} {s.snomedCode ? `• SNOMED ${s.snomedCode}` : ""}
                        </div>
                      </div>
                      {canManage ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-primary"
                            onClick={() => {
                              setEditingItemId(s.id)
                              setEditField1(s.name)
                              setEditField2(s.snomedCode || "")
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          {confirmDeleteId === s.id ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-6 px-2 text-[10px]"
                                disabled={busy}
                                onClick={() =>
                                  runAction(async () => {
                                    const res = await deleteSpecimenType(s.id)
                                    setConfirmDeleteId(null)
                                    toast.info(res.data?.message || `Deleted ${s.name}`)
                                  })
                                }
                              >
                                Confirm
                              </Button>
                              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setConfirmDeleteId(null)}>
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => setConfirmDeleteId(s.id)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      ) : (
                        <TestTube2 className="h-4 w-4 text-sky-500 shrink-0" />
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <InfiniteScrollSentinel
            hasMore={visibleCount < filteredSpecimens.length}
            onLoadMore={() => setVisibleCount((c) => c + BATCH_SIZE)}
            shown={Math.min(visibleCount, filteredSpecimens.length)}
            total={filteredSpecimens.length}
          />
        </div>
      )}

      {/* UCUM UNITS */}
      {section === "units" && (
        <div className="space-y-3">
          {canManage && showCreateForm && (
            <div className="rounded-2xl border border-primary/30 bg-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={ucumQuery}
                    onChange={(e) => setUcumQuery(e.target.value)}
                    placeholder="Search 460 standard UCUM clinical units (e.g. mmol/L, IU/mL, ng/mL, titer)…"
                    className="h-9 w-full rounded-xl border border-primary/30 bg-primary/5 pl-8 pr-3 text-xs outline-none focus:border-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualUnit((v) => !v)}
                  className="text-[11px] text-muted-foreground hover:text-primary underline cursor-pointer shrink-0"
                >
                  {showManualUnit ? "Hide manual form" : "Add custom manually"}
                </button>
              </div>

              {ucumLoading && ucumHits.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">Searching UCUM catalog…</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {ucumHits.map((u) => {
                    const alreadyAdded = existingUcumSet.has(u.ucumCode.trim().toLowerCase())
                    return (
                      <button
                        key={u.ucumCode}
                        type="button"
                        disabled={busy || alreadyAdded}
                        onClick={() =>
                          runAction(async () => {
                            const safeCode = u.ucumCode
                              .replace(/[^a-zA-Z0-9]+/g, "_")
                              .replace(/^_|_$/g, "")
                              .slice(0, 48) || `u_${Date.now()}`
                            await createUnit({
                              code: safeCode,
                              displayName: u.displayName || u.ucumCode,
                              ucumCode: u.ucumCode,
                            })
                            toast.success(`Added UCUM unit ${u.displayName}`)
                          })
                        }
                        className={`rounded-xl border px-2.5 py-2 text-left text-xs transition flex items-center justify-between gap-1.5 ${
                          alreadyAdded
                            ? "border-emerald-500/30 bg-emerald-500/5 text-muted-foreground cursor-default"
                            : "border-border/70 bg-background hover:border-primary/50 hover:bg-primary/5 cursor-pointer"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate" title={u.displayName}>{u.displayName}</div>
                          <div className="text-[10px] text-muted-foreground truncate" title={`${u.ucumCode} · ${u.property}`}>
                            {u.property}
                          </div>
                        </div>
                        {alreadyAdded ? (
                          <Badge variant="outline" className="text-[9px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shrink-0">
                            Added
                          </Badge>
                        ) : (
                          <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}

              {showManualUnit && (
                <div className="space-y-2 pt-2 border-t border-border/50">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      value={unitCode}
                      onChange={(e) => setUnitCode(e.target.value)}
                      placeholder="Code (e.g. mg_L)"
                      className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs"
                    />
                    <input
                      value={unitName}
                      onChange={(e) => setUnitName(e.target.value)}
                      placeholder="Display Name (e.g. mg/L)"
                      className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs"
                    />
                    <input
                      value={unitUcum}
                      onChange={(e) => setUnitUcum(e.target.value)}
                      placeholder="UCUM Code (e.g. mg/L)"
                      className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs"
                    />
                    <Button
                      size="sm"
                      className="h-9"
                      disabled={busy || !unitCode.trim() || !unitName.trim() || !unitUcum.trim() || Boolean(unitDuplicateMsg)}
                      onClick={() =>
                        runAction(async () => {
                          await createUnit({ code: unitCode, displayName: unitName, ucumCode: unitUcum })
                          setUnitCode("")
                          setUnitName("")
                          setUnitUcum("")
                          setShowManualUnit(false)
                          toast.success("Custom unit created")
                        })
                      }
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Save Unit
                    </Button>
                  </div>
                  {unitDuplicateMsg && (
                    <div className="text-xs text-destructive font-medium">{unitDuplicateMsg}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {filteredUnits.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
              No units match &ldquo;{searchText}&rdquo;.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {filteredUnits.slice(0, visibleCount).map((u) => {
                  const isEditing = editingItemId === u.id
                  return (
                    <div
                      key={u.id}
                      className="rounded-2xl border border-border bg-card px-3 py-2.5 text-xs hover:border-primary/40 transition"
                    >
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            value={editField1}
                            onChange={(e) => setEditField1(e.target.value)}
                            placeholder="Display name"
                            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs"
                          />
                          <input
                            value={editField2}
                            onChange={(e) => setEditField2(e.target.value)}
                            placeholder="UCUM code"
                            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs font-mono"
                          />
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={() => setEditingItemId(null)}>Cancel</Button>
                            <Button
                              size="sm"
                              className="h-6 px-2 text-[10px]"
                              disabled={busy || !editField1.trim() || !editField2.trim()}
                              onClick={() =>
                                runAction(async () => {
                                  await updateUnit(u.id, { displayName: editField1.trim(), ucumCode: editField2.trim() })
                                  setEditingItemId(null)
                                  toast.success("Unit updated")
                                })
                              }
                            >
                              Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <div className="font-semibold truncate" title={u.displayName}>{u.displayName}</div>
                            <div className="text-[11px] text-muted-foreground font-mono truncate" title={`UCUM: ${u.ucumCode}`}>
                              {u.ucumCode}
                            </div>
                          </div>
                          {canManage && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItemId(u.id)
                                  setEditField1(u.displayName)
                                  setEditField2(u.ucumCode)
                                }}
                                title="Edit unit"
                                className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              {confirmDeleteId === u.id ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runAction(async () => {
                                      const res = await deleteUnit(u.id)
                                      setConfirmDeleteId(null)
                                      toast.info(res.data?.message || `Deleted ${u.displayName}`)
                                    })
                                  }
                                  className="rounded-md bg-destructive text-destructive-foreground px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                                >
                                  Del
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(u.id)}
                                  title="Delete unit"
                                  className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <InfiniteScrollSentinel
                hasMore={visibleCount < filteredUnits.length}
                onLoadMore={() => setVisibleCount((c) => c + BATCH_SIZE)}
                shown={Math.min(visibleCount, filteredUnits.length)}
                total={filteredUnits.length}
              />
            </>
          )}
        </div>
      )}

      {/* Multi-Step Wizards & Answer Preview Modals */}
      <LabExamWizardModal
        open={examWizardOpen}
        examinationId={examWizardId}
        departments={departments}
        specimenTypes={specimenTypes}
        units={units}
        allExaminations={examinations}
        allComponents={components}
        allProducts={allProducts}
        productById={productById}
        onClose={() => setExamWizardOpen(false)}
        onSaved={onRefresh}
      />

      <LabComponentWizardModal
        open={compWizardOpen}
        componentId={compWizardId}
        units={units}
        allComponents={components}
        onClose={() => setCompWizardOpen(false)}
        onSaved={onRefresh}
      />

      <LabExamPreviewModal
        open={Boolean(previewExamId)}
        examinationId={previewExamId}
        departments={departments}
        specimenTypes={specimenTypes}
        units={units}
        productById={productById}
        onClose={() => setPreviewExamId(null)}
      />
    </div>
  )
}
