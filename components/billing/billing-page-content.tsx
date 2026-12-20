"use client";

import { useEffect, useMemo, useCallback, useRef, useState } from "react";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import {
  BillingItem,
  computeBillingTotals,
  computeDepartmentBillAllocations,
} from "@/lib/billing-utils";
import {
  detectEditedItemChanges,
  hasEditChanges as hasEditChangesUtil,
  snapshotBillingItems,
} from "@/lib/billing-edit-diff";
import {
  flattenVisitDepartmentsForBilling,
  getCoveragePercentageForBillingItem,
  isInsuranceActive,
  mapPatientInsurancesForBilling,
  mapVisitToBillingData,
} from "@/lib/visit-billing-mapper";
import {
  visitHasBillableProducts,
  visitHasUnbilledProducts,
  visitProductsFullySettled,
  isVisitStillUnderConsultation,
} from "@/lib/visit-product-utils";
import { Clock, Pill } from "lucide-react";
import Header from "@/components/header";
import { useAuth } from "@/lib/auth-context";
import { useRouter, useSearchParams } from "@/lib/navigation";
import {
  useVisit,
  useCreateBill,
  useEditBill,
  useVisitDepartmentBilling,
  useGenerateInvoice,
  useCompleteVisit,
  useStartBillEditing,
  useCompleteBillEditing,
  useCancelBillEditing,
} from "@/hooks/auth-hooks";
import type {
  PatientInsurance,
  Visit,
  VisitBilling,
} from "@/lib/api-types";
import {
  getVisitBillingTotals,
  isVisitDepartmentProductBilled,
  flattenVisitBillingItems,
} from "@/lib/visit-billing-utils";
import {
  filterNotesByDisplayTypes,
  isNoteUnreadForUser,
} from "@/lib/note-utils";
import { formatRWF } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUpdateVisitDepartmentStatus } from "@/hooks/auth-hooks";
import {
  useAddProductToVisitDepartment,
  useLinkVisitInsurances,
  useUnlinkVisitInsurances,
  useVisitDepartmentNotes,
  useAddVisitDepartmentNote,
  useMarkVisitDepartmentNoteViewed,
  useMarkVisitDepartmentNotesViewed,
  useRemoveVisitDepartment,
} from "@/hooks/visits/hooks";
import {
  useDischargeVisit,
  useSendBackVisit,
  useSendVisitToNext,
} from "@/hooks/visits/visit-mutations";
import { useVisitLiveness } from "@/hooks/use-visit-liveness";
import { playNoteNotificationSound } from "@/lib/sound-notifications";
import { VisitLiveToasts, type LiveToastItem } from "@/components/visit-live-toasts";
import { useBillingPageState } from "@/hooks/billing/use-billing-page-state";
import { useBillingPageActions } from "@/hooks/billing/use-billing-actions";
import { useDeletePatientInsurance } from "@/hooks/patients/hooks";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { EMPTY_TOTALS } from "@/hooks/billing/use-billing-totals";
import { PageLoading } from "@/components/ui/page-loading";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ConsultationPatientHeaderStrip } from "@/components/consultation/consultation-patient-header-strip";
import { BillingStickySummary } from "@/components/billing/billing-sticky-summary";
import { BillingConfirmSheet } from "@/components/billing/billing-confirm-sheet";
import { BillingPreviewSheet } from "@/components/billing/billing-preview-sheet";
import { BillingItemsWorkspace } from "@/components/billing/billing-items-workspace";
import { toast } from "react-toastify";
import dynamic from "next/dynamic";

