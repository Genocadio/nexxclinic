"use client"

import React, { useMemo, useState } from 'react'
import { useRouter } from '@/lib/navigation'
import Header from '@/components/header'
import { useAuth } from '@/lib/auth-context'
import {
  useDepartments,
  useCreateDepartment,
  useUpdateDepartment,
  useProducts,
  useInsurances,
} from '@/hooks/auth-hooks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ProductAutocomplete } from '@/components/ui/product-autocomplete'
import { InsuranceAutocomplete } from '@/components/ui/insurance-autocomplete'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ArrowLeft,
  Plus,
  Pencil,
  X,
  FileText,
  Building2,
  HeartPulse,
  Layers,
  ShieldCheck,
  Settings,
  Search,
  Check,
  Activity,
  Sparkles,
  ArrowRight,
  SlidersHorizontal,
  Workflow,
  ClipboardList,
  ShieldAlert,
  Shield,
  Stethoscope,
  FlaskConical,
  Info,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { DepartmentFormsPanel } from '@/components/admin/department-forms-panel'
import { DepartmentProfilesPanel } from '@/components/admin/department-profiles-panel'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { DepartmentKind, type Department, type InsuranceProvider, type Product } from '@/lib/api-types'

const DEPARTMENT_KIND_OPTIONS: Array<{
  value: DepartmentKind
  label: string
  hint: string
  badgeClass: string
}> = [
  {
    value: DepartmentKind.CONSULTATION,
    label: 'Consultation / OPD',
    hint: 'Outpatient clinician consultations & order initiation',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20',
  },
  {
    value: DepartmentKind.TRIAGE,
    label: 'Triage / Vitals',
    hint: 'Initial nursing assessment, vital signs & routing',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  },
  {
    value: DepartmentKind.LABORATORY,
    label: 'Laboratory',
    hint: 'Enables MedLab Workbench & automatic paid lab order sync',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/20',
  },
  {
    value: DepartmentKind.IMAGING,
    label: 'Imaging / Radiology',
    hint: 'Diagnostic imaging & radiology request fulfillment',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
  },
  {
    value: DepartmentKind.WARD,
    label: 'Inpatient Ward',
    hint: 'Marks transfers as inpatient admissions & ward care',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20',
  },
  {
    value: DepartmentKind.PHARMACY,
    label: 'Pharmacy',
    hint: 'Medication dispensing & pharmacy fulfillment',
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/20',
  },
  {
    value: DepartmentKind.PROCEDURE_ROOM,
    label: 'Procedure Room',
    hint: 'Minor surgeries, dressings & clinical procedures',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/20',
  },
  {
    value: DepartmentKind.OTHER,
    label: 'Other',
    hint: 'General administrative or auxiliary unit',
    badgeClass: 'bg-muted text-muted-foreground border-border',
  },
]

const getKindMeta = (kind?: string | null) =>
  DEPARTMENT_KIND_OPTIONS.find((o) => o.value === kind) || DEPARTMENT_KIND_OPTIONS[0]

function HoverHint({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="button"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center text-muted-foreground/70 hover:text-foreground transition cursor-help shrink-0"
        >
          <Info className="h-3.5 w-3.5" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-xs leading-snug">
        {text}
      </TooltipContent>
    </Tooltip>
  )
}

