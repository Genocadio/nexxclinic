import { gql, useMutation } from "@apollo/client";
import { useAuth } from "@/lib/auth-context";
import {
  ADD_PRODUCT_TO_VISIT_DEPARTMENT_MUTATION,
  REMOVE_VISIT_DEPARTMENT_PRODUCT_MUTATION,
  REMOVE_VISIT_DEPARTMENT_MUTATION,
  UPDATE_ACTION_QUANTITY_MUTATION,
  UPDATE_CONSUMABLE_QUANTITY_MUTATION,
  ADD_CHILD_VISIT_DEPARTMENT_MUTATION,
  COMPLETE_VISIT_DEPARTMENT_MUTATION,
  UPDATE_VISIT_DEPARTMENT_STATUS_MUTATION,
  ADD_DEPARTMENT_TO_VISIT_MUTATION,
  CONSULT_VISIT_MUTATION,
  ADD_VISIT_DEPARTMENT_PROCESSOR_MUTATION,
  CHANGE_VISIT_DEPARTMENT_PROFILE_MUTATION,
  REMOVE_VISIT_DEPARTMENT_PROFILE_MUTATION,
  UPDATE_VISIT_DEPARTMENT_PRODUCT_QUANTITY_MUTATION,
  UPDATE_VISIT_DEPARTMENT_PRODUCT_STATUS_MUTATION,
  UPDATE_VISIT_DEPARTMENT_ENCOUNTER_TYPE_MUTATION,
  UPDATE_VISIT_DEPARTMENT_PRODUCT_PROCESSOR_MUTATION,
  UPDATE_VISIT_DEPARTMENT_ENCOUNTER_DATE_MUTATION,
} from "../mutations";
import type { ApiResponse } from "../types";
import { mapGqlVisitDepartment } from "@/lib/gql-mappers";

const visitRefetchQueries = [
  "GetVisits",
  "GetVisit",
  "GetVisitBilling",
  "GetVisitBillingForSettings",
  "GetVisitDepartmentProfiles",
  "GetBillByVisit",
];

export function useRemoveActionFromVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(
    REMOVE_VISIT_DEPARTMENT_PRODUCT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );
  const removeAction = async (
    visitId: string,
    departmentId: string,
    actionId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitDepartmentProductId: actionId },
      });
      return result.data.removeVisitDepartmentProduct;
    } catch (err) {
      console.error("Remove action error:", err);
      throw err;
    }
  };

  return { removeAction, loading, error };
}

export function useRemoveConsumableFromVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(
    REMOVE_VISIT_DEPARTMENT_PRODUCT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );
  const removeConsumable = async (
    visitId: string,
    departmentId: string,
    consumableId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitDepartmentProductId: consumableId },
      });
      return result.data.removeVisitDepartmentProduct;
    } catch (err) {
      console.error("Remove consumable error:", err);
      throw err;
    }
  };

  return { removeConsumable, loading, error };
}

export function useRemoveProductFromVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(
    REMOVE_VISIT_DEPARTMENT_PRODUCT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );
  const removeProduct = async (
    visitDepartmentProductId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitDepartmentProductId },
      });
      return result.data.removeVisitDepartmentProduct;
    } catch (err) {
      console.error("Remove product error:", err);
      throw err;
    }
  };

  return { removeProduct, loading, error };
}

export function useUpdateActionQuantity() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_ACTION_QUANTITY_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );
  const updateQuantity = async (
    visitId: string,
    departmentId: string,
    itemId: string,
    quantity: number,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitId, departmentId, itemId, quantity },
      });
      const response = result.data.updateActionQuantity;
      if (response.status !== "SUCCESS") {
        const errorMsg =
          response.messages?.[0]?.text ||
          `Update failed with status: ${response.status}`;
        console.error("Update action quantity failed:", errorMsg);
        throw new Error(errorMsg);
      }
      return response;
    } catch (err) {
      console.error("Update action quantity error:", err);
      throw err;
    }
  };

  return { updateQuantity, loading, error };
}

export function useUpdateConsumableQuantity() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_CONSUMABLE_QUANTITY_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );
  const updateQuantity = async (
    visitId: string,
    departmentId: string,
    itemId: string,
    quantity: number,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitId, departmentId, itemId, quantity },
      });
      const response = result.data.updateConsumableQuantity;
      if (response.status !== "SUCCESS") {
        const errorMsg =
          response.messages?.[0]?.text ||
          `Update failed with status: ${response.status}`;
        console.error("Update consumable quantity failed:", errorMsg);
        throw new Error(errorMsg);
      }
      return response;
    } catch (err) {
      console.error("Update consumable quantity error:", err);
      throw err;
    }
  };

  return { updateQuantity, loading, error };
}

