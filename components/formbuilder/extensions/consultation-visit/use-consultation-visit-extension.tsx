"use client";

import { useCallback, useMemo } from "react";
import { useAuth } from "@/lib/auth-context";
import { toast } from "react-toastify";
import type { VisitDepartment } from "@/hooks/types";
import type { FormAction } from "@/lib/form-storage";
import type { SavedForm } from "@/lib/formbuilder-storage";
import type { PatientInsurance } from "@/lib/api-types";
import { isVisitOrDepartmentClosedForProducts } from "@/lib/visit-product-lock";
import {
  useAddActionToVisitDepartment,
  useAddConsumableToVisitDepartment,
  useAddDiagnosisToVisitDepartment,
  useAddMedicationToVisitDepartment,
  useRemoveMedication,
  useUpdateMedication,
  useRemoveDiagnosisFromVisitDepartment,
  useUpdateDiagnosisNotes,
  useAddSymptomToVisitDepartment,
  useRemoveSymptomFromVisitDepartment,
  useUpdateSymptomNotes,
  useRemoveProductFromVisitDepartment,
  useUpdateProductQuantity,
} from "@/hooks/visits";
import type { DiagEntry, FormAnswers, MedFullEntry, MedMiniEntry, SymptomEntry } from "../../renderer/types";
import type { FormRendererExtension, MedicalBlockHandlers } from "../types";
import {
  buildLongMedicationInstructions,
  extractProductIdentifiers,
  parseMedicationInstructions,
  visitProductToFormAction,
} from "./utils";

export interface ConsultationVisitExtensionOptions {
  form: SavedForm | null;
  visitId: string;
  visitDepartmentId: string;
  /** Catalog department id used when adding products */
  departmentId: string;
  visitDepartments?: VisitDepartment[];
  visitStatus?: string;
  visitDepartmentStatus?: string;
  /** Pre-mapped visit products (from page-level visit fetch) */
  existingProducts?: FormAction[];
  answers?: FormAnswers;
  setAnswers?: (
    updater: FormAnswers | ((prev: FormAnswers) => FormAnswers),
  ) => void;
  edit?: boolean;
  onVisitRefetch?: () => void;
  linkedInsurances?: PatientInsurance[];
  patientAge?: number | null;
  patientWeightKg?: number | null;
  patientBsaM2?: number | null;
  onOpenVitals?: () => void;
}

function resolveVisitDepartment(
  visitDepartments: VisitDepartment[] | undefined,
  visitDepartmentId: string,
) {
  return (
    visitDepartments?.find(
      (dept) => String(dept.id) === String(visitDepartmentId),
    ) ?? null
  );
}

function mapDepartmentProducts(dept: VisitDepartment | null): FormAction[] {
  if (!dept?.products?.length) return [];
  return dept.products.map((line) =>
    visitProductToFormAction({
      id: String(line.id),
      quantity: line.quantity,
      billingState: line.billingState,
      billingConfirmationStatus: line.billingConfirmationStatus,
      confirmedBy: line.confirmedBy,
      product: {
        id: String(line.product.id),
        name: line.product.name,
        type: line.product.type,
        quantifiable: line.product.quantifiable,
        clinicPrice: line.product.clinicPrice,
        privateRhicPrice: line.product.privateRhicPrice,
      },
    }),
  );
}

