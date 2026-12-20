import { useMutation } from "@apollo/client";
import {
  CREATE_VISIT_MUTATION,
  ADD_VISIT_NOTE_MUTATION,
  ADD_VISIT_VITAL_SIGNS_MUTATION,
  UPDATE_VISIT_VITAL_SIGNS_MUTATION,
  ADD_DEPARTMENT_NOTE_MUTATION,
  ADD_DIAGNOSIS_MUTATION,
  REMOVE_DIAGNOSIS_MUTATION,
  UPDATE_DIAGNOSIS_NOTES_MUTATION,
  ADD_SYMPTOM_MUTATION,
  REMOVE_SYMPTOM_MUTATION,
  UPDATE_SYMPTOM_NOTES_MUTATION,
  ADD_MEDICATION_MUTATION,
  UPDATE_MEDICATION_MUTATION,
  REMOVE_MEDICATION_MUTATION,
  UPSERT_CONSULTATION_ANSWERS_MUTATION,
  GENERATE_CONSULTATION_PDF_MUTATION,
  COMPLETE_VISIT_MUTATION,
  CANCEL_VISIT_MUTATION,
  COMPLETE_CONSULTATION_VISIT_MUTATION,
  REOPEN_VISIT_MUTATION,
  DISCHARGE_VISIT_MUTATION,
  SEND_BACK_VISIT_MUTATION,
  SEND_VISIT_TO_NEXT_MUTATION,
  ROUTE_TO_BILLING_MUTATION,
  OVERRIDE_CUSTODY_MUTATION,
} from "../mutations";
import type { Visit, ApiResponse } from "../types";
import { mapGqlVisit, type GqlVisit } from "@/lib/gql-mappers";
import { normalizeVisitVitalSigns } from "./vital-signs";
import type { CreateVisitPayload } from "./types";

export function useCreateVisit() {
  const [createVisitMutation, { loading, error }] =
    useMutation<CreateVisitPayload>(CREATE_VISIT_MUTATION);

  const createVisit = async (input: {
    patientId: string;
    insuranceIds?: string[];
    departmentIds: string[];
    visitNotes?: { type: string; text: string }[];
  }): Promise<ApiResponse<Visit>> => {
    try {
      const departments = (input.departmentIds || []).map((departmentId) => ({
        departmentId,
        products: [],
      }));

      const result = await createVisitMutation({
        variables: {
          input: {
            patientId: input.patientId,
            linkedPatientInsuranceIds: input.insuranceIds || [],
            departments,
          },
        },
      });
      const payload = result?.data?.createVisit;
      return {
        status: payload?.status || "ERROR",
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data ? mapGqlVisit(payload.data as GqlVisit) : undefined,
      };
    } catch (err) {
      console.error("Visit creation error:", err);
      throw err;
    }
  };

  return { createVisit, loading, error };
}

export function useAddVisitNote() {
  const [mutation, { loading, error }] = useMutation(ADD_VISIT_NOTE_MUTATION);

  const addVisitNote = async (
    visitId: string,
    type: string | null | undefined,
    text: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { visitId, type, text } });
      return result.data?.addVisitNote;
    } catch (err) {
      console.error("Add visit note error:", err);
      throw err;
    }
  };

  return { addVisitNote, loading, error };
}

export function useAddVisitVitalSigns() {
  const [mutation, { loading, error }] = useMutation(
    ADD_VISIT_VITAL_SIGNS_MUTATION,
  );

  const addVisitVitalSigns = async (
    visitId: string,
    vitalSigns: Array<{ measurementName: string; value: string; unit: string }>,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            visitId,
            vitalSigns,
          },
        },
      });
      const payload = result.data?.addVisitVitalSigns;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data
          ? {
              ...payload.data,
              vitalSigns: normalizeVisitVitalSigns(
                payload.data.vitalSigns || [],
              ),
            }
          : undefined,
      };
    } catch (err) {
      console.error("Add visit vital signs error:", err);
      throw err;
    }
  };

  return { addVisitVitalSigns, loading, error };
}

export function useUpdateVisitVitalSigns() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_VITAL_SIGNS_MUTATION,
  );

  const updateVisitVitalSigns = async (
    groupId: string,
    vitalSigns: Array<{ measurementName: string; value: string; unit: string }>,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            groupId,
            vitalSigns,
          },
        },
      });
      const payload = result.data?.updateVisitVitalSigns;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data
          ? {
              ...payload.data,
              vitalSigns: normalizeVisitVitalSigns(
                payload.data.vitalSigns || [],
              ),
            }
          : undefined,
      };
    } catch (err) {
      console.error("Update visit vital signs error:", err);
      throw err;
    }
  };

  return { updateVisitVitalSigns, loading, error };
}