export function useAddActionToVisitDepartment() {
  const { doctor } = useAuth();
  const [mutation, { loading, error }] = useMutation(
    ADD_PRODUCT_TO_VISIT_DEPARTMENT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const addAction = async (
    visitId: string,
    departmentId: string,
    actionId: string,
    quantity?: number,
    processorId?: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const effectiveProcessorId = processorId || doctor?.id;
      const result = await mutation({
        variables: {
          input: {
            visitId,
            departmentId,
            productId: actionId,
            quantity: quantity ?? 1,
            status: "PENDING",
            ...(effectiveProcessorId ? { processorId: effectiveProcessorId } : {}),
          },
        },
      });
      const payload = result.data?.addVisitDepartmentProduct;
      return {
        status: payload?.status || "ERROR",
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data
          ? mapGqlVisitDepartment(payload.data)
          : undefined,
      };
    } catch (err) {
      console.error("Add action error:", err);
      throw err;
    }
  };

  return { addAction, loading, error };
}

export function useAddChildVisitDepartment() {
  const { doctor } = useAuth();
  const [mutation, { loading, error }] = useMutation(
    ADD_CHILD_VISIT_DEPARTMENT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const addChildVisitDepartment = async (input: {
    parentVisitDepartmentId: string;
    departmentId: string;
    products: Array<{
      productId: string;
      quantity: number;
      source?: "USER" | "PROFILE" | "LAB_EXAM";
      labExaminationId?: string;
    }>;
    processorId?: string;
  }): Promise<ApiResponse<any>> => {
    try {
      const effectiveProcessorId = input.processorId || doctor?.id;
      const result = await mutation({
        variables: {
          input: {
            parentVisitDepartmentId: input.parentVisitDepartmentId,
            departmentId: input.departmentId,
            products: input.products.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              ...(item.source ? { source: item.source } : {}),
              ...(item.labExaminationId ? { labExaminationId: item.labExaminationId } : {}),
            })),
            ...(effectiveProcessorId ? { processorId: effectiveProcessorId } : {}),
          },
        },
      });
      const payload = result.data?.addChildVisitDepartment;
      return {
        status: payload?.status || "ERROR",
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data
          ? mapGqlVisitDepartment(payload.data)
          : undefined,
      };
    } catch (err) {
      console.error("Add child visit department error:", err);
      throw err;
    }
  };

  return { addChildVisitDepartment, loading, error };
}

export function useAddConsumableToVisitDepartment() {
  const { doctor } = useAuth();
  const [mutation, { loading, error }] = useMutation(
    ADD_PRODUCT_TO_VISIT_DEPARTMENT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const addConsumable = async (
    visitId: string,
    departmentId: string,
    consumableId: string,
    quantity?: number,
    processorId?: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const effectiveProcessorId = processorId || doctor?.id;
      const result = await mutation({
        variables: {
          input: {
            visitId,
            departmentId,
            productId: consumableId,
            quantity: quantity ?? 1,
            status: "PENDING",
            ...(effectiveProcessorId ? { processorId: effectiveProcessorId } : {}),
          },
        },
      });
      const payload = result.data?.addVisitDepartmentProduct;
      return {
        status: payload?.status || "ERROR",
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data
          ? mapGqlVisitDepartment(payload.data)
          : undefined,
      };
    } catch (err) {
      console.error("Add consumable error:", err);
      throw err;
    }
  };

  return { addConsumable, loading, error };
}