export function useConsultationVisitExtension(
  options: ConsultationVisitExtensionOptions,
): FormRendererExtension {
  const {
    visitId,
    visitDepartmentId,
    departmentId,
    visitDepartments = [],
    visitStatus,
    visitDepartmentStatus,
    existingProducts = [],
    edit = true,
    onVisitRefetch,
    linkedInsurances = [],
    patientAge,
    patientWeightKg,
    patientBsaM2,
    onOpenVitals,
  } = options;

  const { doctor } = useAuth();
  const { addDiagnosis } = useAddDiagnosisToVisitDepartment();
  const { removeDiagnosis } = useRemoveDiagnosisFromVisitDepartment();
  const { updateDiagnosisNotes } = useUpdateDiagnosisNotes();
  const { addSymptom } = useAddSymptomToVisitDepartment();
  const { removeSymptom } = useRemoveSymptomFromVisitDepartment();
  const { updateSymptomNotes } = useUpdateSymptomNotes();
  const { addMedication } = useAddMedicationToVisitDepartment();
  const { removeMedication } = useRemoveMedication();
  const { updateMedication } = useUpdateMedication();
  const { addAction } = useAddActionToVisitDepartment();
  const { addConsumable } = useAddConsumableToVisitDepartment();
  const { removeProduct } = useRemoveProductFromVisitDepartment();
  const { updateQuantity } = useUpdateProductQuantity();

  const activeDepartment = useMemo(
    () => resolveVisitDepartment(visitDepartments, visitDepartmentId),
    [visitDepartments, visitDepartmentId],
  );

  // Live products viewport — derived directly from visit department
  const visitProducts = useMemo(() => {
    const fromDept = mapDepartmentProducts(activeDepartment);
    if (fromDept.length > 0) return fromDept;
    return existingProducts;
  }, [activeDepartment, existingProducts]);

  // Live diagnoses viewport — derived directly from visit department
  const visitDiagnostics = useMemo((): DiagEntry[] => {
    if (!activeDepartment?.diagnostics?.length) return [];
    return activeDepartment.diagnostics.map((d) => ({
      id: String(d.id),
      diagnosis: String(d.diagnosisName || ""),
      icd11Code: d.icd11Code || undefined,
      type: d.type,
      notes: d.notes || "",
    }));
  }, [activeDepartment?.diagnostics]);

  // Live medications viewport — derived directly from visit department
  const visitMedicationsFull = useMemo((): MedFullEntry[] => {
    if (!activeDepartment?.medications?.length) return [];
    return activeDepartment.medications.map((m) => {
      const parsed = parseMedicationInstructions(m.instructions || "");
      return {
        id: String(m.id),
        name: String(m.medicationName || ""),
        frequency: parsed.frequency,
        amount: parsed.amount,
        days: parsed.days,
        notes: parsed.notes || undefined,
      };
    });
  }, [activeDepartment?.medications]);

  const visitMedicationsMini = useMemo((): MedMiniEntry[] => {
    if (!activeDepartment?.medications?.length) return [];
    return activeDepartment.medications.map((m) => ({
      id: String(m.id),
      name: String(m.medicationName || ""),
      notes: m.instructions || undefined,
    }));
  }, [activeDepartment?.medications]);

  const visitSymptoms = useMemo((): SymptomEntry[] =>
    (activeDepartment?.symptoms || []).map((s) => ({
      id: String(s.id),
      symptom: s.symptomName,
      sonomedId: s.sonomedId,
      notes: s.notes || "",
    })),
  [activeDepartment?.symptoms]);

  const productsLocked = useMemo(() => {
    if (!edit) return true;
    const vStatus = String(visitStatus || "").toUpperCase();
    const dStatus = String(visitDepartmentStatus || "").toUpperCase();
    return (
      vStatus === "CANCELLED" ||
      vStatus === "FINALISED" ||
      vStatus === "COMPLETED" ||
      dStatus === "CANCELLED" ||
      dStatus === "FINALISED" ||
      dStatus === "BILLING" ||
      dStatus === "COMPLETED"
    );
  }, [edit, visitStatus, visitDepartmentStatus]);

  const handleAddProduct = useCallback(
    async (
      type: "action" | "consumable",
      item: {
        id: string;
        name: string;
        privatePrice?: number;
        isQuantifiable?: boolean;
      },
      quantity: number,
    ) => {
      if (productsLocked) return false;

      const catalogId = String(item.id);
      const requestedQuantity = item.isQuantifiable === false ? 1 : quantity;
      const existingProduct = visitProducts.find((a) =>
        extractProductIdentifiers(a).includes(catalogId),
      );

      if (existingProduct) {
        if (existingProduct.isQuantifiable === false) return true;
        const newQty = (existingProduct.quantity || 0) + requestedQuantity;
        if (existingProduct.backendId) {
          try {
            const result = await updateQuantity(existingProduct.backendId, newQty);
            if (result?.status !== "SUCCESS") {
              toast.error(result?.message || "Failed to update product quantity");
              return false;
            }
            onVisitRefetch?.();
            return true;
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update quantity");
            return false;
          }
        }
        toast.error("Could not update the existing product quantity. Refresh and try again.");
        return false;
      }

      try {
        const result =
          type === "action"
            ? await addAction(visitId, departmentId, catalogId, requestedQuantity, doctor?.id)
            : await addConsumable(visitId, departmentId, catalogId, requestedQuantity, doctor?.id);

        if (result?.status !== "SUCCESS") {
          toast.error(result?.message || "Failed to add product");
          return false;
        }
        onVisitRefetch?.();
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to add product");
        return false;
      }
    },
    [
      productsLocked,
      visitProducts,
      visitId,
      departmentId,
      doctor?.id,
      addAction,
      addConsumable,
      updateQuantity,
      onVisitRefetch,
    ],
  );

  const handleRemoveProduct = useCallback(
    async (actionId: string) => {
      const action = visitProducts.find((a) => a.id === actionId);
      if (!action?.backendId) return;

      try {
        const result = await removeProduct(action.backendId);
        const ok =
          result?.status === "SUCCESS" ||
          (typeof result?.message === "string" &&
            /not found/i.test(result.message));

        if (!ok) {
          toast.error(result?.message || "Failed to remove product");
          return;
        }
        onVisitRefetch?.();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to remove product");
      }
    },
    [visitProducts, removeProduct, onVisitRefetch],
  );

  const handleUpdateProductQuantity = useCallback(
    async (actionId: string, quantity: number) => {
      const action = visitProducts.find((a) => a.id === actionId);
      if (!action?.backendId) return;

      try {
        await updateQuantity(action.backendId, quantity);
        onVisitRefetch?.();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to update quantity");
      }
    },
    [visitProducts, updateQuantity, onVisitRefetch],
  );

  const handleAddDiagnosis = useCallback(
    async (
      diagnosis: string,
      icd11Code?: string,
      type: "FINAL" | "HYPOTHESIS" = "FINAL",
    ) => {
      if (!visitDepartmentId) return false;
      try {
        const result = await addDiagnosis(visitDepartmentId, diagnosis.trim(), icd11Code?.trim(), type);
        if (result?.status !== "SUCCESS") {
          toast.error(result?.message || "Failed to add diagnosis");
          return false;
        }
        onVisitRefetch?.();
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to add diagnosis");
        return false;
      }
    },
    [visitDepartmentId, addDiagnosis, onVisitRefetch],
  );

  const handleRemoveDiagnosis = useCallback(
    async (diagnosisId: string) => {
      try {
        const result = await removeDiagnosis(diagnosisId);
        if (result?.status !== "SUCCESS") {
          toast.error(result?.message || "Failed to remove diagnosis");
          return false;
        }
        onVisitRefetch?.();
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to remove diagnosis");
        return false;
      }
    },
    [removeDiagnosis, onVisitRefetch],
  );

  const handleUpdateDiagnosisNotes = useCallback(
    async (diagnosisId: string, notes: string) => {
      try {
        const result = await updateDiagnosisNotes(diagnosisId, notes);
        if (result?.status !== "SUCCESS") {
          toast.error(result?.message || "Failed to save diagnosis notes");
          return false;
        }
        onVisitRefetch?.();
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to save diagnosis notes");
        return false;
      }
    },
    [updateDiagnosisNotes, onVisitRefetch],
  );

  const handleAddSymptom = useCallback(async (symptom: string, sonomedId?: string, notes?: string) => {
    if (!visitDepartmentId) return false;
    try {
      const result = await addSymptom(visitDepartmentId, symptom.trim(), sonomedId?.trim(), notes);
      if (result?.status !== "SUCCESS") {
        toast.error(result?.message || "Failed to add symptom");
        return false;
      }
      onVisitRefetch?.();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add symptom");
      return false;
    }
  }, [visitDepartmentId, addSymptom, onVisitRefetch]);

  const handleRemoveSymptom = useCallback(async (symptomId: string) => {
    const result = await removeSymptom(symptomId);
    if (result?.status !== "SUCCESS") {
      toast.error(result?.message || "Failed to remove symptom");
      return false;
    }
    onVisitRefetch?.();
    return true;
  }, [removeSymptom, onVisitRefetch]);

  const handleUpdateSymptomNotes = useCallback(async (symptomId: string, notes: string) => {
    const result = await updateSymptomNotes(symptomId, notes);
    if (result?.status !== "SUCCESS") {
      toast.error(result?.message || "Failed to save symptom notes");
      return false;
    }
    onVisitRefetch?.();
    return true;
  }, [updateSymptomNotes, onVisitRefetch]);

  const handleAddMedicationFull = useCallback(
    async (entry: Omit<MedFullEntry, "id">) => {
      if (!visitDepartmentId) return false;
      const instructions = buildLongMedicationInstructions(entry);
      try {
        const result = await addMedication(
          visitDepartmentId,
          entry.name.trim(),
          instructions,
        );
        if (result?.status !== "SUCCESS") {
          toast.error(result?.message || "Failed to add medication");
          return false;
        }
        onVisitRefetch?.();
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to add medication");
        return false;
      }
    },
    [visitDepartmentId, addMedication, onVisitRefetch],
  );

  const handleAddMedicationMini = useCallback(
    async (name: string, notes?: string) => {
      if (!visitDepartmentId) return false;
      const instructions = notes?.trim() || "No additional notes";
      try {
        const result = await addMedication(
          visitDepartmentId,
          name.trim(),
          instructions,
        );

        if (result?.status !== "SUCCESS") {
          toast.error(result?.message || "Failed to add medication");
          return false;
        }
        onVisitRefetch?.();
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to add medication");
        return false;
      }
    },
    [visitDepartmentId, addMedication, onVisitRefetch],
  );

  const handleRemoveMedication = useCallback(async (medicationId: string) => {
    try {
      const result = await removeMedication(medicationId);
      if (result?.status !== "SUCCESS") {
        toast.error(result?.message || "Failed to remove medication");
        return false;
      }
      onVisitRefetch?.();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove medication");
      return false;
    }
  }, [removeMedication, onVisitRefetch]);

  const handleUpdateMedication = useCallback(async (
    medicationId: string,
    medicationName: string,
    instructions: string,
  ) => {
    try {
      const result = await updateMedication(medicationId, medicationName, instructions);
      if (result?.status !== "SUCCESS") {
        toast.error(result?.message || "Failed to update medication");
        return false;
      }
      onVisitRefetch?.();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update medication");
      return false;
    }
  }, [updateMedication, onVisitRefetch]);

  const existingProductReferenceIds = useMemo(
    () =>
      Array.from(
        new Set(
          visitProducts.flatMap(extractProductIdentifiers),
        ),
      ),
    [visitProducts],
  );

  const isVisitOrDeptFinalised = useMemo(() => {
    const vStatus = String(visitStatus || "").toUpperCase();
    const dStatus = String(visitDepartmentStatus || "").toUpperCase();
    return (
      vStatus === "FINALISED" ||
      vStatus === "CANCELLED" ||
      dStatus === "FINALISED" ||
      dStatus === "CANCELLED"
    );
  }, [visitStatus, visitDepartmentStatus]);

  const getBlockHandlers = useCallback(
    (
      block: import("@/lib/formbuilder-storage").FormBlock,
    ): MedicalBlockHandlers | null => {
      // `edit` guards the read-only surfaces (consultation preview panel).
      // Products already gate their handlers on `edit` below; the other clinical
      // blocks must too, otherwise the preview still renders search/add UI.
      const canEditClinical = edit && !isVisitOrDeptFinalised;

      switch (block.type) {
        case "product_listener":
          return {
            productActions: visitProducts,
            onAddProduct:
              !productsLocked && edit ? (type, item, quantity) => handleAddProduct(type, item, quantity) : undefined,
            onRemoveProduct:
              !productsLocked && edit
                ? (actionId) => {
                    void handleRemoveProduct(actionId);
                  }
                : undefined,
            onUpdateProductQuantity:
              !productsLocked && edit
                ? (actionId, qty) => {
                    void handleUpdateProductQuantity(actionId, qty);
                  }
                : undefined,
            productsLocked,
            visitId,
            departmentId,
            visitDepartmentId,
            linkedInsurances,
          };
        case "orders_listener":
          return {
            visitId,
            departmentId,
            visitDepartmentId,
            productsLocked,
          };
        case "diagnostic_record":
        case "hypothesis_record":
          return {
            diagnostics: visitDiagnostics,
            onAddDiagnosis: canEditClinical
              ? (diagnosis, icd11Code, type) =>
                  handleAddDiagnosis(diagnosis, icd11Code, type)
              : undefined,
            onRemoveDiagnosis: canEditClinical
              ? (diagnosisId) => handleRemoveDiagnosis(diagnosisId)
              : undefined,
            onUpdateDiagnosisNotes: canEditClinical
              ? (diagnosisId, notes) => handleUpdateDiagnosisNotes(diagnosisId, notes)
              : undefined,
          };
        case "medication_full":
          return {
            medicationsFull: visitMedicationsFull,
            onAddMedicationFull: canEditClinical
              ? (entry) => handleAddMedicationFull(entry)
              : undefined,
            onRemoveMedication: canEditClinical ? handleRemoveMedication : undefined,
            onUpdateMedication: canEditClinical ? handleUpdateMedication : undefined,
            patientAge,
            patientWeightKg,
            patientBsaM2,
            onOpenVitals,
          };
        case "symptom_listener":
          return {
            symptoms: visitSymptoms,
            onAddSymptom: canEditClinical ? handleAddSymptom : undefined,
            onRemoveSymptom: canEditClinical ? handleRemoveSymptom : undefined,
            onUpdateSymptomNotes: canEditClinical ? handleUpdateSymptomNotes : undefined,
          };
        case "medication_mini":
          return {
            medicationsMini: visitMedicationsMini,
            onAddMedicationMini: canEditClinical
              ? (name, notes) => handleAddMedicationMini(name, notes)
              : undefined,
            onRemoveMedication: canEditClinical ? handleRemoveMedication : undefined,
            onUpdateMedication: canEditClinical ? handleUpdateMedication : undefined,
            patientAge,
            patientWeightKg,
            patientBsaM2,
            onOpenVitals,
          };
        default:
          return null;
      }
    },
    [
      edit,
      isVisitOrDeptFinalised,
      productsLocked,
      visitProducts,
      visitDiagnostics,
      visitMedicationsFull,
      visitMedicationsMini,
      visitId,
      departmentId,
      visitDepartmentId,
      linkedInsurances,
      patientAge,
      patientWeightKg,
      patientBsaM2,
      onOpenVitals,
      handleAddProduct,
      handleRemoveProduct,
      handleUpdateProductQuantity,
      handleAddDiagnosis,
      handleRemoveDiagnosis,
      handleUpdateDiagnosisNotes,
      handleAddMedicationFull,
      handleAddMedicationMini,
      handleRemoveMedication,
      handleUpdateMedication,
    ],
  );

  return useMemo(
    () => ({
      id: "consultation-visit",
      getBlockHandlers,
    }),
    [getBlockHandlers],
  );
}