export function useAddDepartmentNote() {
  const [mutation, { loading, error }] = useMutation(
    ADD_DEPARTMENT_NOTE_MUTATION,
  );

  const addDepartmentNote = async (
    visitId: string,
    departmentId: string,
    type: string | null | undefined,
    text: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitId, departmentId, type, text },
      });
      return result.data?.addDepartmentNote;
    } catch (err) {
      console.error("Add department note error:", err);
      throw err;
    }
  };

  return { addDepartmentNote, loading, error };
}

export function useAddDiagnosisToVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(ADD_DIAGNOSIS_MUTATION);

  const addDiagnosis = async (
    visitDepartmentId: string,
    diagnosisName: string,
    icd11Code?: string,
    type: "FINAL" | "HYPOTHESIS" = "FINAL",
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            visitDepartmentId,
            diagnosisName,
            icd11Code: icd11Code || undefined,
            type,
          },
        },
      });
      return result.data?.addDiagnosis;
    } catch (err) {
      console.error("Add diagnosis error:", err);
      throw err;
    }

  };

  return { addDiagnosis, loading, error };
}

export function useAddSymptomToVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(ADD_SYMPTOM_MUTATION);
  const addSymptom = async (
    visitDepartmentId: string,
    symptomName: string,
    sonomedId?: string,
    notes?: string,
  ): Promise<ApiResponse<any>> => {
    const result = await mutation({
      variables: { input: { visitDepartmentId, symptomName, sonomedId, notes } },
    });
    return result.data?.addSymptom;
  };
  return { addSymptom, loading, error };
}

export function useRemoveSymptomFromVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(REMOVE_SYMPTOM_MUTATION);
  const removeSymptom = async (symptomId: string): Promise<ApiResponse<any>> => {
    const result = await mutation({ variables: { symptomId } });
    return result.data?.removeSymptom;
  };
  return { removeSymptom, loading, error };
}

export function useUpdateSymptomNotes() {
  const [mutation, { loading, error }] = useMutation(UPDATE_SYMPTOM_NOTES_MUTATION);
  const updateSymptomNotes = async (symptomId: string, notes: string): Promise<ApiResponse<any>> => {
    const result = await mutation({ variables: { symptomId, notes } });
    return result.data?.updateSymptomNotes;
  };
  return { updateSymptomNotes, loading, error };
}

export function useRemoveDiagnosisFromVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(REMOVE_DIAGNOSIS_MUTATION);

  const removeDiagnosis = async (diagnosisId: string): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { diagnosisId } });
      return result.data?.removeDiagnosis;
    } catch (err) {
      console.error("Remove diagnosis error:", err);
      throw err;
    }
  };

  return { removeDiagnosis, loading, error };
}

export function useUpdateDiagnosisNotes() {
  const [mutation, { loading, error }] = useMutation(UPDATE_DIAGNOSIS_NOTES_MUTATION);

  const updateDiagnosisNotes = async (
    diagnosisId: string,
    notes: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { diagnosisId, notes } });
      return result.data?.updateDiagnosisNotes;
    } catch (err) {
      console.error("Update diagnosis notes error:", err);
      throw err;
    }
  };

  return { updateDiagnosisNotes, loading, error };
}

export function useAddMedicationToVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(ADD_MEDICATION_MUTATION);

  const addMedication = async (
    visitDepartmentId: string,
    medicationName: string,
    instructions: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            visitDepartmentId,
            medicationName,
            instructions,
          },
        },
      });
      return result.data?.addMedication;
    } catch (err) {
      console.error("Add medication error:", err);
      throw err;
    }

  };

  return { addMedication, loading, error };
}

export function useUpdateMedication() {
  const [mutation, { loading, error }] = useMutation(UPDATE_MEDICATION_MUTATION);
  const updateMedication = async (medicationId: string, medicationName: string, instructions: string) => {
    const result = await mutation({ variables: { medicationId, medicationName, instructions } });
    return result.data?.updateMedication;
  };
  return { updateMedication, loading, error };
}

export function useRemoveMedication() {
  const [mutation, { loading, error }] = useMutation(REMOVE_MEDICATION_MUTATION);
  const removeMedication = async (medicationId: string) => {
    const result = await mutation({ variables: { medicationId } });
    return result.data?.removeMedication;
  };
  return { removeMedication, loading, error };
}

export function useUpsertConsultationAnswers() {
  const [upsertMutation, { loading, error }] = useMutation(
    UPSERT_CONSULTATION_ANSWERS_MUTATION,
  );

  const upsertConsultationAnswers = async (input: {
    consultationId: string;
    visitId: string;
    patientId: string;
    departmentId: string;
    formId: string;
    formVersion: string;
    status: "DRAFT" | "FINAL";
    answers: string;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await upsertMutation({ variables: { input } });
      return result.data?.upsertConsultationAnswers;
    } catch (err) {
      console.error("Upsert consultation answers error:", err);
      throw err;
    }
  };

  return { upsertConsultationAnswers, loading, error };
}