export function useAddProductToVisitDepartment() {
  const { doctor } = useAuth();
  const [mutation, { loading, error }] = useMutation(
    ADD_PRODUCT_TO_VISIT_DEPARTMENT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const addProduct = async (
    visitId: string,
    departmentId: string,
    productId: string,
    quantity?: number,
    processorId?: string,
    provenance?: { source?: "USER" | "PROFILE" | "LAB_EXAM"; labExaminationId?: string },
  ): Promise<ApiResponse<any>> => {
    try {
      const effectiveProcessorId = processorId || doctor?.id;
      const result = await mutation({
        variables: {
          input: {
            visitId,
            departmentId,
            productId,
            quantity: quantity ?? 1,
            status: "PENDING",
            ...(effectiveProcessorId ? { processorId: effectiveProcessorId } : {}),
            ...(provenance?.source ? { source: provenance.source } : {}),
            ...(provenance?.labExaminationId ? { labExaminationId: provenance.labExaminationId } : {}),
          },
        },
      });
      const payload = result.data?.addVisitDepartmentProduct;
      return {
        status: payload?.status || "ERROR",
        messages: payload?.message
          ? [{ text: payload.message, type: payload.status || "ERROR" }]
          : undefined,
        data: payload?.data
          ? mapGqlVisitDepartment(payload.data)
          : undefined,
      };
    } catch (err) {
      console.error("Add product error:", err);
      throw err;
    }
  };

  return { addProduct, loading, error };
}

export function useCompleteVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(
    COMPLETE_VISIT_DEPARTMENT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const completeDepartment = async (
    visitId: string,
    departmentId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { visitId, departmentId } });
      return result.data.completeVisitDepartment;
    } catch (err) {
      console.error("Complete department error:", err);
      throw err;
    }
  };

  return { completeDepartment, loading, error };
}

export function useUpdateVisitDepartmentStatus() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_DEPARTMENT_STATUS_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const updateDepartmentStatus = async (
    visitDepartmentId: string,
    status:
      | "ACTIVE"
      | "PENDING"
      | "COMPLETED"
      | "CANCELLED"
      | "FINALISED"
      | "BILLING"
      | "DEPARTMENT_EDITING"
      | string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { input: { visitDepartmentId, status } },
      });
      return result.data.updateVisitDepartmentStatus;
    } catch (err) {
      console.error("Update visit department status error:", err);
      throw err;
    }
  };

  return { updateDepartmentStatus, loading, error };
}

export function useAddDepartmentToVisit() {
  const [mutation, { loading, error }] = useMutation(
    ADD_DEPARTMENT_TO_VISIT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
      update(cache) {
        cache.evict({ fieldName: "visits" });
        cache.gc();
      },
    },
  );

  const addDepartmentToVisit = async (
    visitId: string,
    departmentId: string,
    processorId?: string | null,
    profileId?: string | null,
    encounterType?: string | null,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          visitId,
          departmentId,
          processorId: processorId || null,
          profileId: profileId || null,
          encounterType: encounterType || null,
        },
      });
      return result.data?.addVisitDepartment;
    } catch (err) {
      console.error("Add department to visit error:", err);
      throw err;
    }
  };

  return { addDepartmentToVisit, loading, error };
}

export function useConsultVisit() {
  const [mutation, { loading, error }] = useMutation(CONSULT_VISIT_MUTATION, {
    refetchQueries: visitRefetchQueries,
    awaitRefetchQueries: true,
  });

  const consultVisit = async (
    visitDepartmentId: string,
    profileId?: string | null,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          visitDepartmentId,
          profileId: profileId || null,
        },
      });
      const payload = result.data?.consultVisit;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data ? mapGqlVisitDepartment(payload.data) : undefined,
      };
    } catch (err) {
      console.error("Consult visit error:", err);
      throw err;
    }

  };

  return { consultVisit, loading, error };
}

export function useAddVisitDepartmentProcessor() {
  const [mutation, { loading, error }] = useMutation(
    ADD_VISIT_DEPARTMENT_PROCESSOR_MUTATION,
    { refetchQueries: visitRefetchQueries, awaitRefetchQueries: true },
  );

  const addProcessor = async (visitDepartmentId: string, processorId: string) => {
    const result = await mutation({
      variables: { visitDepartmentId, processorId },
    });
    return result.data?.addVisitDepartmentProcessor;
  };

  return { addProcessor, loading, error };
}

export function useChangeVisitDepartmentProfile() {
  const [mutation, { loading, error }] = useMutation(
    CHANGE_VISIT_DEPARTMENT_PROFILE_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const changeVisitDepartmentProfile = async (
    visitDepartmentId: string,
    profileId?: string | null,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          visitDepartmentId,
          profileId: profileId || null,
        },
      });
      const payload = result.data?.changeVisitDepartmentProfile;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data
          ? mapGqlVisitDepartment(payload.data)
          : undefined,
      };
    } catch (err) {
      console.error("Change visit department profile error:", err);
      throw err;
    }
  };

  return { changeVisitDepartmentProfile, loading, error };
}