export default function DepartmentsPage() {
  const router = useRouter()
  const { doctor } = useAuth()
  const { toast } = useToast()

  const { departments, loading: departmentsLoading, refetch: refetchDepartments } = useDepartments()
  const { products, loading: productsLoading } = useProducts()
  const { insurances, loading: insurancesLoading } = useInsurances()

  const { createDepartment } = useCreateDepartment()
  const { updateDepartment } = useUpdateDepartment()

  // Navigation / Selection state
  const [selectedDepartment, setSelectedDepartment] = useState<Department | null>(null)
  const [activeTab, setActiveTab] = useState<string>('settings')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogFilter, setCatalogFilter] = useState<'ALL' | 'FULFILLERS' | 'ORDERING' | 'NURSING'>('ALL')

  // Settings form state for currently selected department
  const [settingsName, setSettingsName] = useState('')
  const [settingsKind, setSettingsKind] = useState<DepartmentKind>(DepartmentKind.CONSULTATION)
  const [settingsNursing, setSettingsNursing] = useState(false)
  const [settingsSupportRequests, setSettingsSupportRequests] = useState(false)
  const [settingsRequestsProducts, setSettingsRequestsProducts] = useState(true)
  const [settingsSaving, setSettingsSaving] = useState(false)

  // Modal creation state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [createStep, setCreateStep] = useState<1 | 2 | 3>(1)
  const [departmentName, setDepartmentName] = useState('')
  const [departmentKind, setDepartmentKind] = useState<DepartmentKind>(DepartmentKind.CONSULTATION)
  const [departmentProfileName, setDepartmentProfileName] = useState('Default')
  const [departmentInsurancePolicyMode, setDepartmentInsurancePolicyMode] = useState('')
  const [departmentProductIds, setDepartmentProductIds] = useState<string[]>([])
  const [departmentInsuranceIds, setDepartmentInsuranceIds] = useState<string[]>([])
  const [departmentNursing, setDepartmentNursing] = useState<boolean>(false)
  const [departmentSupportRequests, setDepartmentSupportRequests] = useState<boolean>(false)
  const [departmentRequestsProducts, setDepartmentRequestsProducts] = useState<boolean>(true)
  const [pendingProductId, setPendingProductId] = useState('')
  const [pendingProduct, setPendingProduct] = useState<Product | null>(null)
  const [pickedProducts, setPickedProducts] = useState<Record<string, Product>>({})
  const [pendingInsuranceId, setPendingInsuranceId] = useState('')
  const [pendingInsurance, setPendingInsurance] = useState<InsuranceProvider | null>(null)
  const [pickedInsurances, setPickedInsurances] = useState<Record<string, InsuranceProvider>>({})
  const [creating, setCreating] = useState(false)

  // Insurance linking states for active workspace
  const [policiesUpdating, setPoliciesUpdating] = useState(false)
  const [selectedInsuranceId, setSelectedInsuranceId] = useState<string>('')
  const [selectedInsurance, setSelectedInsurance] = useState<InsuranceProvider | null>(null)

  // Select a department and populate settings
  const handleSelectDepartment = (dept: Department, tab: string = 'settings') => {
    setSelectedDepartment(dept)
    const isLab = dept.kind === DepartmentKind.LABORATORY
    setActiveTab(isLab && tab === 'forms' ? 'settings' : tab)
    setSettingsName(dept.name)
    setSettingsKind((dept.kind as DepartmentKind) || DepartmentKind.CONSULTATION)
    setSettingsNursing(isLab ? false : Boolean(dept.nursing))
    if (dept.supportRequests) {
      setSettingsSupportRequests(true)
      setSettingsRequestsProducts(false)
    } else {
      setSettingsSupportRequests(false)
      setSettingsRequestsProducts(Boolean(dept.requestsProducts ?? true))
    }
    setSelectedInsuranceId('')
    setSelectedInsurance(null)
  }

  // Deselect back to catalog
  const handleBackToCatalog = () => {
    setSelectedDepartment(null)
    setSelectedInsuranceId('')
    setSelectedInsurance(null)
  }

  const availableInsurances = useMemo(() => {
    if (!selectedDepartment) return insurances
    const linkedIds = new Set((selectedDepartment.insurancePolicies || []).map((i) => String(i.id)))
    return insurances.filter((i: InsuranceProvider) => !linkedIds.has(String(i.id)))
  }, [insurances, selectedDepartment])

  const modalAvailableProducts = useMemo(() => {
    const linkedIds = new Set(departmentProductIds)
    return products.filter((product: Product) => !linkedIds.has(String(product.id)))
  }, [departmentProductIds, products])

  const modalAvailableInsurances = useMemo(() => {
    const linkedIds = new Set(departmentInsuranceIds)
    return insurances.filter((insurance: InsuranceProvider) => !linkedIds.has(String(insurance.id)))
  }, [departmentInsuranceIds, insurances])

  // Catalog filtered list
  const filteredDepartments = useMemo(() => {
    const query = catalogSearch.toLowerCase().trim()
    return departments.filter((dept: Department) => {
      if (catalogFilter === 'NURSING' && !dept.nursing) return false
      if (catalogFilter === 'FULFILLERS' && !dept.supportRequests) return false
      if (catalogFilter === 'ORDERING' && (dept.supportRequests || dept.requestsProducts === false)) return false
      if (!query) return true
      const kindLabel = getKindMeta(dept.kind).label.toLowerCase()
      return (
        dept.name.toLowerCase().includes(query) ||
        kindLabel.includes(query) ||
        String(dept.kind || '').toLowerCase().includes(query) ||
        (dept.insurancePolicyMode && dept.insurancePolicyMode.toLowerCase().includes(query))
      )
    })
  }, [departments, catalogSearch, catalogFilter])

  const createDuplicateNameMsg = useMemo(() => {
    const norm = departmentName.trim().toLowerCase()
    if (!norm) return null
    const hit = departments.find((d: Department) => d.name.trim().toLowerCase() === norm)
    return hit ? `Department "${hit.name}" already exists.` : null
  }, [departmentName, departments])

  const settingsDuplicateNameMsg = useMemo(() => {
    if (!selectedDepartment) return null
    const norm = settingsName.trim().toLowerCase()
    if (!norm) return null
    const hit = departments.find(
      (d: Department) => String(d.id) !== String(selectedDepartment.id) && d.name.trim().toLowerCase() === norm,
    )
    return hit ? `Department "${hit.name}" already exists.` : null
  }, [settingsName, selectedDepartment, departments])

  // Catalog statistics
  const stats = useMemo(() => {
    const total = departments.length
    const nursingCount = departments.filter((d: Department) => d.nursing).length
    const fulfillersCount = departments.filter((d: Department) => d.supportRequests).length
    const orderingCount = departments.filter((d: Department) => d.requestsProducts || (!d.supportRequests && d.requestsProducts !== false)).length
    return { total, nursingCount, fulfillersCount, orderingCount }
  }, [departments])

  const resetDepartmentCreateForm = () => {
    setCreateStep(1)
    setDepartmentName('')
    setDepartmentKind(DepartmentKind.CONSULTATION)
    setDepartmentProfileName('Default')
    setDepartmentInsurancePolicyMode('')
    setDepartmentProductIds([])
    setDepartmentInsuranceIds([])
    setPendingProductId('')
    setPendingProduct(null)
    setPickedProducts({})
    setPendingInsuranceId('')
    setPendingInsurance(null)
    setPickedInsurances({})
    setDepartmentNursing(false)
    setDepartmentSupportRequests(false)
    setDepartmentRequestsProducts(true)
  }

  const openCreateModal = () => {
    resetDepartmentCreateForm()
    setIsCreateModalOpen(true)
  }

  const handleAddModalProduct = () => {
    if (!pendingProductId || departmentProductIds.includes(pendingProductId)) return
    setDepartmentProductIds((current) => [...current, pendingProductId])
    if (pendingProduct) {
      setPickedProducts((current) => ({ ...current, [pendingProductId]: pendingProduct }))
    }
    setPendingProductId('')
    setPendingProduct(null)
  }

  const handleRemoveModalProduct = (productId: string) => {
    setDepartmentProductIds((current) => current.filter((id) => id !== productId))
    setPickedProducts((current) => {
      const next = { ...current }
      delete next[productId]
      return next
    })
  }

  const handleAddModalInsurance = () => {
    if (!pendingInsuranceId || departmentInsuranceIds.includes(pendingInsuranceId)) return
    setDepartmentInsuranceIds((current) => [...current, pendingInsuranceId])
    if (pendingInsurance) {
      setPickedInsurances((current) => ({ ...current, [pendingInsuranceId]: pendingInsurance }))
    }
    setPendingInsuranceId('')
    setPendingInsurance(null)
  }

  const handleRemoveModalInsurance = (insuranceId: string) => {
    setDepartmentInsuranceIds((current) => current.filter((id) => id !== insuranceId))
    setPickedInsurances((current) => {
      const next = { ...current }
      delete next[insuranceId]
      return next
    })
  }

  const handleCreateDepartment = async () => {
    if (!departmentName.trim() || createDuplicateNameMsg) return
    try {
      setCreating(true)
      const createdResp = await createDepartment(departmentName.trim(), {
        kind: departmentKind,
        insurancePolicyMode: departmentInsurancePolicyMode || undefined,
        insuranceProviderIds: departmentInsuranceIds,
        profiles:
          departmentProductIds.length > 0
            ? [
                {
                  name: departmentProfileName.trim() || 'Default',
                  isDefault: true,
                  productIds: departmentProductIds,
                },
              ]
            : undefined,
        nursing: departmentNursing,
        supportRequests: departmentSupportRequests,
        requestsProducts: departmentRequestsProducts,
      })
      if (createdResp?.status === 'SUCCESS' && createdResp.data) {
        toast({ title: 'Department created', description: createdResp.data.name })
        setIsCreateModalOpen(false)
        await refetchDepartments()
        handleSelectDepartment(createdResp.data, 'settings')
      } else {
        toast({
          title: 'Create failed',
          description: createdResp?.message || 'Failed to create department',
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      console.error('Create error:', err)
      toast({
        title: 'Operation failed',
        description: err?.message || 'Failed to create department',
        variant: 'destructive',
      })
    } finally {
      setCreating(false)
    }
  }

  // Save general settings for currently active department
  const handleSaveSettings = async () => {
    if (!selectedDepartment || !settingsName.trim() || settingsDuplicateNameMsg) return
    try {
      setSettingsSaving(true)
      const updatedResp = await updateDepartment(selectedDepartment.id, {
        name: settingsName.trim(),
        kind: settingsKind,
        nursing: settingsNursing,
        supportRequests: settingsSupportRequests,
        requestsProducts: settingsRequestsProducts,
      })
      if (updatedResp?.status === 'SUCCESS' && updatedResp.data) {
        toast({ title: 'Settings saved', description: `${updatedResp.data.name} updated successfully.` })
        setSelectedDepartment(updatedResp.data)
        await refetchDepartments()
      } else {
        toast({
          title: 'Save failed',
          description: updatedResp?.message || 'Failed to update department settings',
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      console.error('Save settings error:', err)
      toast({
        title: 'Save failed',
        description: err?.message || 'Failed to update department settings',
        variant: 'destructive',
      })
    } finally {
      setSettingsSaving(false)
    }
  }

  // Insurance mode mutation
  const handlePolicyModeChange = async (newMode: string) => {
    if (!selectedDepartment || selectedDepartment.insurancePolicyMode === newMode) return

    setSelectedInsuranceId('')
    setSelectedInsurance(null)
    setPoliciesUpdating(true)

    try {
      const updateData: { insurancePolicyMode: string; insuranceProviderIds?: string[] } = {
        insurancePolicyMode: newMode,
      }
      if (selectedDepartment.insurancePolicyMode === 'ALL' && newMode !== 'ALL') {
        updateData.insuranceProviderIds = []
      }

      const resp = await updateDepartment(selectedDepartment.id, updateData)
      if (resp?.status === 'SUCCESS' && resp.data) {
        setSelectedDepartment(resp.data)
        await refetchDepartments()
        toast({
          title: 'Insurance policy mode updated',
          description:
            newMode === 'ALL'
              ? 'All insurance policies are accepted in this department.'
              : newMode === 'ONLY'
              ? 'Only selected insurance policies are accepted.'
              : 'Selected insurance policies will be exempted.',
        })
      } else {
        toast({ title: 'Update failed', description: resp?.message || 'Failed to update policy mode', variant: 'destructive' })
      }
    } catch (err: any) {
      console.error('Policy mode change error:', err)
      toast({
        title: 'Failed to update policy mode',
        description: err?.message || 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setPoliciesUpdating(false)
    }
  }

  // Add insurance policy to department
  const handleAddInsurancePolicy = async () => {
    if (!selectedDepartment || !selectedInsuranceId) return
    setPoliciesUpdating(true)
    try {
      const currentInsuranceIds = (selectedDepartment.insurancePolicies || []).map((i) => String(i.id))
      if (currentInsuranceIds.includes(selectedInsuranceId)) {
        toast({ title: 'Already linked', description: 'This insurance policy is already linked to the department.' })
        setSelectedInsuranceId('')
        setSelectedInsurance(null)
        return
      }
      const resp = await updateDepartment(selectedDepartment.id, {
        insuranceProviderIds: [...currentInsuranceIds, selectedInsuranceId],
      })
      if (resp?.status === 'SUCCESS' && resp.data) {
        setSelectedDepartment(resp.data)
        await refetchDepartments()
        setSelectedInsuranceId('')
        setSelectedInsurance(null)
        toast({ title: 'Insurance added', description: 'Insurance policy successfully added.' })
      } else {
        toast({ title: 'Failed to add insurance', description: resp?.message || 'Failed to add insurance policy', variant: 'destructive' })
      }
    } catch (err: any) {
      console.error('Add insurance error:', err)
      toast({
        title: 'Failed to add insurance',
        description: err?.message || 'Failed to add insurance policy',
        variant: 'destructive',
      })
    } finally {
      setPoliciesUpdating(false)
    }
  }

  // Remove insurance policy from department
  const handleRemoveInsurancePolicy = async (insuranceId: string | number) => {
    if (!selectedDepartment) return
    setPoliciesUpdating(true)
    try {
      const currentInsuranceIds = (selectedDepartment.insurancePolicies || []).map((i) => String(i.id))
      const resp = await updateDepartment(selectedDepartment.id, {
        insuranceProviderIds: currentInsuranceIds.filter((id: string) => id !== String(insuranceId)),
      })
      if (resp?.status === 'SUCCESS' && resp.data) {
        setSelectedDepartment(resp.data)
        await refetchDepartments()
        toast({ title: 'Insurance removed', description: 'Insurance policy removed from department.' })
      } else {
        toast({ title: 'Failed to remove insurance', description: resp?.message || 'Failed to remove insurance policy', variant: 'destructive' })
      }
    } catch (err: any) {
      console.error('Remove insurance error:', err)
      toast({
        title: 'Failed to remove insurance',
        description: err?.message || 'Failed to remove insurance policy',
        variant: 'destructive',
      })
    } finally {
      setPoliciesUpdating(false)
    }
  }

  const renderInsuranceChip = (insurance: InsuranceProvider | null, onClear: () => void) => {
    if (!insurance) return null
    return (
      <div className="flex items-center justify-between rounded-lg border px-3 py-2 bg-muted/30">
        <span className="text-sm font-medium truncate">
          {insurance.insuranceName || insurance.name}
          {insurance.acronym && (
            <span className="text-xs text-muted-foreground ml-1">({insurance.acronym})</span>
          )}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 rounded-full shrink-0"
          onClick={onClear}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    )
  }

  return (
    <div className="h-screen overflow-hidden bg-background flex flex-col">
      <Header doctor={doctor} />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-3 pb-10 space-y-5 flex-1 min-h-0 min-w-0 overflow-y-auto">
        {/* ========================================================================= */}
        {/* VIEW A: CATALOG VIEW (WHEN NO DEPARTMENT IS SELECTED)                     */}
        {/* ========================================================================= */}
        {!selectedDepartment ? (
          <div className="space-y-5">
            {/* Sticky Top-Center Floating Control Bar + Floating Add Button */}
            <div className="sticky top-2 z-20 flex items-center justify-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/90 backdrop-blur-md px-2.5 py-1.5 shadow-sm">
                <div className="relative w-52 sm:w-72">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search departments…"
                    className="h-8 w-full rounded-full border border-border/60 bg-background/80 pl-8 pr-7 text-xs outline-none focus:border-primary"
                  />
                  {catalogSearch && (
                    <button
                      type="button"
                      onClick={() => setCatalogSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="h-4 w-px bg-border/70" />

                <Select
                  value={catalogFilter}
                  onValueChange={(v) => setCatalogFilter(v as 'ALL' | 'FULFILLERS' | 'ORDERING' | 'NURSING')}
                >
                  <SelectTrigger size="sm" className="h-8 w-auto min-w-[130px] rounded-full border-border/60 bg-background/80 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="text-xs">All ({stats.total})</SelectItem>
                    <SelectItem value="ORDERING" className="text-xs">Ordering ({stats.orderingCount})</SelectItem>
                    <SelectItem value="FULFILLERS" className="text-xs">Fulfillers ({stats.fulfillersCount})</SelectItem>
                    <SelectItem value="NURSING" className="text-xs">Nursing ({stats.nursingCount})</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="button"
                size="icon"
                onClick={openCreateModal}
                title="Add Department"
                className="h-10 w-10 rounded-full shadow-md shrink-0"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {/* Department Cards Grid */}
            {departmentsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[...Array(6)].map((_, idx) => (
                  <Skeleton key={idx} className="h-48 w-full rounded-2xl" />
                ))}
              </div>
            ) : filteredDepartments.length === 0 ? (
              <div className="text-center py-16 border border-dashed rounded-2xl bg-muted/10 space-y-3">
                <Building2 className="h-10 w-10 text-muted-foreground mx-auto" />
                <h3 className="text-base font-semibold">No departments found</h3>
                <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                  {catalogSearch ? 'No departments match your search query.' : 'Get started by creating your first department.'}
                </p>
                {!catalogSearch && (
                  <Button onClick={openCreateModal} size="sm" className="rounded-full mt-2">
                    <Plus className="h-4 w-4 mr-1.5" /> Add First Department
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredDepartments.map((dept: Department) => {
                  const isNursing = Boolean(dept.nursing)
                  const isFulfiller = Boolean(dept.supportRequests)
                  const profileCount = dept.profiles?.length || 0
                  const insuranceCount = (dept.insurancePolicies || []).length

                  return (
                    <div
                      key={dept.id}
                      onClick={() => handleSelectDepartment(dept, 'settings')}
                      className="group relative rounded-2xl border border-border/70 bg-card hover:bg-card/90 hover:border-primary/50 hover:shadow-md transition-all cursor-pointer p-5 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        {/* Header & Badges */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className={cn(
                              "size-10 rounded-xl flex items-center justify-center font-bold text-base shrink-0",
                              isNursing
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-primary/10 text-primary"
                            )}>
                              {isNursing ? <HeartPulse className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                            </div>
                            <div>
                              <h3 className="font-semibold text-base text-foreground group-hover:text-primary transition-colors">
                                {dept.name}
                              </h3>
                            </div>
                          </div>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
                                <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleSelectDepartment(dept, 'settings'); }}>
                                <Settings className="h-4 w-4 mr-2" /> General Settings
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleSelectDepartment(dept, 'insurances'); }}>
                                <ShieldCheck className="h-4 w-4 mr-2" /> Insurances ({insuranceCount})
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleSelectDepartment(dept, 'profiles'); }}>
                                <Layers className="h-4 w-4 mr-2" /> Profiles ({profileCount})
                              </DropdownMenuItem>
                              {dept.kind !== DepartmentKind.LABORATORY && (
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleSelectDepartment(dept, 'forms'); }}>
                                  <FileText className="h-4 w-4 mr-2" /> Forms Management
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>

                        {/* Capabilities & Operational Badges */}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <Badge variant="secondary" className={cn('text-[11px] font-medium', getKindMeta(dept.kind).badgeClass)}>
                            {getKindMeta(dept.kind).label}
                          </Badge>
                          {isNursing && (
                            <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 text-[11px] gap-1">
                              <HeartPulse className="h-3 w-3" /> Nursing
                            </Badge>
                          )}
                          {isFulfiller ? (
                            <Badge variant="secondary" className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20 text-[11px] gap-1">
                              <FlaskConical className="h-3 w-3" /> Fulfills Requests
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20 text-[11px] gap-1">
                              <Stethoscope className="h-3 w-3" /> Orders Products
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-[11px]">
                            {dept.insurancePolicyMode === 'ALL'
                              ? 'All Insurances'
                              : dept.insurancePolicyMode === 'ONLY'
                              ? `Only ${insuranceCount} Insurances`
                              : dept.insurancePolicyMode === 'EXCEPT'
                              ? `${insuranceCount} Exempted`
                              : 'Policy Default'}
                          </Badge>
                        </div>
                      </div>

                      {/* Footer Info & Enter Workspace */}
                      <div className="pt-4 mt-4 border-t border-border/40 flex items-center justify-between text-xs text-muted-foreground">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                            {profileCount} {profileCount === 1 ? 'profile' : 'profiles'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                            {dept.insurancePolicyMode === 'ALL' ? 'All' : `${insuranceCount} linked`}
                          </span>
                        </div>
                        <span className="text-primary font-medium flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Manage <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          /* ========================================================================= */
          /* VIEW B: DEDICATED FULL-SCREEN DEPARTMENT WORKSPACE                         */
          /* ========================================================================= */
          <div className="space-y-5">
            <TooltipProvider delayDuration={150}>
            {/* Main Tabs Container with Sticky Top-Center Bar */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
              <div className="sticky top-2 z-20 flex items-center justify-center">
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-border/80 bg-card/90 backdrop-blur-md px-2 py-1.5 shadow-sm">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleBackToCatalog}
                    title="Back to All Departments"
                    className="h-8 w-8 rounded-full shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>

                  <div className="flex items-center gap-2 px-1.5">
                    <span className="font-semibold text-sm text-foreground truncate max-w-[180px] sm:max-w-[240px]">
                      {selectedDepartment.name}
                    </span>
                    <Badge variant="secondary" className={cn('text-[10px] shrink-0', getKindMeta(selectedDepartment.kind).badgeClass)}>
                      {getKindMeta(selectedDepartment.kind).label}
                    </Badge>
                  </div>

                  <div className="h-4 w-px bg-border/70 mx-0.5 hidden sm:block" />

                  <TabsList className="bg-transparent p-0 h-auto flex items-center gap-1">
                    <TabsTrigger
                      value="settings"
                      className="rounded-full px-3 py-1.5 text-xs font-medium gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Settings
                    </TabsTrigger>
                    <TabsTrigger
                      value="insurances"
                      className="rounded-full px-3 py-1.5 text-xs font-medium gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Insurances
                      {(selectedDepartment.insurancePolicies || []).length > 0 && (
                        <span className="text-[10px] opacity-80">({(selectedDepartment.insurancePolicies || []).length})</span>
                      )}
                    </TabsTrigger>
                    <TabsTrigger
                      value="profiles"
                      className="rounded-full px-3 py-1.5 text-xs font-medium gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Profiles
                      {(selectedDepartment.profiles || []).length > 0 && (
                        <span className="text-[10px] opacity-80">({(selectedDepartment.profiles || []).length})</span>
                      )}
                    </TabsTrigger>
                    {selectedDepartment.kind !== DepartmentKind.LABORATORY && (
                      <TabsTrigger
                        value="forms"
                        className="rounded-full px-3 py-1.5 text-xs font-medium gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Forms
                      </TabsTrigger>
                    )}
                  </TabsList>
                </div>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* TAB 1: SETTINGS                                               */}
              {/* ------------------------------------------------------------- */}
              <TabsContent value="settings">
                <Card className="max-w-3xl mx-auto border-border/70 shadow-sm">
                  <CardContent className="p-5 space-y-4">
                    {/* Department Name & Kind (2-column symmetrical grid) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-muted-foreground whitespace-nowrap">
                          Department Name <span className="text-destructive">*</span>
                        </label>
                        <Input
                          value={settingsName}
                          onChange={(e) => setSettingsName(e.target.value)}
                          placeholder="e.g. Cardiology, Outpatient Clinic, Central Lab"
                          className={cn('h-9 rounded-xl text-xs', settingsDuplicateNameMsg && 'border-destructive')}
                        />
                        {settingsDuplicateNameMsg && (
                          <p className="text-[11px] text-destructive font-medium">{settingsDuplicateNameMsg}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground whitespace-nowrap">
                          <span>Department Kind <span className="text-destructive">*</span></span>
                          <HoverHint text={getKindMeta(settingsKind).hint} />
                        </label>
                        <Select
                          value={settingsKind}
                          onValueChange={(v) => {
                            const nextKind = v as DepartmentKind
                            setSettingsKind(nextKind)
                            if (nextKind === DepartmentKind.LABORATORY) {
                              setSettingsNursing(false)
                              setSettingsSupportRequests(true)
                              setSettingsRequestsProducts(false)
                            }
                          }}
                        >
                          <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DEPARTMENT_KIND_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Compact Workflow Role Selector */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <span>Workflow Mode</span>
                        <HoverHint text="Choose whether clinicians here initiate orders (OPD/Clinics) or fulfill incoming requests (Lab, Pharmacy, Imaging)." />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsRequestsProducts(true)
                            setSettingsSupportRequests(false)
                          }}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            settingsRequestsProducts && !settingsSupportRequests
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Stethoscope className="h-4 w-4 text-sky-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">Order Products</span>
                          </div>
                          <HoverHint text="Clinical unit (OPD, Consultation, Pediatrics) where physicians examine patients and order tests or medications." />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsRequestsProducts(false)
                            setSettingsSupportRequests(true)
                          }}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            settingsSupportRequests
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FlaskConical className="h-4 w-4 text-indigo-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">Fulfill Requests</span>
                          </div>
                          <HoverHint text="Service unit (Laboratory, Pharmacy, Imaging) that receives, processes, and fulfills incoming diagnostic or dispensing orders." />
                        </button>
                      </div>
                    </div>

                    {/* Compact High-Contrast Nursing Switch (hidden for Laboratory) */}
                    {settingsKind !== DepartmentKind.LABORATORY ? (
                      <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <HeartPulse className="h-4 w-4 text-emerald-500 shrink-0" />
                          <span className="text-xs font-semibold text-foreground">Nursing Station &amp; Triage</span>
                          <HoverHint text="Enables triage vital signs recording (BP, Pulse, SpO2, Temperature), nursing queues, and bedside observation notes." />
                        </div>
                        <Switch
                          checked={settingsNursing}
                          onCheckedChange={setSettingsNursing}
                          className="data-[state=unchecked]:bg-slate-300 dark:data-[state=unchecked]:bg-slate-600"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-500/5 px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-2 text-violet-700 dark:text-violet-300">
                          <FlaskConical className="h-4 w-4 shrink-0" />
                          <span>Uses MedLab examinations, analytes &amp; reference ranges instead of generic forms.</span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-full text-[11px] shrink-0"
                          onClick={() => router.push('/admin/lab')}
                        >
                          Open Lab Config
                        </Button>
                      </div>
                    )}

                    {/* Save Action */}
                    <div className="pt-3 border-t border-border/60 flex justify-end">
                      <Button
                        size="sm"
                        onClick={handleSaveSettings}
                        disabled={settingsSaving || !settingsName.trim() || Boolean(settingsDuplicateNameMsg)}
                        className="rounded-full px-5"
                      >
                        <Check className="h-3.5 w-3.5 mr-1" />
                        {settingsSaving ? 'Saving…' : 'Save Changes'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ------------------------------------------------------------- */}
              {/* TAB 2: INSURANCES                                             */}
              {/* ------------------------------------------------------------- */}
              <TabsContent value="insurances">
                <Card className="max-w-3xl mx-auto border-border/70 shadow-sm">
                  <CardContent className="p-5 space-y-4">
                    {/* Compact 3-Option Policy Mode Selector */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <span>Insurance Policy Mode</span>
                        <HoverHint text="Controls which patient insurance schemes apply to visits and orders billed under this department." />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          disabled={policiesUpdating}
                          onClick={() => handlePolicyModeChange('ALL')}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            selectedDepartment.insurancePolicyMode === 'ALL'
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Shield className="h-4 w-4 text-emerald-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">All Insurances</span>
                          </div>
                          <HoverHint text="Every active clinic insurance scheme is accepted automatically with no exceptions." />
                        </button>

                        <button
                          type="button"
                          disabled={policiesUpdating}
                          onClick={() => handlePolicyModeChange('ONLY')}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            selectedDepartment.insurancePolicyMode === 'ONLY'
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Check className="h-4 w-4 text-blue-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">Only Selected</span>
                          </div>
                          <HoverHint text="Strict whitelist — only the insurance providers explicitly added below are accepted." />
                        </button>

                        <button
                          type="button"
                          disabled={policiesUpdating}
                          onClick={() => handlePolicyModeChange('EXCEPT')}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            selectedDepartment.insurancePolicyMode === 'EXCEPT'
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">Exempt Selected</span>
                          </div>
                          <HoverHint text="All clinic insurances apply except the specific providers blacklisted below." />
                        </button>
                      </div>
                    </div>

                    {selectedDepartment.insurancePolicyMode === 'ALL' ? (
                      <div className="rounded-xl border border-dashed border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <Shield className="h-4 w-4 shrink-0" />
                        <span>All clinic insurance schemes are accepted in this department.</span>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-1">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <div className="flex-1">
                            <InsuranceAutocomplete
                              insurances={availableInsurances.filter((insurance) =>
                                !(selectedDepartment.insurancePolicies || []).some(
                                  (existing) => String(existing.id) === String(insurance.id),
                                ),
                              )}
                              selectedInsuranceId={selectedInsuranceId}
                              onInsuranceSelect={(id, insurance) => {
                                setSelectedInsuranceId(id)
                                setSelectedInsurance(insurance || null)
                              }}
                              placeholder={insurancesLoading ? 'Loading insurance providers…' : 'Search insurance provider…'}
                              disabled={insurancesLoading || policiesUpdating}
                              className="w-full"
                              showSelectionChip={false}
                            />
                          </div>
                          <Button
                            size="sm"
                            onClick={handleAddInsurancePolicy}
                            disabled={!selectedInsuranceId || policiesUpdating}
                            className="h-9 rounded-xl shrink-0"
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" />
                            {policiesUpdating ? 'Updating…' : 'Add'}
                          </Button>
                        </div>
                        {renderInsuranceChip(selectedInsurance, () => {
                          setSelectedInsuranceId('')
                          setSelectedInsurance(null)
                        })}

                        {(selectedDepartment.insurancePolicies || []).length === 0 ? (
                          <div className="text-center py-6 border border-dashed rounded-xl bg-muted/10 text-xs text-muted-foreground">
                            {selectedDepartment.insurancePolicyMode === 'ONLY'
                              ? 'No allowed insurances added yet.'
                              : 'No exempted insurances added yet.'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(selectedDepartment.insurancePolicies || []).map((insurance) => (
                              <div
                                key={insurance.id}
                                className="flex items-center justify-between px-3 py-2 rounded-xl border border-border/70 bg-muted/20"
                              >
                                <div className="flex items-center gap-2 overflow-hidden">
                                  <span className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary font-bold text-[10px] shrink-0">
                                    {insurance.acronym?.substring(0, 4) || 'INS'}
                                  </span>
                                  <span className="text-xs font-medium text-foreground truncate">
                                    {insurance.insuranceName || insurance.name}
                                  </span>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                                  disabled={policiesUpdating}
                                  onClick={() => handleRemoveInsurancePolicy(insurance.id)}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ------------------------------------------------------------- */}
              {/* TAB 3: PROFILES                                               */}
              {/* ------------------------------------------------------------- */}
              <TabsContent value="profiles">
                <Card className="border-border/70 shadow-sm">
                  <CardContent className="p-5">
                    <DepartmentProfilesPanel
                      department={selectedDepartment}
                      products={products}
                      onDepartmentUpdate={(updated) => setSelectedDepartment(updated)}
                      refetchDepartments={refetchDepartments}
                    />
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ------------------------------------------------------------- */}
              {/* TAB 4: FORMS MANAGEMENT (omitted for Laboratory)              */}
              {/* ------------------------------------------------------------- */}
              {selectedDepartment.kind !== DepartmentKind.LABORATORY && (
                <TabsContent value="forms">
                  <Card className="border-border/70 shadow-sm">
                    <CardContent className="p-5">
                      <DepartmentFormsPanel
                        departmentId={String(selectedDepartment.id)}
                        departmentName={selectedDepartment.name}
                      />
                    </CardContent>
                  </Card>
                </TabsContent>
              )}
            </Tabs>
            </TooltipProvider>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ADD DEPARTMENT 3-STEP WIZARD MODAL                                        */}
        {/* ========================================================================= */}
        <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
          <DialogContent className="w-[95vw] sm:max-w-xl max-h-[85vh] flex flex-col p-0 overflow-hidden rounded-2xl bg-card text-card-foreground border border-border/80 shadow-2xl">
            <TooltipProvider delayDuration={150}>
              {/* Compact Header & Stepper */}
              <DialogHeader className="px-5 pt-4 pb-3 border-b border-border/60 space-y-2.5">
                <DialogTitle className="text-base font-bold text-foreground">New Department</DialogTitle>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { num: 1 as const, label: 'Basics', icon: Building2 },
                      {
                        num: 2 as const,
                        label: departmentInsuranceIds.length > 0 ? `Insurance (${departmentInsuranceIds.length})` : 'Insurance',
                        icon: ShieldCheck,
                      },
                      {
                        num: 3 as const,
                        label: departmentProductIds.length > 0 ? `Profile (${departmentProductIds.length})` : 'Profile',
                        icon: Layers,
                      },
                    ]
                  ).map((s, idx) => {
                    const Icon = s.icon
                    const active = createStep === s.num
                    const completed = createStep > s.num
                    const step1Ok = Boolean(departmentName.trim() && !createDuplicateNameMsg)
                    const canJump = s.num === 1 || step1Ok
                    return (
                      <div key={s.num} className="flex items-center flex-1 min-w-0">
                        <button
                          type="button"
                          disabled={!canJump}
                          onClick={() => canJump && setCreateStep(s.num)}
                          className={cn(
                            'flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium w-full transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                            active
                              ? 'bg-primary text-primary-foreground shadow-xs'
                              : completed
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'bg-muted/50 text-muted-foreground hover:bg-muted',
                          )}
                        >
                          <span
                            className={cn(
                              'h-4 w-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0',
                              active
                                ? 'bg-white/20 text-white'
                                : completed
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-background text-muted-foreground',
                            )}
                          >
                            {completed ? <Check className="h-2.5 w-2.5" /> : s.num}
                          </span>
                          <Icon className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                          <span className="truncate">{s.label}</span>
                        </button>
                        {idx < 2 && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 mx-0.5 shrink-0" />}
                      </div>
                    )
                  })}
                </div>
              </DialogHeader>

              {/* Step Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {createStep === 1 && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="flex items-center gap-1 text-xs font-medium text-muted-foreground whitespace-nowrap">
                          <span>Department Name <span className="text-destructive">*</span></span>
                        </label>
                        <Input
                          value={departmentName}
                          onChange={(e) => setDepartmentName(e.target.value)}
                          placeholder="e.g. Ophthalmology, Central Lab"
                          className={cn('h-9 rounded-xl text-xs', createDuplicateNameMsg && 'border-destructive')}
                        />
                        {createDuplicateNameMsg && (
                          <p className="text-[11px] text-destructive font-medium">{createDuplicateNameMsg}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground whitespace-nowrap">
                          <span>Department Kind <span className="text-destructive">*</span></span>
                          <HoverHint text={getKindMeta(departmentKind).hint} />
                        </label>
                        <Select
                          value={departmentKind}
                          onValueChange={(v) => {
                            const nextKind = v as DepartmentKind
                            setDepartmentKind(nextKind)
                            if (
                              nextKind === DepartmentKind.LABORATORY ||
                              nextKind === DepartmentKind.IMAGING ||
                              nextKind === DepartmentKind.PHARMACY ||
                              nextKind === DepartmentKind.PROCEDURE_ROOM
                            ) {
                              setDepartmentSupportRequests(true)
                              setDepartmentRequestsProducts(false)
                            } else {
                              setDepartmentSupportRequests(false)
                              setDepartmentRequestsProducts(true)
                            }
                            if (nextKind === DepartmentKind.TRIAGE || nextKind === DepartmentKind.WARD) {
                              setDepartmentNursing(true)
                            } else if (nextKind === DepartmentKind.LABORATORY) {
                              setDepartmentNursing(false)
                            }
                          }}
                        >
                          <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DEPARTMENT_KIND_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Compact Workflow Role Toggle */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <span>Workflow Mode</span>
                        <HoverHint text="Choose whether clinicians here initiate orders (OPD/Clinics) or fulfill incoming requests (Lab, Pharmacy, Imaging)." />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDepartmentRequestsProducts(true)
                            setDepartmentSupportRequests(false)
                          }}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            departmentRequestsProducts && !departmentSupportRequests
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Stethoscope className="h-4 w-4 text-sky-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">Order Products</span>
                          </div>
                          <HoverHint text="Clinical unit (OPD, Consultation) where doctors prescribe and order tests or medications." />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDepartmentRequestsProducts(false)
                            setDepartmentSupportRequests(true)
                          }}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer',
                            departmentSupportRequests
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary/40'
                              : 'border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:text-foreground',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FlaskConical className="h-4 w-4 text-indigo-500 shrink-0" />
                            <span className="text-xs font-semibold truncate">Fulfill Requests</span>
                          </div>
                          <HoverHint text="Service unit (Laboratory, Pharmacy, Imaging) that receives and fulfills incoming service orders." />
                        </button>
                      </div>
                    </div>

                    {/* Compact High-Contrast Nursing Switch (hidden for Laboratory) */}
                    {departmentKind !== DepartmentKind.LABORATORY && (
                      <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <HeartPulse className="h-4 w-4 text-emerald-500 shrink-0" />
                          <span className="text-xs font-semibold text-foreground">Nursing Station &amp; Triage</span>
                          <HoverHint text="Enables triage vital signs recording (BP, Pulse, SpO2, Temp), nursing queues, and nursing observation notes." />
                        </div>
                        <Switch
                          checked={departmentNursing}
                          onCheckedChange={(v: boolean) => setDepartmentNursing(v)}
                          className="data-[state=unchecked]:bg-slate-300 dark:data-[state=unchecked]:bg-slate-600"
                        />
                      </div>
                    )}
                  </>
                )}

                {createStep === 2 && (
                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <span>Insurance Policy Mode</span>
                        <HoverHint text="Control which insurance providers are accepted in this department. Leave as All if every insurance applies." />
                      </label>
                      <Select
                        value={departmentInsurancePolicyMode || 'ALL'}
                        onValueChange={setDepartmentInsurancePolicyMode}
                      >
                        <SelectTrigger size="sm" className="h-9 w-full rounded-xl text-xs">
                          <SelectValue placeholder="All insurances apply" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL" className="text-xs">All insurances apply</SelectItem>
                          <SelectItem value="ONLY" className="text-xs">Only selected insurances apply</SelectItem>
                          <SelectItem value="EXCEPT" className="text-xs">All except selected insurances</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {departmentInsurancePolicyMode && departmentInsurancePolicyMode !== 'ALL' ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <InsuranceAutocomplete
                            insurances={modalAvailableInsurances.filter(
                              (insurance) => !departmentInsuranceIds.includes(String(insurance.id)),
                            )}
                            selectedInsuranceId={pendingInsuranceId}
                            onInsuranceSelect={(id, insurance) => {
                              setPendingInsuranceId(id)
                              setPendingInsurance(insurance || null)
                            }}
                            placeholder={insurancesLoading ? 'Loading insurances…' : 'Search insurance provider…'}
                            disabled={insurancesLoading}
                            className="flex-1"
                            showSelectionChip={false}
                          />
                          <Button type="button" size="sm" className="h-9" onClick={handleAddModalInsurance} disabled={!pendingInsuranceId}>
                            Add
                          </Button>
                        </div>
                        {renderInsuranceChip(pendingInsurance, () => {
                          setPendingInsuranceId('')
                          setPendingInsurance(null)
                        })}
                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                          {departmentInsuranceIds.map((insuranceId) => {
                            const insurance =
                              pickedInsurances[insuranceId] ||
                              insurances.find((item: InsuranceProvider) => String(item.id) === insuranceId)
                            return (
                              <div key={insuranceId} className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-1.5 bg-muted/20 text-xs">
                                <span className="font-medium truncate">
                                  {insurance?.insuranceName || insurance?.name || insuranceId}
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="rounded-full h-6 w-6 shrink-0"
                                  onClick={() => handleRemoveModalInsurance(insuranceId)}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )
                          })}
                          {departmentInsuranceIds.length === 0 && (
                            <p className="text-xs text-muted-foreground py-2 text-center">No insurances selected yet.</p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-5 text-center text-xs text-muted-foreground">
                        All clinic insurance providers will be accepted by default.
                      </div>
                    )}
                  </div>
                )}

                {createStep === 3 && (
                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <span>Initial Profile Name (Optional)</span>
                        <HoverHint text="Bundles default billable products/consultations automatically attached when routing a patient to this department." />
                      </label>
                      <Input
                        value={departmentProfileName}
                        onChange={(e) => setDepartmentProfileName(e.target.value)}
                        placeholder="Default"
                        className="h-9 rounded-xl text-xs"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <ProductAutocomplete
                        products={modalAvailableProducts}
                        selectedProductId={pendingProductId}
                        onProductSelect={(id, product) => {
                          setPendingProductId(id)
                          setPendingProduct(product || null)
                        }}
                        placeholder={productsLoading ? 'Loading products…' : 'Search products to bundle…'}
                        disabled={productsLoading}
                        className="flex-1"
                      />
                      <Button type="button" size="sm" className="h-9" onClick={handleAddModalProduct} disabled={!pendingProductId}>
                        Add
                      </Button>
                    </div>

                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {departmentProductIds.map((productId) => {
                        const product =
                          pickedProducts[productId] ||
                          products.find((item: Product) => String(item.id) === productId)
                        return (
                          <div key={productId} className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-1.5 bg-muted/20 text-xs">
                            <span className="font-medium truncate">{product?.name || productId}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="rounded-full h-6 w-6 shrink-0"
                              onClick={() => handleRemoveModalProduct(productId)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )
                      })}
                      {departmentProductIds.length === 0 && (
                        <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-5 text-center text-xs text-muted-foreground">
                          Optional — skip to create now and add profiles later.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Wizard Footer */}
              <div className="px-5 py-3 border-t border-border/60 flex items-center justify-between gap-2 bg-muted/20">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => (createStep === 1 ? setIsCreateModalOpen(false) : setCreateStep((s) => (s - 1) as 1 | 2 | 3))}
                >
                  {createStep === 1 ? (
                    'Cancel'
                  ) : (
                    <>
                      <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Back
                    </>
                  )}
                </Button>

                <div className="flex items-center gap-2">
                  {createStep < 3 ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={createStep === 1 && (!departmentName.trim() || Boolean(createDuplicateNameMsg))}
                      onClick={() => setCreateStep((s) => (s + 1) as 1 | 2 | 3)}
                    >
                      Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCreateDepartment}
                      disabled={creating || !departmentName.trim() || Boolean(createDuplicateNameMsg)}
                    >
                      <Check className="h-3.5 w-3.5 mr-1" />
                      {creating ? 'Creating…' : 'Create Department'}
                    </Button>
                  )}
                </div>
              </div>
            </TooltipProvider>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  )
}