const AddPatientInsuranceModal = dynamic(
  () => import("@/components/patient/add-patient-insurance-modal").then((m) => m.AddPatientInsuranceModal),
  { ssr: false }
);
const AddVisitDepartmentProductModal = dynamic(
  () => import("@/components/visit/add-visit-department-product-modal").then((m) => m.AddVisitDepartmentProductModal),
  { ssr: false }
);
import {
  hasOtherActiveOrUnbilledDepartments,
  resolveNextDestination,
  type NextDestinationInfo,
} from "@/lib/visit-flow-utils";
const AddDepartmentModal = dynamic(
  () => import("@/components/add-department-modal").then((m) => m.AddDepartmentModal),
  { ssr: false }
);
export function BillingPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const visitId = searchParams.get("visitId");
  const autoPrint = searchParams.get("autoprint") === "1";
  const { visit, loading, error, refetch: refetchVisit } = useVisit(visitId);
  const {
    deletePatientInsurance,
    loading: deletingPatientInsurance,
  } = useDeletePatientInsurance();
  const [editingPatientInsurance, setEditingPatientInsurance] =
    useState<PatientInsurance | null>(null);
  const [patientInsurancePendingRemoval, setPatientInsurancePendingRemoval] =
    useState<PatientInsurance | null>(null);
  const { createBill, loading: creatingBill } = useCreateBill();
  const { editBill, loading: editingBill } = useEditBill();
  const { generateInvoice, loading: generatingInvoice } = useGenerateInvoice();
  const { startBillEditing } = useStartBillEditing();
  const { completeBillEditing } = useCompleteBillEditing();
  const { cancelBillEditing } = useCancelBillEditing();
  const {
    previewOpen,
    setPreviewOpen,
    previewDepartmentId,
    setPreviewDepartmentId,
    previewStartedAt,
    setPreviewStartedAt,
    setBillJustCreated,
    showCompleteBillConfirm,
    setShowCompleteBillConfirm,
    confirmSheetMode,
    setConfirmSheetMode,
    didAutoPrint,
    setDidAutoPrint,
    activeService,
    setActiveService,
    showAddInsuranceModal,
    setShowAddInsuranceModal,
    isEditingBill,
    setIsEditingBill,
    editModeSnapshot,
    setEditModeSnapshot,
    showAddProductModal,
    setShowAddProductModal,
    addingBillingItem,
    setAddingBillingItem,
    billingRemapNonce,
    setBillingRemapNonce,
    billingData,
    setBillingData,
    activeVisitInsuranceIds,
    setActiveVisitInsuranceIds,
    updatingQuantity,
    handleItemChange,
    handleQuantityChange,
    handleItemRemove,
    handleExemptionChange,
    handlePaymentMethodChange,
    handleAmountPaidChange,
  } = useBillingPageState();

  const topLevelBillingDepartments = useMemo(
    () =>
      (visit?.departments || []).filter(
        (dept: any) => !dept.parentVisitDepartmentId,
      ),
    [visit?.departments],
  );

  const activeVisitDepartment = useMemo(
    () =>
      topLevelBillingDepartments.find(
        (dept) => (dept.department?.name || "General") === activeService,
      ) || null,
    [topLevelBillingDepartments, activeService],
  );

  const activeDeptHasBilledProducts = useMemo(() => {
    if (!activeVisitDepartment) return false;
    if (activeVisitDepartment.status === "DEPARTMENT_EDITING" || Boolean(activeVisitDepartment.billing)) {
      return true;
    }
    const allProducts = [...(activeVisitDepartment.products || [])];
    for (const child of activeVisitDepartment.childVisitDepartments || []) {
      allProducts.push(...(child.products || []));
    }
    return allProducts.some((p) => {
      const s = String(p.status || "").toUpperCase();
      return s === "BILLED" || s === "EXEMPTED" || s === "PATIENT_SHARE_EXEMPTED";
    });
  }, [activeVisitDepartment]);

  const {
    departmentBilling: existingDepartmentBilling,
    error: billingQueryError,
    refetch: refetchDepartmentBilling,
  } = useVisitDepartmentBilling(activeVisitDepartment?.id, {
    skip: !activeDeptHasBilledProducts,
  });

  const existingVisitBilling = useMemo((): VisitBilling | null => {
    if (!existingDepartmentBilling) return null;
    return {
      id: existingDepartmentBilling.id,
      visitId: visitId || "",
      version: existingDepartmentBilling.version || undefined,
      departments: [existingDepartmentBilling],
      createdAt: existingDepartmentBilling.createdAt || "",
      updatedAt: existingDepartmentBilling.updatedAt || "",
    };
  }, [existingDepartmentBilling, visitId]);

  const refetchBill = useCallback(async () => {
    try {
      await refetchDepartmentBilling();
    } catch (err) {
      console.error("Failed to refetch department billing:", err);
    }
  }, [refetchDepartmentBilling]);

  // Wrap handleItemChange to set the local-edits guard
  const trackLocalEdit = useCallback((item: BillingItem) => {
    hasLocalEditsRef.current = true;
    handleItemChange(item);
  }, [handleItemChange]);

  const { linkVisitInsurances, loading: linkingVisitInsurances } =
    useLinkVisitInsurances();
  const { unlinkVisitInsurances, loading: unlinkingVisitInsurances } =
    useUnlinkVisitInsurances();
  const addingVisitInsurance =
    linkingVisitInsurances || unlinkingVisitInsurances;
  const { doctor } = useAuth();
  // Feature toggle to disable Discharge actions in the UI and auto-discharge
  const ENABLE_DISCHARGE = false;
  const { addProduct } = useAddProductToVisitDepartment();
  const { updateDepartmentStatus } = useUpdateVisitDepartmentStatus();
  const { addVisitDepartmentNote } = useAddVisitDepartmentNote();
  const { markNoteViewed } = useMarkVisitDepartmentNoteViewed();
  const { markNotesViewed } = useMarkVisitDepartmentNotesViewed();
  const { completeVisit, loading: completingVisit } = useCompleteVisit();
  const { removeVisitDepartment } = useRemoveVisitDepartment();
  const [departmentPendingRemoval, setDepartmentPendingRemoval] = useState<string | null>(null);
  const [removingDepartment, setRemovingDepartment] = useState(false);
  const [departmentPendingCancellation, setDepartmentPendingCancellation] = useState<string | null>(null);
  const [cancellingDepartment, setCancellingDepartment] = useState(false);
  const [addDepartmentModalOpen, setAddDepartmentModalOpen] = useState(false);
  // In-flight discharge — keeps the confirm dialog open with a spinner so the
  // completeVisit/department-status loop can't be triggered twice.
  const [discharging, setDischarging] = useState(false);
  // Loading states for edit/done-editing buttons in the sticky summary bar
  const [loadingEditBilling, setLoadingEditBilling] = useState(false);
  const [loadingDoneEditing, setLoadingDoneEditing] = useState(false);
  // Billing notes belong to the department being billed. In an edit, each
  // department can therefore satisfy its own outstanding/exemption rationale
  // without copying one note across the complete replacement bill.
  const [billingNotesByDepartment, setBillingNotesByDepartment] = useState<Record<string, string>>({});
  // Ref guard: set to true as soon as the user makes any local edit in
  // billing edit mode. The remap useEffect checks this flag and NEVER
  // overwrites billingData when it is true — regardless of Apollo
  // cache-and-network refetches or structural-change checks.
  const hasLocalEditsRef = useRef(false);

  const existingBillingTotals = useMemo(
    () =>
      existingVisitBilling ? getVisitBillingTotals(existingVisitBilling) : null,
    [existingVisitBilling],
  );

  // In edit mode the UI behaves as if no bill exists yet — items become
  // unbilled/selectable and totals recalculate from scratch. The real
  // existingVisitBilling is still passed to the mapper so edit mode defaults
  // amountPaid to the already-paid amount — without it a reduced-payment edit
  // (exemption, removal) submits no payments, the old larger amount is carried
  // forward, and the backend rejects the corrected bill as smaller than what
  // was already paid.

  // Determine if user can edit billing items based on role
  // Only ADMIN and MANAGER roles can edit billing items. FINANCE and CASHIER users cannot.
  const canEditBillingItems = useMemo(() => {
    if (!doctor?.roles) return false;
    const roles = (doctor.roles as string[]) || [];
    return roles.includes("ADMIN") || roles.includes("CLINIC_ADMIN") || roles.includes("MANAGER");
  }, [doctor?.roles]);

  useEffect(() => {
    if (!visit?.id) return;
    const newIds = (visit.linkedInsurances || []).map((insurance) =>
      String(insurance.id),
    );
    if (
      newIds.length !== activeVisitInsuranceIds.length ||
      newIds.some((id, index) => id !== activeVisitInsuranceIds[index])
    ) {
      setActiveVisitInsuranceIds(newIds);
    }
  }, [visit?.id, visit?.linkedInsurances, activeVisitInsuranceIds]);

  const activeVisitInsurances = useMemo(() => {
    const activeIds = new Set(activeVisitInsuranceIds);
    return (visit?.linkedInsurances || []).filter(
      (insurance) =>
        activeIds.has(String(insurance.id)) && isInsuranceActive(insurance),
    );
  }, [visit?.linkedInsurances, activeVisitInsuranceIds]);

  const activeInsuranceAcronym = useMemo(
    () =>
      activeVisitInsurances
        .map(
          (p) =>
            p.insuranceProvider?.acronym ||
            p.insuranceProvider?.insuranceName ||
            p.insuranceProvider?.name ||
            "Ins"
        )
        .join(", ") || null,
    [activeVisitInsurances],
  );

  // Derive edit mode from any department's DEPARTMENT_EDITING status
  // or local state. Reading from the persisted status means edit mode survives
  // page refreshes.
  const hasAnyDeptEditing = (visit?.departments || []).some(
    (dept) => dept.status === "DEPARTMENT_EDITING"
  );
  const isEditMode = hasAnyDeptEditing || Boolean(isEditingBill);

  useEffect(() => {
    setBillJustCreated(false);
    setBillingNotesByDepartment({});
    setIsEditingBill(false);
    setEditModeSnapshot(null);
    setBillingData(null);
    hasLocalEditsRef.current = false;
    setActiveService("");
  }, [visitId, setActiveService]);

  useEffect(() => {
    if (!visit || (visitId && String(visit.id) !== String(visitId))) return;
    // In edit mode pass editMode:true so the mapper forces all items to
    // "pending" regardless of their backend BILLED status, giving a clean
    // slate identical to first-time billing.
    const mapped = mapVisitToBillingData(visit, {
      existingVisitBilling,
      editMode: isEditMode,
    });

    if (hasLocalEditsRef.current && billingData) {
      if (billingData.visitId !== visit.id) {
        hasLocalEditsRef.current = false;
        setBillingData(mapped);
        return;
      }

      // Live synchronization: if a clinician or background event added or removed products on the visit,
      // merge them into billingData while strictly preserving the biller's in-progress local edits on existing items.
      const currentItemMap = new Map(billingData.items.map((i) => [i.id, i]));
      const mappedIds = new Set(mapped.items.map((i) => i.id));
      const newItemsFromBackend = mapped.items.filter((item) => !currentItemMap.has(item.id));
      const removedIdsOnBackend = billingData.items
        .filter((item) => !item.id.startsWith("temp-") && !mappedIds.has(item.id))
        .map((i) => i.id);

      if (newItemsFromBackend.length > 0 || removedIdsOnBackend.length > 0) {
        const removedSet = new Set(removedIdsOnBackend);
        const preservedItems = billingData.items.filter((item) => !removedSet.has(item.id));
        const mergedItems = [...preservedItems, ...newItemsFromBackend];
        setBillingData((prev) =>
          prev
            ? { ...prev, items: mergedItems, updatedAt: new Date().toISOString() }
            : mapped,
        );
      }
      return;
    }

    if (isEditMode && billingData) {
      if (billingData.visitId !== visit.id) {
        setBillingData(mapped);
        return;
      }
      const hasPaidItemsInEdit = billingData.items.some(
        (i) => i.paymentStatus === "paid" || i.paymentStatus === "exempted",
      );
      const currentIds = new Set(billingData.items.map((i) => i.id));
      const mappedIds = new Set(mapped.items.map((i) => i.id));
      const hasStructuralChange =
        billingData.items.length !== mapped.items.length ||
        [...currentIds].some((id) => !mappedIds.has(id)) ||
        [...mappedIds].some((id) => !currentIds.has(id));
      if (hasStructuralChange || hasPaidItemsInEdit) {
        setBillingData(mapped);
      }
      // Skip non-structural updates in edit mode to preserve local edits.
      return;
    }

    const shouldUpdateBillingData =
      !billingData ||
      billingData.visitId !== mapped.visitId ||
      billingData.amountPaid !== mapped.amountPaid ||
      billingData.items.length !== mapped.items.length ||
      billingData.items.some(
        (item, index) =>
          item.id !== mapped.items[index]?.id ||
          item.paymentStatus !== mapped.items[index]?.paymentStatus,
      );

    if (shouldUpdateBillingData) {
      setBillingData(mapped);
    }
  }, [
    visit,
    visitId,
    isEditMode,
    isEditingBill,
    existingVisitBilling?.id,
    existingBillingTotals?.paidAmount,
    existingBillingTotals?.totalAmount,
    existingBillingTotals?.outstandingAmount,
    billingRemapNonce,
  ]);


  // Calculate totals for a given items subset (selected, unbilled lines only).
  // Delegates to the shared computeBillingTotals so every screen shows the
  // same numbers.
  const calculateTotalsForItems = useCallback(
    (items: BillingItem[]) =>
      computeBillingTotals(
        items,
        (item) =>
          getCoveragePercentageForBillingItem(item, activeVisitInsurances),
      ),
    [activeVisitInsurances],
  );

  const visitInsuranceOptions = useMemo(
    () => mapPatientInsurancesForBilling(activeVisitInsurances),
    [activeVisitInsurances],
  );

  const patientInsurances = useMemo(
    () => visit?.patient.patientInsurances || [],
    [visit?.patient.patientInsurances],
  );
  const handleAddPatientInsurance = () => {
    setEditingPatientInsurance(null);
    setShowAddInsuranceModal(true);
  };
  const handleEditPatientInsurance = (insurance: PatientInsurance) => {
    setEditingPatientInsurance(insurance);
    setShowAddInsuranceModal(true);
  };
  const handleDeletePatientInsurance = async () => {
    if (!patientInsurancePendingRemoval) return;

    const response = await deletePatientInsurance(
      patientInsurancePendingRemoval.id,
    );
    if (response.status !== "SUCCESS" || !response.data) {
      toast.error(
        response.messages?.[0]?.text ||
          response.message ||
          "Failed to remove patient insurance.",
      );
      return;
    }

    toast.success(response.message || "Patient insurance removed.");
    setPatientInsurancePendingRemoval(null);
    try {
      await refetchVisit();
    } catch (error) {
      console.error("Failed to refresh billing after removing insurance:", error);
      toast.error("Insurance was removed, but the billing view could not refresh.");
    }
  };
  const visitInsuranceIds = useMemo(
    () => new Set(activeVisitInsuranceIds),
    [activeVisitInsuranceIds],
  );

  const itemsToDisplay = useMemo((): BillingItem[] => {
    if (!billingData || !activeService) return [];
    return billingData.items.filter(
      (item) => (item.departmentName || "General") === activeService,
    );
  }, [billingData, activeService]);

  const billedInsuranceIds = useMemo(() => {
    if (!billingData) return new Set<string>();
    const ids = new Set<string>();
    for (const item of billingData.items) {
      if (item.selectedInsuranceId && item.paymentStatus === "paid") {
        ids.add(item.selectedInsuranceId);
      }
    }
    return ids;
  }, [billingData]);

  const billedDepartmentNames = useMemo(() => {
    const billed = new Set<string>();
    if (!billingData && !visit?.departments) return billed;

    // 1. From billingData items (mapped representation)
    if (billingData?.items?.length) {
      const deptMap = new Map<string, { total: number; billed: number }>();
      for (const item of billingData.items) {
        const dept = item.departmentName || "General";
        const entry = deptMap.get(dept) || { total: 0, billed: 0 };
        entry.total++;
        if (item.paymentStatus === "paid") {
          entry.billed++;
        }
        deptMap.set(dept, entry);
      }
      for (const [dept, { total, billed: billedCount }] of deptMap) {
        if (total > 0 && total === billedCount) {
          billed.add(dept);
        }
      }
    }

    // 2. From raw visit.departments hierarchy (server state)
    if (visit?.departments) {
      for (const dept of visit.departments) {
        const deptName = dept.department?.name || "General";
        const allProducts: Array<{ status?: string | null }> = [
          ...(dept.products || []),
        ];
        if (dept.childVisitDepartments) {
          const collectChildProducts = (
            children: typeof dept.childVisitDepartments,
          ) => {
            for (const child of children || []) {
              if (child.products) allProducts.push(...child.products);
              if (child.childVisitDepartments) {
                collectChildProducts(child.childVisitDepartments);
              }
            }
          };
          collectChildProducts(dept.childVisitDepartments);
        }

        if (
          allProducts.length > 0 &&
          allProducts.every((p) => p.status === "BILLED")
        ) {
          billed.add(deptName);
        }
      }
    }

    return billed;
  }, [billingData?.items, visit?.departments]);

  // Always bill all pending items — no partial selection.
  const selectedItems = useMemo(
    () =>
      billingData
        ? billingData.items.filter(
            (it) =>
              it.paymentStatus !== "paid" &&
              (it.departmentName || "General") === activeService,
          )
        : [],
    [billingData, activeService],
  );
  const hasRemainingToBill = Boolean(
    billingData?.items.some((item) => item.paymentStatus !== "paid"),
  );
  const activeDeptHasUnbilled = selectedItems.some(
    (item) => item.paymentStatus !== "paid",
  );

  // A department or visit is only considered billed if there are NO unbilled items remaining!
  const isAlreadyBilled = Boolean(existingVisitBilling) && !activeDeptHasUnbilled;
  // For UI purposes (item states, dock, etc.) treat billed visit as unbilled while in edit mode
  const effectiveIsAlreadyBilled = isAlreadyBilled && !isEditMode;

  // Never allow closing/cancelling edit mode if there are unbilled or newly added items
  const hasUnbilledInEditMode = useMemo(() => {
    if (!isEditMode) return false;
    // 1. Check if any items in billingData were added / not in snapshot
    if (editModeSnapshot) {
      const snapshotIds = new Set(editModeSnapshot.map((s) => s.id));
      const hasAdded = billingData?.items.some((item) => !snapshotIds.has(item.id));
      if (hasAdded) return true;
    }
    // 2. Check if any items in billingData were not billed in existingVisitBilling
    if (existingVisitBilling) {
      const hasUnbilled = billingData?.items.some(
        (item) => !isVisitDepartmentProductBilled(existingVisitBilling, item.id),
      );
      if (hasUnbilled) return true;
    } else {
      if (billingData?.items && billingData.items.length > 0) return true;
    }
    // 3. Check visit departments products for any unbilled product
    const allDeptProducts = (visit?.departments || []).flatMap((d) => [
      ...(d.products || []),
      ...((d.childVisitDepartments || []).flatMap((c) => c.products || [])),
    ]);
    if (allDeptProducts.some((p) => String(p.status || "").toUpperCase() !== "BILLED")) {
      return true;
    }
    return false;
  }, [isEditMode, editModeSnapshot, billingData?.items, existingVisitBilling, visit?.departments]);
  const hasFinanceRole = useMemo(() => {
    if (!doctor?.roles) return false;
    return ((doctor.roles as string[]) || []).includes("FINANCE");
  }, [doctor?.roles]);
  const hasCashierRole = useMemo(() => {
    if (!doctor?.roles) return false;
    return ((doctor.roles as string[]) || []).includes("CASHIER");
  }, [doctor?.roles]);

  // ── Serialized snapshot for change detection ─────────────────────────────
  // The serialized payload includes the *resolved* coverage / patient-share
  // percentage alongside the raw item fields, because the displayed
  // insurance/patient amounts are DERIVED from it — see lib/billing-edit-diff.
  //
  // IMPORTANT: the baseline stores a frozen `snapshotPct` (baked at capture
  // time), while the current state resolves the pct live. So a change to
  // insurance-level data DURING the session is still detected (live != frozen)
  // rather than masked by both sides recomputing.
  const resolveSnapshotPct = useCallback(
    (item: BillingItem) =>
      getCoveragePercentageForBillingItem(item, activeVisitInsurances),
    [activeVisitInsurances],
  );

  const bakeSnapshotItems = useCallback(
    (items: BillingItem[] | null) =>
      snapshotBillingItems(items, resolveSnapshotPct),
    [resolveSnapshotPct],
  );

  // If we are editing but no snapshot baseline exists (e.g. edit mode was
  // entered via the persisted DEPARTMENT_EDITING department status after a page
  // refresh / remount, where onEditBilling never ran), (re)initialise it from
  // the current billingData. Without a snapshot, change detection would
  // short-circuit to "no changes" forever even after the user edits items.
  useEffect(() => {
    if (!isEditMode || !billingData) return;
    if (
      editModeSnapshot &&
      editModeSnapshot.every(
        (item) => !item.visitId || item.visitId === billingData.visitId,
      )
    ) {
      return;
    }
    // Base snapshot must reflect the server-sourced items that were already part of the bill,
    // NOT newly added unbilled products from clinicians!
    const baselineItems = existingVisitBilling
      ? billingData.items.filter((item) =>
          isVisitDepartmentProductBilled(existingVisitBilling, item.id),
        )
      : billingData.items;
    setEditModeSnapshot(bakeSnapshotItems(baselineItems));
  }, [isEditMode, billingData, editModeSnapshot, bakeSnapshotItems, existingVisitBilling]);

  // Detect whether the user has made any actual changes in edit mode
  const hasEditChanges = useMemo(() => {
    if (!isEditMode || !billingData) return false;

    // 1. Any product in billingData that was NOT in the previous bill is a newly added
    // billable from a clinician or staff — this is inherently a valid edit!
    if (existingVisitBilling) {
      const hasNewUnbilled = billingData.items.some(
        (item) => !isVisitDepartmentProductBilled(existingVisitBilling, item.id),
      );
      if (hasNewUnbilled) return true;

      // 2. Any product that WAS in the previous bill but has been removed in billingData
      const previousBilledIds = new Set(
        flattenVisitBillingItems(existingVisitBilling).map(
          (i) => i.visitDepartmentProductId,
        ),
      );
      const currentIds = new Set(billingData.items.map((i) => i.id));
      const hasRemovedBilled = [...previousBilledIds].some((id) => !currentIds.has(id));
      if (hasRemovedBilled) return true;
    }

    // NOTE: pass the already-baked editModeSnapshot directly. Re-baking it here
    // would overwrite the frozen snapshotPct with the live resolver and mask
    // insurance-data changes that happened during the session.
    return hasEditChangesUtil(
      billingData.items,
      editModeSnapshot,
      resolveSnapshotPct,
    );
  }, [isEditMode, billingData, editModeSnapshot, resolveSnapshotPct, existingVisitBilling]);

  // Per-item change map for visual diff indicators in edit mode
  const editedItemChanges = useMemo(() => {
    if (!isEditMode || !billingData) return new Map<string, "added" | "modified">();
    const map = detectEditedItemChanges(
      billingData.items,
      editModeSnapshot ?? [],
      resolveSnapshotPct,
    );
    // Explicitly flag any product not in existingVisitBilling as "added"
    if (existingVisitBilling) {
      for (const item of billingData.items) {
        if (!isVisitDepartmentProductBilled(existingVisitBilling, item.id)) {
          map.set(item.id, "added");
        }
      }
    }
    return map;
  }, [isEditMode, billingData, editModeSnapshot, resolveSnapshotPct, existingVisitBilling]);

  // Removed items in edit mode for visual diff in confirmation sheet
  const removedItems = useMemo(() => {
    if (!isEditMode || !editModeSnapshot || !billingData) return [];
    const currentIds = new Set(billingData.items.map((i) => i.id));
    return editModeSnapshot.filter((snapItem) => !currentIds.has(snapItem.id));
  }, [isEditMode, editModeSnapshot, billingData]);

  // Role rules:
  // - CASHIER: can bill (complete) but cannot edit bills/items.
  // Role rules:
  // - CASHIER / RECEPTION: can bill (complete) but cannot edit bills/items.
  // - FINANCE: can bill, view billed visits read-only, but cannot edit bills.
  // - ADMIN / MANAGER / CLINIC_ADMIN: can edit bills/items and enable edit mode.
  const hasManagerRole = useMemo(() => {
    if (!doctor?.roles) return false;
    const roles = (doctor.roles as string[]) || [];
    return (
      roles.includes("MANAGER") ||
      roles.includes("ADMIN") ||
      roles.includes("CLINIC_ADMIN")
    );
  }, [doctor?.roles]);
  const canEditBilling = hasManagerRole;
  const canBill = hasFinanceRole || hasCashierRole || hasManagerRole;

  const canViewBilledReadOnly =
    effectiveIsAlreadyBilled && (hasFinanceRole || hasCashierRole || hasManagerRole);
  const showBillingDock =
    canViewBilledReadOnly ||
    canEditBilling ||
    isEditMode ||
    hasRemainingToBill;
  const activeDepartmentCanAcceptProducts =
    Boolean(activeVisitDepartment?.id) &&
    !["COMPLETED", "FINALISED", "CANCELLED"].includes(
      String(activeVisitDepartment?.status || "").toUpperCase(),
    );



  // Normal billing is completed a department at a time. A billing edit creates
  // a complete replacement bill, so it must always show the totals for every
  // item in the visit rather than only the currently selected service.
  const displayTotals = useMemo(() => {
    if (!billingData) return EMPTY_TOTALS;
    const itemsForTotals = isEditMode
      ? billingData.items
      : itemsToDisplay.filter((item) => item.paymentStatus !== "paid");
    return calculateTotalsForItems(itemsForTotals);
  }, [billingData, isEditMode, itemsToDisplay, calculateTotalsForItems]);

  // The confirmation sheet follows the same scope as the bill being created:
  // the active department normally, or the entire visit for an edit.
  const confirmTotals = useMemo(() => {
    if (!billingData) return EMPTY_TOTALS;
    return calculateTotalsForItems(
      isEditMode ? billingData.items : selectedItems,
    );
  }, [billingData, isEditMode, selectedItems, calculateTotalsForItems]);

  // Whole-visit patient payable across ALL pending items (every department).
  // The edit path re-projects the entire visit and re-allocates amountPaid
  // across all departments, so the amountPaid prefill must cover the full
  // patient payable — otherwise the backend computes a leftover and books it
  // as a loan. Non-edit incremental billing still caps each department at its
  // own payable, so prefilling the visit total can never over-allocate.
  const visitConfirmTotals = useMemo(() => {
    if (!billingData) return EMPTY_TOTALS;
    return calculateTotalsForItems(billingData.items);
  }, [billingData, calculateTotalsForItems]);

  // Submit and validate precisely the set that will form the new bill. During
  // an edit that is every visit item, including unchanged rows; the snapshot
  // remains solely for NEW/CHANGED highlighting and edit eligibility.
  const completionItems = useMemo(
    () => (isEditMode ? billingData?.items ?? [] : selectedItems),
    [billingData?.items, isEditMode, selectedItems],
  );

  // Edit-mode review warning. Billing edits are FULLY INDEPENDENT snapshots —
  // they never compare or correlate against previously-collected money, so there
  // is no "corrected bill less than paid / treated as credit" warning. Only a
  // gentle "total changed a lot, review before submitting" hint remains.
  const editModeWarning = useMemo(() => {
    if (!billingData) return null;
    const allUnbilledItems = billingData.items.filter(
      (item) => item.paymentStatus !== "paid",
    );
    const correctedTotal = allUnbilledItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    const originalTotal = billingData.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    const diff = Math.abs(originalTotal - correctedTotal);
    if (diff > 0.01 && diff / (originalTotal || 1) > 0.1) {
      return `Bill total changed by ${formatRWF(diff)} (${Math.round((diff / (originalTotal || 1)) * 100)}%). Please review all changes.`;
    }
    return null;
  }, [billingData]);

  // Per-department payment allocation + note requirement (mirrors the backend
  // rule: note required when a department has exemptions or its payment does
  // not cover the full patient payable). Edits are independent so the note
  // requirement reflects the actual payment, not a carried-forward reference.
  const billingAllocations = useMemo(() => {
    if (!billingData) return [];
    return computeDepartmentBillAllocations(
      selectedItems,
      billingData.amountPaid || 0,
      (item) =>
        getCoveragePercentageForBillingItem(item, activeVisitInsurances),
    );
  }, [billingData, selectedItems, activeVisitInsurances]);

  // Note-required detection must match the backend's billing scope. Non-edit
  // billing is per active department; edit mode re-projects the WHOLE visit and
  // books a single note across all departments, so the note requirement must
  // consider every department — otherwise a hidden outstanding/exemption in a
  // non-active department lets the user submit without the note the backend
  // demands (rejection).
  const noteScopeItems = isEditMode
    ? (billingData?.items.filter((item) => item.paymentStatus !== "paid") ?? [])
    : selectedItems;
  const noteRequiredBillingAllocations = useMemo(() => {
    if (!billingData) return [];
    return computeDepartmentBillAllocations(
      noteScopeItems,
      billingData.amountPaid || 0,
      (item) =>
        getCoveragePercentageForBillingItem(item, activeVisitInsurances),
    );
  }, [billingData, noteScopeItems, activeVisitInsurances]);
  const confirmNoteRequired = noteRequiredBillingAllocations.some(
    (allocation) => allocation.noteRequired,
  );
  const missingRequiredNoteDepartmentId = useMemo(
    () =>
      noteRequiredBillingAllocations.find(
        (allocation) =>
          allocation.noteRequired &&
          !billingNotesByDepartment[allocation.visitDepartmentId]?.trim(),
      )?.visitDepartmentId ?? null,
    [noteRequiredBillingAllocations, billingNotesByDepartment],
  );


  // Get all service names from top-level visit departments
  const allServiceNames = useMemo(
    () =>
      topLevelBillingDepartments.map(
        (dept) => dept.department?.name || "General",
      ) || [],
    [topLevelBillingDepartments],
  );

  const topLevelDepartmentOptions = useMemo(() => {
    return topLevelBillingDepartments.map((dept) => {
      const name = dept.department?.name || "General";
      const isBilled = billedDepartmentNames.has(name);
      return {
        id: String(dept.id),
        name,
        isBilled,
        status: dept.status,
        billingStatus: dept.billing?.status || (isBilled ? "BILLED" : undefined),
      };
    });
  }, [topLevelBillingDepartments, billedDepartmentNames]);

  const serviceDepartmentIds = useMemo(
    () => {
      const map: Record<string, string> = {};
      for (const dept of visit?.departments || []) {
        const name = dept.department?.name || "General";
        map[name] = dept.id;
      }
      return map;
    },
    [visit?.departments],
  );

  // Show confirmation dialog instead of deleting immediately.
  const handleRemoveDepartment = useCallback(
    (visitDepartmentId: string) => {
      setDepartmentPendingRemoval(visitDepartmentId);
    },
    [],
  );

  // Actually perform the deletion after confirmation.
  const confirmRemoveDepartment = useCallback(
    async (visitDepartmentId: string) => {
      hasLocalEditsRef.current = true;
      setRemovingDepartment(true);
      try {
        const result = await removeVisitDepartment(visitDepartmentId);
        if (result?.status === "SUCCESS") {
          await refetchVisit();
          setBillingRemapNonce((nonce) => nonce + 1);
          toast.success("Department removed from visit");
        } else {
          toast.error(result?.message || "Failed to remove department");
        }
      } catch (err) {
        console.error("Remove department error:", err);
        toast.error("Failed to remove department");
      } finally {
        setRemovingDepartment(false);
        setDepartmentPendingRemoval(null);
      }
    },
    [removeVisitDepartment, refetchVisit],
  );

  const handleCancelDepartment = useCallback(
    (visitDepartmentId: string) => {
      setDepartmentPendingCancellation(visitDepartmentId);
    },
    [],
  );

  const confirmCancelDepartment = useCallback(
    async (visitDepartmentId: string) => {
      hasLocalEditsRef.current = true;
      setCancellingDepartment(true);
      try {
        const result = await updateDepartmentStatus(
          visitDepartmentId,
          "CANCELLED",
        );
        if (result?.status === "SUCCESS") {
          await refetchVisit();
          setBillingRemapNonce((nonce) => nonce + 1);
          toast.success("Department cancelled successfully");
        } else {
          toast.error(result?.message || "Failed to cancel department");
        }
      } catch (err) {
        console.error("Cancel department error:", err);
        toast.error("Failed to cancel department");
      } finally {
        setCancellingDepartment(false);
        setDepartmentPendingCancellation(null);
      }
    },
    [updateDepartmentStatus, refetchVisit],
  );

  const departmentPendingCancellationName = useMemo(() => {
    if (!departmentPendingCancellation || !visit) return '';
    const dept = visit.departments?.find((d) => d.id === departmentPendingCancellation);
    return dept?.department?.name || 'this department';
  }, [departmentPendingCancellation, visit]);

  // Compute dependency warnings for the department pending removal.
  const removalWarnings = useMemo(() => {
    if (!departmentPendingRemoval || !visit) return [];
    const dept = visit.departments?.find((d) => d.id === departmentPendingRemoval);
    if (!dept) return [];
    const warnings: string[] = [];
    const productCount = dept.products?.length ?? 0;
    if (productCount > 0) {
      warnings.push(`${productCount} product${productCount === 1 ? '' : 's'} will be removed`);
    }
    const diagnosisCount = dept.diagnostics?.length ?? 0;
    if (diagnosisCount > 0) {
      warnings.push(`${diagnosisCount} diagnosis${diagnosisCount === 1 ? '' : 'es'} will be removed`);
    }
    const medicationCount = dept.medications?.length ?? 0;
    if (medicationCount > 0) {
      warnings.push(`${medicationCount} medication${medicationCount === 1 ? '' : 's'} will be removed`);
    }
    const noteCount = dept.notes?.totalNotes ?? 0;
    if (noteCount > 0) {
      warnings.push(`${noteCount} note${noteCount === 1 ? '' : 's'} will be removed`);
    }
    if (dept.preInstructions?.length) {
      warnings.push(`${dept.preInstructions.length} pre-instruction${dept.preInstructions.length === 1 ? '' : 's'} will be removed`);
    }
    return warnings;
  }, [departmentPendingRemoval, visit]);

  const departmentPendingRemovalName = useMemo(() => {
    if (!departmentPendingRemoval || !visit) return '';
    const dept = visit.departments?.find((d) => d.id === departmentPendingRemoval);
    return dept?.department?.name || 'this department';
  }, [departmentPendingRemoval, visit]);


  const unbilledServiceNames = useMemo(
    () =>
      billingData
        ? Array.from(
            new Set(
              billingData.items
                .filter((item) => item.paymentStatus !== "paid")
                .map((item) => item.departmentName || "General"),
            ),
          )
        : [],
    [billingData?.items],
  );

  const currentBillingDepartmentId = activeVisitDepartment?.id;

  // Fetch ALL of the visit's notes (visitDepartmentId = null) so the unread
  // gate matches the backend's whole-visit rule: billing operations are blocked
  // while the acting user has any unread note on any non-CANCELLED department.
  // The floating panel still shows only the notes dedicated to the department
  // currently being billed; a banner points the user at other departments that
  // hold unread notes so they never hit an invisible block.
  const {
    notes: visitDepartmentNotes,
    refetch: refetchNotes,
  } = useVisitDepartmentNotes(visitId, null);

  // Dedicated real-time floating notifications (bottom-right)
  const [liveToasts, setLiveToasts] = useState<LiveToastItem[]>([]);
  const [dismissedPersistentIds, setDismissedPersistentIds] = useState<Set<string>>(new Set());

  const addLiveToast = useCallback((toastItem: Omit<LiveToastItem, "id"> & { id?: string }) => {
    const id = toastItem.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setLiveToasts((prev) => {
      const filtered = prev.filter((t) => t.id !== id);
      return [...filtered, { ...toastItem, id }];
    });

    if (!toastItem.persistent) {
      setTimeout(() => {
        setLiveToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6000);
    }
  }, []);

  const handleDismissLiveToast = useCallback((id: string) => {
    setLiveToasts((prev) => prev.filter((t) => t.id !== id));
    setDismissedPersistentIds((prev) => new Set(prev).add(id));
  }, []);

  // Real-time presence and SSE handling for billing
  const { otherViewers, updateActivity } = useVisitLiveness(visitId, {
    onSseEvent: (detail) => {
      if (detail.visitId !== visitId) return;

      const isSelfEvent = Boolean(
        detail.actorId && doctor?.id && String(detail.actorId) === String(doctor.id)
      );

      if (detail.type === "VISIT_NOTE_ADDED") {
        if (!isSelfEvent) {
          const typeLabel = detail.metadata?.noteType
            ? `${String(detail.metadata.noteType).toLowerCase()} `
            : "";
          const actor = detail.actorName ? ` by ${detail.actorName}` : "";
          addLiveToast({
            id: `note-added-${detail.metadata?.noteId || detail.eventId || Date.now()}`,
            variant: "note",
            title: "New Note Added",
            message: `New ${typeLabel}note added${actor}.`,
          });
          playNoteNotificationSound();
        }
        void refetchNotes();
        void refetchVisit();
      } else if (detail.type === "VISIT_PRODUCT_CHANGED") {
        if (!isSelfEvent) {
          const prodName = detail.metadata?.productName || detail.metadata?.name;
          const actor = detail.actorName ? ` by ${detail.actorName}` : "";
          addLiveToast({
            id: `prod-added-${detail.eventId || Date.now()}`,
            variant: "product",
            title: "Product Added",
            message: prodName ? `${prodName} added${actor}.` : `Products updated${actor}.`,
          });
        }
        void refetchVisit();
        void refetchBill();
      } else if (detail.type === "VISIT_DEPARTMENT_STATE_CHANGED") {
        const deptStatus = String(detail.departmentStatus || "").toUpperCase();
        const actor = detail.actorName ? ` by ${detail.actorName}` : "";
        if (!isSelfEvent && deptStatus === "FINALISED") {
          addLiveToast({
            variant: "finalised",
            title: "Department Finalised",
            message: `Department finalised${actor}.`,
          });
        }
        void refetchVisit();
        void refetchBill();
      } else if (
        detail.type === "VISIT_DISCHARGED" ||
        detail.type === "VISIT_CANCELLED" ||
        detail.type === "VISIT_REOPENED"
      ) {
        if (!isSelfEvent && detail.type === "VISIT_DISCHARGED") {
          const actor = detail.actorName ? ` by ${detail.actorName}` : "";
          addLiveToast({
            variant: "finalised",
            title: "Visit Finalised",
            message: `This visit has been finalised${actor}.`,
          });
        }
        void refetchVisit();
        void refetchBill();
      }
    },
  });

  // Merge live transient notifications with active persistent state toasts (presence)
  const allLiveToasts = useMemo(() => {
    const list: LiveToastItem[] = [...liveToasts];

    // Presence: Colleague / clinician viewers
    if (otherViewers && otherViewers.length > 0 && !dismissedPersistentIds.has("presence-others")) {
      list.push({
        id: "presence-others",
        title: "Colleague Viewing",
        message: `${otherViewers.map((v) => v.name).join(", ")} is currently viewing this visit.`,
        variant: "presence",
        persistent: true,
      });
    }

    return list;
  }, [liveToasts, otherViewers, dismissedPersistentIds]);

  // Sync real-time activity for billing (WhatsApp-style presence)
  useEffect(() => {
    if (showAddProductModal || addingBillingItem) {
      updateActivity("searching_products");
    } else {
      updateActivity("in_billing");
    }
  }, [showAddProductModal, addingBillingItem, updateActivity]);

  const noteDepartments = useMemo(
    () =>
      flattenVisitDepartmentsForBilling(visit?.departments || []).map(
        (department) => ({
          id: String(department.id),
          name: department.department?.name || "Department",
          status: department.status,
          completedAt: department.completedAt,
          updatedAt: department.updatedAt,
          createdAt: department.createdAt,
          department: department.department,
        }),
      ),
    [visit?.departments],
  );

  // CANCELLED departments are excluded from the unread gate on the backend.
  const cancelledVisitDepartmentIds = useMemo(
    () =>
      new Set(
        noteDepartments
          .filter((dept) => dept?.status === "CANCELLED")
          .map((dept) => String(dept.id)),
      ),
    [noteDepartments],
  );

  // Show readable billing and public notes from every visit department so
  // unread notes are visible even when they belong to a different department.
  const billingVisibleNotes = filterNotesByDisplayTypes(
    visitDepartmentNotes || [],
    ["PUBLIC", "BILLING"],
  );

  const userRoles = (doctor?.roles as string[]) || [];
  const currentUserId = doctor?.id ? String(doctor.id) : undefined;

  const isNoteUnread = useCallback(
    (note: any) => {
      const deptId = String(note?.visitDepartmentId || "");
      const dept = noteDepartments.find((d) => d.id === deptId);
      return isNoteUnreadForUser(note, userRoles, currentUserId, dept);
    },
    [noteDepartments, userRoles, currentUserId]
  );

  // Whole-visit unread gate — mirrors the backend's countUnreadNotesForVisit
  // (any note type, any non-CANCELLED department, not self-created). This is
  // what actually blocks bill/edit/payment/invoice on the backend, so the UI
  // gates on exactly the same set.
  const unreadBillingNotesCount = (visitDepartmentNotes || []).filter(
    (note: any) =>
      isNoteUnread(note) &&
      !cancelledVisitDepartmentIds.has(String(note?.visitDepartmentId || "")),
  ).length;

  // Identify unread notes on other departments so the whole-visit billing gate
  // can point the user to the notes panel above.
  const unreadNotesOnOtherDepartments = useMemo(() => {
    const activeId = String(currentBillingDepartmentId || "");
    const counts = new Map<string, { name: string; count: number }>();
    for (const note of visitDepartmentNotes || []) {
      if (!isNoteUnread(note)) continue;
      const deptId = String(note?.visitDepartmentId || "");
      if (!deptId || deptId === activeId) continue;
      if (cancelledVisitDepartmentIds.has(deptId)) continue;
      const dept = noteDepartments.find((d) => d.id === deptId);
      const name = dept?.department?.name || dept?.name || "another department";
      const entry = counts.get(deptId) || { name, count: 0 };
      entry.count++;
      counts.set(deptId, entry);
    }
    return Array.from(counts.values());
  }, [
    visitDepartmentNotes,
    currentBillingDepartmentId,
    cancelledVisitDepartmentIds,
    noteDepartments,
    isNoteUnread,
  ]);

  const isUnderConsultation = visit ? isVisitStillUnderConsultation(visit) : false;

  const hasUnbilledItems = (visitData: Visit | undefined) => {
    if (!visitData) return false;
    if (visitProductsFullySettled(visitData)) return false;
    return visitHasUnbilledProducts(visitData);
  };

  const hasNoBillables = (visitData: Visit | undefined) => {
    if (!visitData) return true;
    return !visitHasBillableProducts(visitData);
  };

  const hasIncompleteDepartments = (visitData: Visit | undefined) => {
    if (!visitData) return false;
    return flattenVisitDepartmentsForBilling(visitData.departments || []).some(
      (dept) => dept.status !== "COMPLETED",
    );
  };

  const isTerminalVisit =
    visit?.status === "COMPLETED" ||
    visit?.status === "FINALISED";

  const canDischargeVisit = Boolean(
    visit &&
    visit.status !== "COMPLETED" &&
    visit.status !== "CANCELLED" &&
    !hasIncompleteDepartments(visit) &&
    (!hasUnbilledItems(visit) || hasNoBillables(visit)),
  );

  // Pending (CREATED/IN_PROGRESS) visits that are already billed and fully
  // settled can be completed directly. The button shows next to Edit billing.
  const canCompleteVisit = Boolean(
    visit &&
    !isEditMode &&
    existingVisitBilling &&
    (visit.status === "CREATED" || visit.status === "IN_PROGRESS") &&
    !hasIncompleteDepartments(visit) &&
    (!hasUnbilledItems(visit) || hasNoBillables(visit)),
  );

  const { dischargeVisit, loading: dischargingVisit } = useDischargeVisit();
  const { sendBackVisit, loading: sendingBackVisit } = useSendBackVisit();
  const { sendVisitToNext, loading: sendingVisitToNext } = useSendVisitToNext();
  const [sendingBackWithNote, setSendingBackWithNote] = useState(false);

  const handleSendBackVisit = async (reasonText?: string) => {
    if (!visitId) return;
    const trimmedReason = (reasonText || "").trim() || "Returned from Billing";

    const fromDeptId = String(
      activeVisitDepartment?.id ||
      (visit?.departments || []).find((d) => d.status === "BILLING")?.id ||
      (visit?.departments || [])[0]?.id ||
      ""
    );
    if (!fromDeptId) {
      toast.error("Could not determine current department to send back from.");
      return;
    }

    // Attach note to consultation department so clinicians are notified
    const consultationDept = (visit?.departments || []).find((d) => {
      const kind = String(d.department?.kind || "").toUpperCase();
      const name = String(d.department?.name || "").toUpperCase();
      return kind === "CONSULTATION" || name.includes("CONSULT") || name.includes("DOCTOR");
    }) || activeVisitDepartment || (visit?.departments || [])[0];

    const targetDeptId = String(consultationDept?.id || fromDeptId);

    setSendingBackWithNote(true);
    try {
      // 1. Add dedicated CONSULTATION note to notify clinician
      const noteResult = await addVisitDepartmentNote(
        targetDeptId,
        `Return reason: ${trimmedReason}`,
        "CONSULTATION",
      );
      if (noteResult && (noteResult as any).status === "ERROR") {
        toast.error((noteResult as any).message || "Failed to record consultation note");
        return;
      }

      // 2. Perform visit send back
      const result = await sendBackVisit({
        visitId,
        fromDepartmentId: fromDeptId,
        targetDepartmentId: targetDeptId,
        note: trimmedReason,
      });

      if (result.status === "SUCCESS") {
        toast.success("Patient successfully returned to doctor with consultation note");
        setPostBillingActionOpen(false);
        await refetchVisit();
        await refetchBill();
        await refetchNotes();
      } else {
        toast.error(result.message || "Failed to return patient to doctor");
      }
    } catch (err: any) {
      console.error("Send back error:", err);
      toast.error(err?.message || "Failed to return patient to doctor");
    } finally {
      setSendingBackWithNote(false);
    }
  };

  const handleDischargePatient = async () => {
    if (!visitId) return;
    try {
      const result = await dischargeVisit({
        visitId,
        departmentId: activeVisitDepartment?.id ? String(activeVisitDepartment.id) : undefined,
      });
      if (result.status === "SUCCESS") {
        toast.success("Patient successfully discharged");
        await refetchVisit();
        await refetchBill();
        setDischargeConfirmOpen(false);
        setPostBillingActionOpen(false);
      } else {
        toast.error(result.message || "Failed to discharge patient");
      }
    } catch (err) {
      console.error("Discharge error:", err);
      toast.error("Failed to discharge patient");
    }
  };

  const [completeVisitConfirmOpen, setCompleteVisitConfirmOpen] =
    useState(false);
  const [invoiceCompletionPromptOpen, setInvoiceCompletionPromptOpen] =
    useState(false);

  const handleCompleteVisit = async () => {
    if (!visitId) return;
    try {
      const result = await dischargeVisit({
        visitId,
        departmentId: activeVisitDepartment?.id ? String(activeVisitDepartment.id) : undefined,
      });
      if (result?.status === "SUCCESS") {
        toast.success("Visit discharged successfully");
        await refetchVisit();
        await refetchBill();
      } else {
        // Fallback to legacy completeVisit if dischargeVisit returned error
        const legacyResult = await completeVisit(visitId);
        if (legacyResult?.status === "SUCCESS") {
          toast.success("Visit completed successfully");
          await refetchVisit();
          await refetchBill();
        } else {
          toast.error(
            result?.message || legacyResult?.message || "Failed to complete visit. Please try again.",
          );
        }
      }
    } catch (err) {
      console.error("Complete visit error:", err);
      toast.error("Failed to complete visit. Please try again.");
    }
  };

  const invoiceBlockedUntilComplete = Boolean(
    existingVisitBilling &&
      !activeDeptHasUnbilled &&
      activeVisitDepartment &&
      !["COMPLETED", "FINALISED", "CANCELLED"].includes(
        String(activeVisitDepartment.status || "").toUpperCase(),
      ),
  );

  const handleInvoiceBlockedClick = () => {
    setInvoiceCompletionPromptOpen(true);
  };

  const completeDepartmentAndPrintInvoice = async () => {
    if (!activeVisitDepartment?.id) return;
    setInvoiceCompletionPromptOpen(false);
    const result = await updateDepartmentStatus(
      String(activeVisitDepartment.id),
      "COMPLETED",
    );
    if (result?.status !== "SUCCESS") {
      toast.error(result?.message || "Failed to complete the department.");
      return;
    }
    await refetchVisit();
    await refetchBill();
    await handlePrintBillingInvoice();
  };

  const canDischargePatient = useMemo(() => {
    if (!visit) return false;
    return !hasOtherActiveOrUnbilledDepartments(visit, activeVisitDepartment?.id);
  }, [visit, activeVisitDepartment?.id]);

  const nextDestination = useMemo<NextDestinationInfo>(() => {
    if (!visit)
      return {
        type: "REFERRING_DOCTOR",
        label: "Bill & Return to Service",
        hasUncompletedChild: false,
      };
    return resolveNextDestination(visit, activeVisitDepartment?.id);
  }, [visit, activeVisitDepartment?.id]);

  const {
    handleDownloadInvoice,
    handlePreviewBilling,
    handleGenerateBill,
    handlePrintBillingInvoice,
    handleAddInsuranceToVisit,
    handleRemoveInsuranceFromVisit,
    handleAddProduct,
    handleDischargeVisit,
    dischargeConfirmOpen,
    setDischargeConfirmOpen,
    postBillingActionOpen,
    setPostBillingActionOpen,
  } = useBillingPageActions({
    visitId,
    visit,
    billingData,
    existingVisitBilling,
    existingBillingTotals,
    displayTotals,
    selectedItems: completionItems,
    billingNotesByDepartment,
    editModeSnapshot,
    activeVisitInsurances,
    activeVisitDepartment,
    topLevelBillingDepartments,
    activeService,
    canDischargeVisit,
    unreadBillingNotesCount,
    creatingBill,
    editingBill,
    isEditingBill: isEditMode,
    ENABLE_DISCHARGE,
    previewDepartmentId,
    doctor,
    hasUnbilledProducts: hasRemainingToBill,
    createBill,
    editBill,
    generateInvoice,
    startBillEditing,
    completeBillEditing,
    cancelBillEditing,
    updateDepartmentStatus,
    completeVisit,
    linkVisitInsurances,
    unlinkVisitInsurances,
    addProduct,
    refetchVisit,
    refetchBill,
    setBillingData,
    setActiveVisitInsuranceIds,
    setBillingRemapNonce,
    setIsEditingBill,
    setEditModeSnapshot,
    setConfirmSheetMode,
    setBillJustCreated,
    setPreviewOpen,
    setPreviewDepartmentId,
    setPreviewStartedAt,
    setShowAddProductModal,
    setAddingBillingItem,
    setActiveService,
    hasLocalEditsRef,
  });


  const prevEditModeRef = useRef(isEditMode);
  useEffect(() => {
    if (!topLevelDepartmentOptions.length) {
      if (!activeService && billingData?.items?.length) {
        setActiveService(billingData.items[0].departmentName || "General");
      }
      return;
    }
    const editModeJustChanged = prevEditModeRef.current !== isEditMode;
    prevEditModeRef.current = isEditMode;

    const firstUnbilled = topLevelDepartmentOptions.find((d) => !d.isBilled)?.name;
    const defaultTarget = isEditMode
      ? (topLevelDepartmentOptions[0]?.name || "General")
      : (firstUnbilled || topLevelDepartmentOptions[0]?.name || "General");

    setActiveService((prev) => {
      if (!prev || editModeJustChanged || !topLevelDepartmentOptions.some((d) => d.name === prev)) {
        return defaultTarget;
      }
      return prev;
    });
  }, [topLevelDepartmentOptions, isEditMode, billingData, setActiveService]);

  useEffect(() => {
    if (!autoPrint || didAutoPrint || !existingVisitBilling || !billingData)
      return;
    setDidAutoPrint(true);
    // Small delay ensures print window content is ready after query hydration.
    const timer = setTimeout(() => {
      void handlePrintBillingInvoice();
    }, 150);

    return () => clearTimeout(timer);
  }, [autoPrint, didAutoPrint, existingVisitBilling, billingData]);

  // ── Keyboard shortcuts ──────────────────────────────────────────────
  useKeyboardShortcuts(
    useMemo(
      () => ({
        // Ctrl+S / Cmd+S → open save/complete confirmation
        "ctrl+s": () => {
          if (billingData?.items.length) {
            setConfirmSheetMode(isEditMode ? "edit" : "complete");
            setShowCompleteBillConfirm(true);
          }
        },
        // Ctrl+P / Cmd+P → print invoice
        "ctrl+p": () => {
          void handlePrintBillingInvoice();
        },
      }),
      [billingData, isEditMode, setConfirmSheetMode, setShowCompleteBillConfirm, handlePrintBillingInvoice],
    ),
  );

  const hasExemptions = billingData?.items.some(
    (item) => item.exempted || item.exemptionType === "full" || item.exemptionType === "patient-share",
  ) ?? false;

  const combinedError = error || billingQueryError;
  if (combinedError) {
    const message =
      (typeof combinedError === "string" ? combinedError : null)
      || (combinedError as any)?.message
      || "An unexpected error occurred";
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-2">
        <p className="text-destructive">Failed to load billing data.</p>
        <p className="text-sm text-muted-foreground">{message}</p>
        <button
          onClick={() => { refetchVisit(); refetchBill(); }}
          className="mt-2 px-4 py-1 text-sm border rounded hover:bg-muted"
        >
          Retry
        </button>
      </div>
    );
  }

  // Show skeleton while loading OR while visit/billingData haven't arrived yet.
  // This prevents the transient "Visit not found" flash on page refresh.
  if (loading || !visit || !billingData) {
    return <PageLoading variant="billing" />;
  }

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <Header doctor={doctor} />

      <div className="flex-shrink-0 px-3 sm:px-6 pt-2 pb-0.5 bg-background z-30 flex justify-center">
        <ConsultationPatientHeaderStrip
            patient={visit.patient}
            patientLabel={billingData.patientName}
            ageGenderSummary={`${billingData.patientAge}y, ${billingData.gender || "—"}`}
            activeInsuranceAcronym={activeInsuranceAcronym}
            visitInsurances={activeVisitInsurances}
            departmentName={activeVisitDepartment?.department?.name}
            departments={topLevelDepartmentOptions}
            activeDepartmentName={activeService}
            onSelectDepartment={setActiveService}
            patientInsurances={patientInsurances}
            activeInsuranceIds={visitInsuranceIds}
            billedInsuranceIds={billedInsuranceIds}
            onToggleInsurance={async (id, active) => {
              if (active) {
                await handleAddInsuranceToVisit(id);
              } else {
                await handleRemoveInsuranceFromVisit(id);
              }
            }}
            onAddInsurance={handleAddPatientInsurance}
            onEditInsurance={handleEditPatientInsurance}
            onDeleteInsurance={setPatientInsurancePendingRemoval}
            onAddDepartment={() => setAddDepartmentModalOpen(true)}
            insuranceReadOnly={effectiveIsAlreadyBilled && !isEditMode}
            addingVisitInsurance={addingVisitInsurance}
            visitId={visit.id || visitId || undefined}
            actions={
              <TooltipProvider delayDuration={2000}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setShowAddProductModal(true)}
                      disabled={
                        isUnderConsultation ||
                        unreadBillingNotesCount > 0 ||
                        !(isEditMode ? canEditBilling : canBill && activeDepartmentCanAcceptProducts)
                      }
                      aria-label="Add product to bill"
                      className="inline-flex items-center justify-center h-7 w-7 rounded-lg border border-border/60 bg-background text-foreground hover:bg-muted disabled:opacity-50 disabled:hover:bg-background transition-colors shrink-0 shadow-xs cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Pill className="h-4 w-4 text-primary shrink-0" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {isUnderConsultation
                      ? "Visit is under consultation"
                      : unreadBillingNotesCount > 0
                        ? "Please read unread notes first"
                        : "Add product to bill"}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            }
            notes={billingVisibleNotes}
            allowedDisplayTypes={["PUBLIC", "BILLING"]}
            noteTypes={["BILLING", "PUBLIC"]}
            unreadNotesCount={unreadBillingNotesCount}
            notesTitle="Billing Notes"
            firstVisitDepartmentId={String(currentBillingDepartmentId || "")}
            noteDepartments={noteDepartments}
            isTerminalVisit={isTerminalVisit}
            onAddNote={async (noteType, content, requestedDepartmentId) => {
              const targetDepartmentId = String(
                requestedDepartmentId || currentBillingDepartmentId || "",
              );
              if (!noteDepartments.some((dept) => dept.id === targetDepartmentId)) {
                throw new Error("No department selected for billing note");
              }
              const result = await addVisitDepartmentNote(
                targetDepartmentId,
                content,
                noteType,
              );
              if (result?.status !== "SUCCESS") {
                throw new Error(result?.message || "Failed to add note");
              }
              await refetchNotes();
              await refetchVisit();
            }}
            onMarkNotesViewed={async (noteId, departmentId) => {
              if (noteId) {
                const result = await markNoteViewed(noteId);
                if (result?.status !== "SUCCESS") {
                  throw new Error(result?.message || "Failed to mark note as read");
                }
              } else {
                const targetDepartmentId = String(
                  departmentId || currentBillingDepartmentId || "",
                );
                if (!targetDepartmentId) {
                  throw new Error("No department selected for marking notes as read");
                }
                const result = await markNotesViewed(targetDepartmentId);
                if (result?.status !== "SUCCESS") {
                  throw new Error(result?.message || "Failed to mark notes as read");
                }
              }
              await refetchNotes();
              await refetchVisit();
            }}
          />
      </div>

      <div className="flex-1 flex flex-col min-h-0">
        {isUnderConsultation && (
          <div className="flex items-center gap-2 px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-800 dark:text-amber-300">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Under Consultation:</strong> This visit is currently active in consultation and has not been sent to billing yet. Items cannot be billed until consultation is completed or sent to billing.
            </span>
          </div>
        )}
        {unreadNotesOnOtherDepartments.length > 0 && (
          <div className="flex items-center gap-2 px-4 py-2 bg-destructive/10 border-b border-border text-xs text-destructive">
            <span>
              Billing is blocked by unread notes in{" "}
              {unreadNotesOnOtherDepartments
                .map(
                  (dept) =>
                    `${dept.name} (${dept.count} unread)`,
                )
                .join(", ")}
              . Open Visit Notes above and mark them as read.
            </span>
          </div>
        )}
        <BillingItemsWorkspace
          activeService={activeService}
          allServiceNames={allServiceNames}
          items={itemsToDisplay}
          editMode={isEditMode}
          canAddItems={
            // New products are incremental billing items. They can be added to
            // an active department even when earlier products were billed.
            !isUnderConsultation &&
            unreadBillingNotesCount === 0 &&
            (isEditMode
              ? canEditBilling
              : canBill && activeDepartmentCanAcceptProducts)
          }
          quantityUpdating={updatingQuantity}
          canEdit={
          // Paid rows remain locked by BillingItemRow; this enables removal
          // and adjustment of newly added unbilled rows after prior billing.
          !isUnderConsultation &&
          unreadBillingNotesCount === 0 &&
          (isEditMode ? canEditBillingItems && canEditBilling : canBill && activeDeptHasUnbilled)
          }
          visitInsuranceOptions={visitInsuranceOptions}
          onServiceChange={setActiveService}
          onAddItem={() => setShowAddProductModal(true)}
          onItemChange={trackLocalEdit}
          onItemRemove={(id) => { hasLocalEditsRef.current = true; handleItemRemove(id, isEditMode); }}
          onQuantityChange={(item, qty) => {
            hasLocalEditsRef.current = true;
            handleQuantityChange(item, qty, isEditMode);
          }}
          serviceDepartmentIds={serviceDepartmentIds}
          departments={visit?.departments || []}
          currentUserId={doctor?.id ? String(doctor.id) : undefined}
          userRoles={(doctor?.roles as string[]) || []}
          allItems={billingData?.items || []}
          billedDepartmentNames={billedDepartmentNames}
          onCancelDepartment={handleCancelDepartment}
          onRemoveDepartment={handleRemoveDepartment}
          editedItemChanges={editedItemChanges}
        />

        {showBillingDock && (
          <BillingStickySummary
            totals={displayTotals}
            amountPaid={billingData.amountPaid || 0}
            activeService={activeService}
            selectedCount={
              itemsToDisplay.filter((item) => item.paymentStatus !== "paid")
                .length
            }
            existingVisitBilling={isEditMode ? null : existingVisitBilling}
            canEditBilling={canEditBilling}
            hasRemainingToBill={!isUnderConsultation && activeDeptHasUnbilled}
            creatingBill={creatingBill || editingBill}
            generatingInvoice={generatingInvoice}
            isEditingBill={isEditMode}
            hasEditChanges={hasEditChanges}
            hasUnreadNotes={unreadBillingNotesCount > 0}
            loadingEditBilling={loadingEditBilling}
            loadingDoneEditing={loadingDoneEditing}
            cannotCancelEdit={hasUnbilledInEditMode}
            cannotCancelEditReason="Cannot cancel edit mode with unbilled items. Please complete the edit or remove added items first."
            // Outstanding is total - paid (authoritative) — the backend's
            // reported outstandingAmount can lag a full payment and otherwise
            // keep showing the Collect payment button after the bill is settled.
            onCompleteBill={() => {
              if (isUnderConsultation) {
                toast.warn(
                  "This visit is still under consultation and cannot be billed yet.",
                );
                return;
              }
              if (unreadBillingNotesCount > 0) {
                toast.warn(
                  "Please view the notes first before completing the bill.",
                );
                return;
              }
              // In edit mode open confirm with edit flow, else normal complete.
              setConfirmSheetMode(isEditMode ? "edit" : "complete");
              // Prefill amountPaid before opening so the note-required check
              // inside the sheet reflects the actual intended payment, not 0.
              handleAmountPaidChange(
                isEditMode
                  ? visitConfirmTotals.totalAmount
                  : confirmTotals.totalAmount,
              );
              setShowCompleteBillConfirm(true);
            }}
            onPreview={() => void handlePreviewBilling()}
            onPrint={() => void handlePrintBillingInvoice()}
            onPrintInvoice={handleDownloadInvoice}
            invoiceBlockedUntilComplete={hasRemainingToBill}
            onInvoiceBlockedClick={() =>
              toast.info("Bill all unbilled products before printing an invoice.")
            }
            canCompleteVisit={canCompleteVisit}
            canDischarge={canDischargePatient}
            completingVisit={dischargingVisit || completingVisit}
            onCompleteVisit={() => {
              if (unreadBillingNotesCount > 0) {
                toast.warn("Please view the notes first before completing this visit.");
                return;
              }
              setCompleteVisitConfirmOpen(true);
            }}
            onSendBack={async (reasonText: string) => {
              if (unreadBillingNotesCount > 0) {
                toast.warn("Please view the notes first before routing.");
                return;
              }
              await handleSendBackVisit(reasonText);
            }}
            sendingBack={sendingBackVisit}
            onEditBilling={async () => {
              if (unreadBillingNotesCount > 0) {
                toast.warn("Please view the notes first before continuing.");
                return;
              }
              if (!activeVisitDepartment?.id || loadingEditBilling) return;
              setLoadingEditBilling(true);
              try {
                // Persist DEPARTMENT_EDITING status on the backend so the mode
                // survives page refreshes. Only COMPLETED/FINALISED departments
                // can enter DEPARTMENT_EDITING — the backend enforces this.
                const result = await startBillEditing(activeVisitDepartment.id);
                if (result.status !== "SUCCESS") {
                  toast.error(result.message || "Failed to enter billing edit mode");
                  return;
                }
                setIsEditingBill(true);
                hasLocalEditsRef.current = false;
                const editMapped = mapVisitToBillingData(visit, {
                  existingVisitBilling,
                  editMode: true,
                });
                setBillingData(editMapped);
                // Baseline snapshot must reflect the previous bill's items, so newly added products are detected as added
                const baselineItems = existingVisitBilling
                  ? (editMapped?.items ?? []).filter((item) =>
                      isVisitDepartmentProductBilled(existingVisitBilling, item.id),
                    )
                  : (editMapped?.items ?? []);
                setEditModeSnapshot(bakeSnapshotItems(baselineItems));
                // Refetch so dept.status becomes DEPARTMENT_EDITING and the
                // derived isEditMode picks it up even without local state.
                await refetchVisit();
              } finally {
                setLoadingEditBilling(false);
              }
            }}
            onDoneEditing={async () => {
              if (loadingDoneEditing) return;
              if (hasUnbilledInEditMode) {
                toast.error(
                  "Cannot cancel edit mode with unbilled items. Please complete the edit or remove added items first.",
                );
                return;
              }
              setLoadingDoneEditing(true);
              try {
                // Exit DEPARTMENT_EDITING mode on the backend for the active department
                if (activeVisitDepartment?.id) {
                  // Collect product IDs that were added directly in billing edit mode,
                  // protecting consultation/clinical additions from cancellation
                  const addedIds = billingData.items
                    .filter(
                      (item) =>
                        item.isNewInEditMode &&
                        !editModeSnapshot?.some((s) => s.id === item.id),
                    )
                    .map((item) => item.productId)
                    .filter((id): id is string => Boolean(id && !id.startsWith("temp-")));
                  try {
                    const result = await cancelBillEditing(activeVisitDepartment.id, addedIds);
                    if (result.status !== "SUCCESS") {
                      toast.error(result.message || "Could not cancel billing edit mode");
                      return;
                    }
                  } catch (err) {
                    console.error("Failed to cancel bill editing mode:", err);
                    toast.error("Could not cancel billing edit mode. Please try again.");
                    return;
                  }
                }
                setIsEditingBill(false);
                hasLocalEditsRef.current = false;
                setEditModeSnapshot(null);
                setConfirmSheetMode("complete");
                // Refetch so items revert back to their billed/paid state
                await refetchVisit();
                await refetchBill();
                toast.info("Edit mode cancelled");
              } finally {
                setLoadingDoneEditing(false);
              }
            }}
          />
        )}
      </div>

      <AddPatientInsuranceModal
        open={showAddInsuranceModal}
        onOpenChange={(open) => {
          setShowAddInsuranceModal(open);
          if (!open) setEditingPatientInsurance(null);
        }}
        patientId={visit.patient.id}
        patientDateOfBirth={visit.patient.dateOfBirth}
        patientInsurances={patientInsurances}
        editingInsurance={editingPatientInsurance}
        onSuccess={async () => {
          const result = await refetchVisit();
          if (result.error) throw result.error;
        }}
        context="billing"
        disabled={addingVisitInsurance}
      />
      <ConfirmDeleteDialog
        open={Boolean(patientInsurancePendingRemoval)}
        onOpenChange={(open) => {
          if (!open) setPatientInsurancePendingRemoval(null);
        }}
        entityName={
          patientInsurancePendingRemoval?.insuranceProvider.acronym ||
          patientInsurancePendingRemoval?.insuranceProvider.insuranceName ||
          "patient insurance"
        }
        extraWarning="If this policy is linked to a visit or billing record, it will be deactivated instead of permanently deleted so the audit trail is preserved."
        confirmLabel="Remove insurance"
        busy={deletingPatientInsurance}
        onConfirm={() => void handleDeletePatientInsurance()}
      />


      <BillingConfirmSheet
        open={showCompleteBillConfirm}
        onOpenChange={setShowCompleteBillConfirm}
        items={billingData.items}
        totals={confirmTotals}
        getCoveragePercentage={(item) =>
          getCoveragePercentageForBillingItem(item, activeVisitInsurances)
        }
        amountPaid={billingData.amountPaid || 0}
        paymentMethod={billingData.paymentMethod || "MOBILE_MONEY"}
        creatingBill={creatingBill || editingBill}
        showItemsReview={confirmSheetMode === "complete" || confirmSheetMode === "edit"}
        isEditMode={isEditMode}
        editedItemChanges={editedItemChanges}
        removedItems={removedItems}
        outstandingType={billingData.outstandingType || (hasExemptions ? "giveaway" : "loan")}
        outstandingReason={billingData.outstandingReason || ""}
        onPaymentMethodChange={handlePaymentMethodChange}
        onAmountPaidChange={handleAmountPaidChange}
        onOutstandingTypeChange={(type) => setBillingData(prev => prev ? { ...prev, outstandingType: type } : prev)}
        onOutstandingReasonChange={(reason) => setBillingData(prev => prev ? { ...prev, outstandingReason: reason } : prev)}
        billingNotes={billingNotesByDepartment[String(currentBillingDepartmentId || "")] || ""}
        onBillingNotesChange={(note) => {
          const departmentId = String(currentBillingDepartmentId || "");
          if (!departmentId) return;
          setBillingNotesByDepartment((current) => ({ ...current, [departmentId]: note }));
        }}
        editWarning={confirmSheetMode === "edit" ? editModeWarning : null}
        canDischarge={canDischargePatient}
        hasUncompletedChild={nextDestination.hasUncompletedChild}
        nextRouteLabel={nextDestination.label}
        onConfirm={async () => {
          setShowCompleteBillConfirm(false);
          if (confirmSheetMode === "complete" || confirmSheetMode === "edit") {
            await handleGenerateBill(true);
          }
        }}
        onBillAndRoute={async () => {
          setShowCompleteBillConfirm(false);
          const success = await handleGenerateBill(false);
          if (!success) return;

          if (nextDestination.type === "CHILD_DEPT" && nextDestination.targetDepartment?.id) {
            const childDept = nextDestination.targetDepartment;
            const childDeptId = String(childDept.id);
            const childDeptName = childDept.department?.name || "Service";
            if (childDept.status === "PENDING" || childDept.status === "BILLING") {
              await updateDepartmentStatus(childDeptId, "ACTIVE");
            }
            toast.success(`Bill complete · Patient automatically routed to ${childDeptName}`);
            await refetchVisit();
            await refetchBill();
          } else if (nextDestination.type === "NEXT_DEPT" && nextDestination.targetDepartment?.id) {
            const nextDept = nextDestination.targetDepartment;
            const nextDeptId = String(nextDept.id);
            const nextDeptName = nextDept.department?.name || "Service";
            if (nextDept.status === "PENDING" || nextDept.status === "BILLING") {
              await updateDepartmentStatus(nextDeptId, "ACTIVE");
            }
            toast.success(`Bill complete · Patient automatically routed to ${nextDeptName}`);
            await refetchVisit();
            await refetchBill();
          } else {
            await handleSendBackVisit("Bill completed · Patient returned to consultation");
          }
        }}
        onBillAndDischarge={async () => {
          setShowCompleteBillConfirm(false);
          const success = await handleGenerateBill(false);
          if (!success) return;
          await handleDischargePatient();
        }}
        onConfirmAndContinue={async () => {
          setShowCompleteBillConfirm(false);
          if (confirmSheetMode === "complete" || confirmSheetMode === "edit") {
            await handleGenerateBill(false);
          }
        }}
        onConfirmAndComplete={async () => {
          setShowCompleteBillConfirm(false);
          if (confirmSheetMode === "complete" || confirmSheetMode === "edit") {
            await handleGenerateBill(true);
          }
        }}
      />

      <AddVisitDepartmentProductModal
        open={showAddProductModal}
        onClose={() => setShowAddProductModal(false)}
        visitDepartments={visit?.departments || []}
        activeServiceName={activeService}
        viewMode="service"
        onAdd={handleAddProduct}
        isSubmitting={addingBillingItem}
        linkedInsurances={visit?.linkedInsurances || []}
      />

      <BillingPreviewSheet
        open={previewOpen}
        onOpenChange={(open) => {
          setPreviewOpen(open);
          if (!open) {
            setPreviewDepartmentId(null);
            setPreviewStartedAt(null);
          }
        }}
        visit={visit}
        billingData={billingData}
        getCoveragePercentage={(item) =>
          getCoveragePercentageForBillingItem(item, activeVisitInsurances)
        }
        // While editing, preview the pending edits (draft path); otherwise the
        // billed visit previews its actual invoice.
        visitBilling={isEditMode ? null : existingVisitBilling}
        selectedDepartmentId={
          previewDepartmentId ||
          (activeVisitDepartment
            ? topLevelBillingDepartments.find(
                (d) =>
                  d.id === activeVisitDepartment.id ||
                  (d.childVisitDepartments &&
                    d.childVisitDepartments.some(
                      (c) => c.id === activeVisitDepartment.id,
                    )),
              )?.id || activeVisitDepartment.id
            : null)
        }
        onDepartmentSelect={setPreviewDepartmentId}
        scopeToSelectedDepartment={true}
        previewStartedAt={previewStartedAt}
        onPrintInvoice={hasRemainingToBill ? undefined : handleDownloadInvoice}
        onDownloadInvoice={hasRemainingToBill ? undefined : handleDownloadInvoice}
        onCompleteVisit={() => {
          if (unreadBillingNotesCount > 0) {
            toast.warn("Please view the notes first before completing this visit.");
            return;
          }
          setCompleteVisitConfirmOpen(true);
        }}
        canCompleteVisit={canCompleteVisit}
        completingVisit={completingVisit}
        canPrintInvoices={!hasRemainingToBill}
        canViewMore={false}
        onViewMore={() => {
          router.push(`/billing?visitId=${visit?.id}`);
        }}
        printingInvoice={generatingInvoice}
        isEditMode={isEditMode}
      />

      <ConfirmDialog
        open={invoiceCompletionPromptOpen}
        onOpenChange={setInvoiceCompletionPromptOpen}
        title="Complete department before printing?"
        description="All current products are billed, but this department is still ongoing. Complete it and generate the invoice, or keep it ongoing so the clinician can add more products."
        confirmLabel="Complete & Print Invoice"
        onConfirm={() => {
          void completeDepartmentAndPrintInvoice();
        }}
      />

      <ConfirmDialog
        open={completeVisitConfirmOpen}
        onOpenChange={setCompleteVisitConfirmOpen}
        title="Complete this visit?"
        description="This visit is fully billed. Completing it will finalize the visit."
        confirmLabel="Complete Visit"
        busy={completingVisit}
        onConfirm={() => {
          void handleCompleteVisit().finally(() => {
            setCompleteVisitConfirmOpen(false);
          });
        }}
      />

      <Dialog
        open={postBillingActionOpen}
        onOpenChange={(open) => {
          if (!open && !dischargingVisit && !sendingVisitToNext) {
            setPostBillingActionOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Billing Saved — Next Step</DialogTitle>
            <DialogDescription>
              {nextDestination.targetDepartment
                ? `This visit has a pending service (${nextDestination.targetDepartment.department?.name || "Next Department"}). Route the patient there or stay on Billing.`
                : canDischargePatient || canDischargeVisit
                  ? "All services are ready. You can release and complete this visit now."
                  : "Bill recorded. Choose how to proceed with this visit."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2 py-2">
            {nextDestination.targetDepartment && (
              <Button
                disabled={sendingVisitToNext || dischargingVisit}
                onClick={async () => {
                  const fromId = String(
                    activeVisitDepartment?.id ||
                      (visit?.departments || []).find((d) => d.status === "BILLING")?.id ||
                      "",
                  );
                  const targetDeptId = String(
                    nextDestination.targetDepartment?.department?.id || "",
                  );
                  if (!visitId || !fromId || !targetDeptId) return;
                  const res = await sendVisitToNext({
                    visitId,
                    fromDepartmentId: fromId,
                    targetDepartmentId: targetDeptId,
                    note: "Routed from Billing",
                  });
                  if (res?.status === "SUCCESS") {
                    toast.success(
                      `Patient routed to ${nextDestination.targetDepartment?.department?.name || "next department"}`,
                    );
                    setPostBillingActionOpen(false);
                    await refetchVisit();
                    await refetchBill();
                  } else {
                    toast.error(res?.message || "Failed to route patient");
                  }
                }}
                className="w-full justify-start"
              >
                Send to {nextDestination.targetDepartment.department?.name || "Next Department"}
              </Button>
            )}

            {(canDischargePatient || canDischargeVisit) && (
              <Button
                variant={nextDestination.targetDepartment ? "outline" : "default"}
                disabled={dischargingVisit || sendingVisitToNext}
                onClick={() => void handleDischargePatient()}
                className="w-full justify-start"
              >
                Release &amp; Complete Visit
              </Button>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              disabled={dischargingVisit || sendingVisitToNext}
              onClick={() => setPostBillingActionOpen(false)}
            >
              Stay on Billing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dischargeConfirmOpen}
        onOpenChange={setDischargeConfirmOpen}
        title="Discharge this patient?"
        description="All billable items are settled. Completing the visit will finalize it."
        confirmLabel="Discharge"
        busy={discharging}
        onConfirm={() => {
          setDischarging(true);
          void handleDischargeVisit().finally(() => {
            setDischarging(false);
            setDischargeConfirmOpen(false);
          });
        }}
      />

      <ConfirmDialog
        open={!!departmentPendingCancellation}
        onOpenChange={(open) => {
          if (!open) setDepartmentPendingCancellation(null);
        }}
        title={`Cancel "${departmentPendingCancellationName}"?`}
        description="Are you sure you want to cancel this visit department? It will be marked as CANCELLED."
        confirmLabel="Cancel Department"
        busy={cancellingDepartment}
        onConfirm={() => {
          if (departmentPendingCancellation) {
            void confirmCancelDepartment(departmentPendingCancellation);
          }
        }}
      />

      <ConfirmDeleteDialog
        open={!!departmentPendingRemoval}
        onOpenChange={(open) => {
          if (!open) setDepartmentPendingRemoval(null);
        }}
        entityName={departmentPendingRemovalName}
        dependencies={removalWarnings.map((w) => ({ label: w }))}
        confirmLabel="Remove Department"
        busy={removingDepartment}
        onConfirm={() => {
          if (departmentPendingRemoval) {
            void confirmRemoveDepartment(departmentPendingRemoval);
          }
        }}
      />
      {visit && addDepartmentModalOpen && (
        <AddDepartmentModal
          visit={visit}
          isOpen={addDepartmentModalOpen}
          onClose={() => setAddDepartmentModalOpen(false)}
          onSuccess={async () => {
            setAddDepartmentModalOpen(false);
            await refetchVisit();
            await refetchBill();
            setBillingRemapNonce((n) => n + 1);
            toast.success("Department added to visit successfully");
          }}
        />
      )}

      {/* Floating live alerts bottom right corner */}
      <VisitLiveToasts
        toasts={allLiveToasts}
        onDismiss={handleDismissLiveToast}
        className="bottom-20 sm:bottom-24"
      />
    </div>
  );
}