export function useRemoveVisitDepartmentProfile() {
  const [mutation, { loading, error }] = useMutation(
    REMOVE_VISIT_DEPARTMENT_PROFILE_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const removeVisitDepartmentProfile = async (
    visitDepartmentId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          visitDepartmentId,
        },
      });
      const payload = result.data?.removeVisitDepartmentProfile;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data
          ? mapGqlVisitDepartment(payload.data)
          : undefined,
      };
    } catch (err) {
      console.error("Remove visit department profile error:", err);
      throw err;
    }
  };

  return { removeVisitDepartmentProfile, loading, error };
}

export function useUpdateVisitDepartmentEncounterType() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_DEPARTMENT_ENCOUNTER_TYPE_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const updateEncounterType = async (
    visitDepartmentId: string,
    encounterType: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitDepartmentId, encounterType },
      });
      const payload = result.data?.updateVisitDepartmentEncounterType;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Update encounter type error:", err);
      throw err;
    }
  };

  return { updateEncounterType, loading, error };
}

export function useUpdateProductQuantity() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_DEPARTMENT_PRODUCT_QUANTITY_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const updateQuantity = async (
    visitDepartmentProductId: string,
    quantity: number,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            visitDepartmentProductId,
            quantity: parseFloat(quantity.toString()),
          },
        },
      });
      const payload = result.data?.updateVisitDepartmentProductQuantity;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Update product quantity error:", err);
      throw err;
    }
  };

  return { updateQuantity, loading, error };
}

const REMOVE_LAB_EXAM_PRODUCTS_MUTATION = gql`
  mutation RemoveLabExamProducts($visitDepartmentId: ID!, $labExaminationId: ID!) {
    removeLabExamProducts(visitDepartmentId: $visitDepartmentId, labExaminationId: $labExaminationId) {
      status
      message
    }
  }
`;

export function useRemoveLabExamProducts() {
  const [mutation, { loading, error }] = useMutation(REMOVE_LAB_EXAM_PRODUCTS_MUTATION, {
    refetchQueries: visitRefetchQueries,
    awaitRefetchQueries: true,
  });

  const removeLabExamProducts = async (visitDepartmentId: string, labExaminationId: string) => {
    const result = await mutation({
      variables: { visitDepartmentId, labExaminationId },
    });
    return result.data?.removeLabExamProducts;
  };

  return { removeLabExamProducts, loading, error };
}

export function useUpdateProductStatus() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_DEPARTMENT_PRODUCT_STATUS_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const updateStatus = async (
    visitDepartmentProductId: string,
    status: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            visitDepartmentProductId,
            status,
          },
        },
      });
      const payload = result.data?.updateVisitDepartmentProductStatus;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Update product status error:", err);
      throw err;
    }
  };

  return { updateStatus, loading, error };
}

export function useUpdateProductProcessor() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_DEPARTMENT_PRODUCT_PROCESSOR_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const updateProcessor = async (
    visitDepartmentProductId: string,
    processorId: string | null,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: {
          input: {
            visitDepartmentProductId,
            processorId,
          },
        },
      });
      const payload = result.data?.updateVisitDepartmentProductProcessor;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Update product processor error:", err);
      throw err;
    }
  };

  return { updateProcessor, loading, error };
}

export function useRemoveVisitDepartment() {
  const [mutation, { loading, error }] = useMutation(
    REMOVE_VISIT_DEPARTMENT_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const removeVisitDepartment = async (
    visitDepartmentId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { visitDepartmentId },
      });
      return result.data?.removeVisitDepartment;
    } catch (err) {
      console.error("Remove visit department error:", err);
      throw err;
    }
  };

  return { removeVisitDepartment, loading, error };
}

export function useUpdateVisitDepartmentEncounterDate() {
  const [mutation, { loading, error }] = useMutation(
    UPDATE_VISIT_DEPARTMENT_ENCOUNTER_DATE_MUTATION,
    {
      refetchQueries: visitRefetchQueries,
      awaitRefetchQueries: true,
    },
  );

  const updateEncounterDate = async (
    visitDepartmentId: string,
    encounterDate: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({
        variables: { input: { visitDepartmentId, encounterDate } },
      });
      const payload = result.data?.updateVisitDepartmentEncounterDate;
      return {
        status: payload?.status || "ERROR",
        message: payload?.message,
        data: payload?.data,
      };
    } catch (err) {
      console.error("Update department encounter date error:", err);
      throw err;
    }
  };

  return { updateEncounterDate, loading, error };
}