export function useGenerateConsultationPdf() {
  const [generatePdfMutation, { loading, error }] = useMutation(
    GENERATE_CONSULTATION_PDF_MUTATION,
  );

  const generateConsultationPdf = async (input: {
    consultationId: string;
    departmentId: string;
    formId: string;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await generatePdfMutation({
        variables: {
          consultationId: input.consultationId,
          departmentId: input.departmentId,
          formId: input.formId,
        },
      });
      return result.data?.generateConsultationPdf;
    } catch (err) {
      console.error("Generate consultation PDF error:", err);
      throw err;
    }
  };

  return { generateConsultationPdf, loading, error };
}

export function useCompleteVisit() {
  const [mutation, { loading, error }] = useMutation(COMPLETE_VISIT_MUTATION);

  const completeVisit = async (visitId: string): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { visitId } });
      return result.data.completeVisit;
    } catch (err) {
      console.error("Complete visit error:", err);
      throw err;
    }
  };

  return { completeVisit, loading, error };
}

export function useCancelVisit() {
  const [mutation, { loading, error }] = useMutation(CANCEL_VISIT_MUTATION);

  const cancelVisit = async (visitId: string): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { visitId } });
      return result.data.cancelVisit;
    } catch (err) {
      console.error("Cancel visit error:", err);
      throw err;
    }
  };

  return { cancelVisit, loading, error };
}

export function useReopenVisit() {
  const [mutation, { loading, error }] = useMutation(REOPEN_VISIT_MUTATION);

  const reopenVisit = async (visitId: string): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { visitId } });
      return result.data.reopenVisit;
    } catch (err) {
      console.error("Reopen visit error:", err);
      throw err;
    }
  };

  return { reopenVisit, loading, error };
}

export function useCompleteConsultationVisit() {
  const [mutation, { loading, error }] = useMutation(
    COMPLETE_CONSULTATION_VISIT_MUTATION,
  );

  const completeConsultationVisit = async (
    input: {
      consultationId: string;
      visitId: string;
      patientId: string;
      departmentId: string;
      formId: string;
      formVersion?: string;
      status: "DRAFT" | "FINAL";
      answers: string;
    },
    final: boolean,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { input, final },
      });
      const payload = result.data?.completeConsultationVisit;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Complete consultation visit error:", err);
      throw err;
    }
  };

  return { completeConsultationVisit, loading, error };
}

export function useDischargeVisit() {
  const [mutation, { loading, error }] = useMutation(DISCHARGE_VISIT_MUTATION);

  const dischargeVisit = async (input: {
    visitId: string;
    departmentId?: string | null;
    note?: string | null;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { input } });
      const payload = result.data?.dischargeVisit;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Discharge visit error:", err);
      throw err;
    }
  };

  return { dischargeVisit, loading, error };
}

export function useSendBackVisit() {
  const [mutation, { loading, error }] = useMutation(SEND_BACK_VISIT_MUTATION);

  const sendBackVisit = async (input: {
    visitId: string;
    fromDepartmentId: string;
    targetDepartmentId?: string | null;
    note?: string | null;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { input } });
      const payload = result.data?.sendBackVisit;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Send back visit error:", err);
      throw err;
    }
  };

  return { sendBackVisit, loading, error };
}

export function useSendVisitToNext() {
  const [mutation, { loading, error }] = useMutation(SEND_VISIT_TO_NEXT_MUTATION);

  const sendVisitToNext = async (input: {
    visitId: string;
    fromDepartmentId: string;
    targetDepartmentId: string;
    note?: string | null;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { input } });
      const payload = result.data?.sendVisitToNext;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Send visit to next error:", err);
      throw err;
    }
  };

  return { sendVisitToNext, loading, error };
}

export function useRouteToBilling() {
  const [mutation, { loading, error }] = useMutation(ROUTE_TO_BILLING_MUTATION);

  const routeToBilling = async (input: {
    visitId: string;
    departmentId?: string | null;
    note?: string | null;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { input } });
      const payload = result.data?.routeToBilling;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Route to billing error:", err);
      throw err;
    }
  };

  return { routeToBilling, loading, error };
}

export function useOverrideCustody() {
  const [mutation, { loading, error }] = useMutation(OVERRIDE_CUSTODY_MUTATION);

  const overrideCustody = async (input: {
    visitId: string;
    targetDepartmentId: string;
    note?: string | null;
  }): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { input } });
      const payload = result.data?.overrideCustody;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Override custody error:", err);
      throw err;
    }
  };

  return { overrideCustody, loading, error };
}
