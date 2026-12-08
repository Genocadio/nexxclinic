// Form Builder – core types and localStorage persistence
// Not department-based. Forms are identified only by id and name.

export type BlockType =
  | "heading1"
  | "heading2"
  | "heading3"
  | "paragraph"
  | "divider"
  | "spacer"
  | "text_input"
  | "textarea_input"
  | "number_input"
  | "date_input"
  | "checkbox_single"
  | "checkbox_group"
  | "radio_group"
  | "select_input"
  | "signature"
  | "table"
  | "diagnostic_record"
  | "hypothesis_record"
  | "medication_full"
  | "medication_mini"
  | "lab_record"
  | "product_listener"
  | "orders_listener"
  | "symptom_listener"
  | "layout"
  | "media_embed"
  | "file_upload";

export interface FormBlock {
  id: string;
  type: BlockType;
  /** Raw text content for heading/paragraph. Supports {{placeholder_key}} tokens. */
  content?: string;
  /** Text alignment for heading/paragraph */
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** Label for input-type blocks */
  label?: string;
  /** Input placeholder hint */
  placeholder?: string;
  required?: boolean;
  /** Minimum characters or digits required for the field to be valid */
  minChars?: number;
  /** Options list for checkbox_group, radio_group, select_input */
  options?: string[];
  /** Table config */
  tableRows?: number;
  tableCols?: number;
  tableHeaders?: string[];
  /** Spacer height in px */
  height?: number;

  // ── Paragraph inline answer fields ──
  /** Answer fields embedded in paragraph content as [[field_id]] tokens */
  inlineFields?: InlineAnswerField[];

  // ── Table answer mode ──
  /** Column indices (0-based) that accept user answers in fill mode */
  tableAnswerColumns?: number[];
  /** Per-cell static text content [row][col] — displayed in non-answer cells */
  tableStaticContent?: string[][];
  /** Per-cell rich content for the Word-like table editor (supersedes tableStaticContent/tableAnswerColumns) */
  tableCells?: TableCell[][];
  /** Columns for the layout block */
  layoutColumns?: LayoutColumn[];

  /** Lab record layout */
  labLayout?: "valueUnit" | "result";
  /** Lab record row definitions */
  labRows?: LabRow[];
  /** Product listener — center the Add button */
  productListenerCenter?: boolean;
  /** Orders listener — department scope ("all" | "single" | "selected") */
  ordersListenerScope?: "all" | "single" | "selected";
  /** Orders listener — selected department IDs (for "single" or "selected") */
  ordersListenerDepartmentIds?: string[];
  /** Orders listener — allow adding new orders */
  ordersListenerAllowAdd?: boolean;
  /** Orders listener — allow removing pending orders */
  ordersListenerAllowRemove?: boolean;
  /** Orders listener — show pending/in-progress orders */
  ordersListenerShowPending?: boolean;
  /** Orders listener — show released lab results */
  ordersListenerShowResults?: boolean;
  /** Orders listener — show cancelled/not-done items */
  ordersListenerShowCancelled?: boolean;
  /** Orders listener — auto-refresh on live SSE updates */
  ordersListenerLiveUpdates?: boolean;
  /** Optional condition that controls whether this block is shown at fill-time */
  conditionalRendering?: BlockConditional;

  // ── Media embed (static image inserted into form content) ──
  /** Public URL of the inserted image */
  mediaUrl?: string;
  /** Storage path for the image in Supabase */
  mediaPath?: string;
  /** Caption shown below image */
  mediaCaption?: string;
  /** Display width: "sm" | "md" | "lg" | "full" */
  mediaWidth?: "sm" | "md" | "lg" | "full";

  // ── File upload answer field ──
  /**
   * Which file types are allowed:
   * - "images" → image/*
   * - "images_videos" → image/*, video/*
   * - "documents" → .pdf,.doc,.docx,.txt,.xlsx,.csv
   * - "all" → *
   */
  uploadMode?: "images" | "images_videos" | "documents" | "all";
  /** Allow multiple file uploads */
  uploadMultiple?: boolean;
  /** Max number of files (only relevant if uploadMultiple = true) */
  uploadMaxFiles?: number;
}

export interface LabRow {
  id: string;
  name: string;
  unitMode: "dropdown" | "none";
  unitOptions: string[];
  defaultUnit?: string;
  resultOptions: string[];
}

// ─── Conditional rendering ────────────────────────────────────────────────────

export type ConditionalConditionType =
  | "notEmpty" // field has any value
  | "equals" // value strictly equals a string
  | "checked" // single checkbox is ticked
  | "includes" // array/string includes a value
  | "hasItem"; // product listener has a matching item

export interface BlockConditional {
  /** ID of the block whose value drives the condition */
  dependsOn: string;
  condition: ConditionalConditionType;
  /** For 'equals', 'includes', 'hasItem' (item ID or filter string) */
  value?: string;
  /** For 'hasItem' — filter by product type */
  itemType?: "action" | "consumable";
  /** Human-friendly label for display summary (e.g. product name) */
  itemLabel?: string;
}

// ─── Inline answer fields (for paragraph blocks) ──────────────────────────

/** Field types that can be embedded inline in paragraph text */
export type InlineFieldType =
  | "text"
  | "textarea"
  | "date"
  | "number"
  | "select";

/** Visual width hint for inline answer fields */
export type InlineFieldWidth = "xs" | "sm" | "md" | "lg" | "full";

/**
 * An answer field embedded in paragraph content as a [[field_id]] token.
 * The clinician fills this in at consultation time.
 */
export interface InlineAnswerField {
  id: string;
  fieldType: InlineFieldType;
  placeholder?: string;
  /** Options list for select type */
  options?: string[];
  required?: boolean;
  /** Minimum characters or digits required */
  minChars?: number;
  width?: InlineFieldWidth;
  /** Optional condition — field only shown when a parent block condition is met */
  conditionalRendering?: BlockConditional;
}

// ─── Layout columns ─────────────────────────────────────────────────────────

/** A single column inside a layout block, containing its own blocks. */
export interface LayoutColumn {
  id: string;
  blocks: FormBlock[];
}

/** Rich cell definition for Word-like table editing */
export interface TableCell {
  content?: string;
  inlineFields?: InlineAnswerField[];
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
}

export type FormTemplateType =
  | "consultation"
  | "ophthalmology"
  | "consent"
  | "referral"
  | "discharge"
  | "report"
  | "custom";

export interface FormTheme {
  primaryColor?: string;
  logoUrl?: string;
  logoPlacement?: "left" | "center" | "right" | "none";
  fontFamily?: string;
}

export interface SavedForm {
  id: string;
  name: string;
  type: FormTemplateType;
  category?: string;
  version?: number;
  isPublished?: boolean;
  parentId?: string;
  description?: string;
  blocks: FormBlock[];
  theme?: FormTheme;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "nexxclinic_formbuilder_v1";

function read(): SavedForm[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(forms: SavedForm[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(forms));
}

export function fbGetAllForms(): SavedForm[] {
  return read().sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function fbGetForm(id: string): SavedForm | null {
  return read().find((f) => f.id === id) ?? null;
}

export function fbSaveForm(
  form: Omit<SavedForm, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
    createNewVersion?: boolean;
  },
): SavedForm {
  const all = read();
  const now = new Date().toISOString();

  if (form.id && !form.createNewVersion) {
    const existing = all.find((f) => f.id === form.id);
    const updated: SavedForm = {
      ...form,
      id: form.id,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      version: form.version ?? existing?.version ?? 1,
    };
    delete (updated as any).createNewVersion;
    write(
      existing
        ? all.map((f) => (f.id === form.id ? updated : f))
        : [...all, updated],
    );
    return updated;
  }

  // New form or new version
  const parentId = form.createNewVersion ? form.id : undefined;
  const version = form.createNewVersion
    ? (all.find((f) => f.id === form.id)?.version ?? 0) + 1
    : (form.version ?? 1);

  const created: SavedForm = {
    ...form,
    id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    parentId,
    version,
    createdAt: now,
    updatedAt: now,
  };
  delete (created as any).createNewVersion;
  write([...all, created]);
  return created;
}

export function fbDeleteForm(id: string): void {
  write(read().filter((f) => f.id !== id));
}

export function fbDuplicateForm(id: string): SavedForm | null {
  const form = fbGetForm(id);
  if (!form) return null;
  return fbSaveForm({
    ...form,
    id: undefined,
    name: `${form.name} (Copy)`,
    blocks: form.blocks.map((b) => ({ ...b, id: fbGenId() })),
  });
}

export function fbGenId(): string {
  return `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

/** Create a minimal blank block of the given type */
export function fbMakeBlock(type: BlockType): FormBlock {
  const id = fbGenId();
  switch (type) {
    case "heading1":
    case "heading2":
    case "heading3":
    case "paragraph":
      return { id, type, content: "" };
    case "divider":
      return { id, type };
    case "spacer":
      return { id, type, height: 32 };
    case "text_input":
      return {
        id,
        type,
        label: "Text field",
        placeholder: "",
        required: false,
      };
    case "textarea_input":
      return { id, type, label: "Text area", placeholder: "", required: false };
    case "number_input":
      return {
        id,
        type,
        label: "Number field",
        placeholder: "",
        required: false,
      };
    case "date_input":
      return { id, type, label: "Date field", required: false };
    case "checkbox_single":
      return {
        id,
        type,
        label: "I agree to the above statement",
        required: false,
      };
    case "checkbox_group":
      return {
        id,
        type,
        label: "Select all that apply",
        options: ["Option A", "Option B", "Option C"],
        required: false,
      };
    case "radio_group":
      return {
        id,
        type,
        label: "Select one option",
        options: ["Option A", "Option B", "Option C"],
        required: false,
      };
    case "select_input":
      return {
        id,
        type,
        label: "Select",
        options: ["Option A", "Option B", "Option C"],
        required: false,
      };
    case "signature":
      return { id, type, label: "Signature" };
    case "table":
      return {
        id,
        type,
        tableRows: 3,
        tableCols: 3,
        tableCells: Array.from({ length: 3 }, () =>
          Array.from({ length: 3 }, () => ({})),
        ),
      };
    case "layout":
      return {
        id,
        type,
        layoutColumns: [
          { id: fbGenId(), blocks: [] },
          { id: fbGenId(), blocks: [] },
        ],
      };
    case "diagnostic_record":
      return {
        id,
        type,
        label: "Diagnoses",
        placeholder: "Search disease or ICD-11 code…",
        required: false,
      };
    case "hypothesis_record":
      return {
        id,
        type,
        label: "Hypotheses",
        placeholder: "Search disease or ICD-11 code…",
        required: false,
      };
    case "medication_full":
      return {
        id,
        type,
        label: "Medications",
        placeholder: "Medication name…",
        required: false,
      };
    case "medication_mini":
      return {
        id,
        type,
        label: "Medications",
        placeholder: "Medication name…",
        required: false,
      };
    case "lab_record":
      return {
        id,
        type,
        label: "Lab Results",
        labLayout: "valueUnit" as const,
        labRows: [
          {
            id: fbGenId(),
            name: "Result 1",
            unitMode: "dropdown" as const,
            unitOptions: ["mg/dL", "mmol/L", "g/dL"],
            defaultUnit: "mg/dL",
            resultOptions: ["+ve", "-ve"],
          },
          {
            id: fbGenId(),
            name: "Result 2",
            unitMode: "dropdown" as const,
            unitOptions: ["mg/dL", "mmol/L", "g/dL"],
            defaultUnit: "mg/dL",
            resultOptions: ["+ve", "-ve"],
          },
          {
            id: fbGenId(),
            name: "Result 3",
            unitMode: "dropdown" as const,
            unitOptions: ["mg/dL", "mmol/L", "g/dL"],
            defaultUnit: "mg/dL",
            resultOptions: ["+ve", "-ve"],
          },
        ],
        required: false,
      };
    case "product_listener":
      return {
        id,
        type,
        label: "Add Product / Procedure",
        productListenerCenter: false,
      };
    case "orders_listener":
      return {
        id,
        type,
        label: "Orders & Lab Results",
        ordersListenerScope: "all",
        ordersListenerDepartmentIds: [],
        ordersListenerAllowAdd: true,
        ordersListenerAllowRemove: true,
        ordersListenerShowPending: true,
        ordersListenerShowResults: true,
        ordersListenerShowCancelled: true,
        ordersListenerLiveUpdates: true,
      };
    case "symptom_listener":
      return {
        id,
        type,
        label: "Signs and symptoms",
        placeholder: "Search or enter a sign or symptom…",
        required: false,
      };
    case "media_embed":
      return { id, type, mediaUrl: "", mediaWidth: "md", align: "center" };
    case "file_upload":
      return {
        id,
        type,
        label: "Upload Files",
        required: false,
        uploadMode: "images",
        uploadMultiple: false,
      };
    default:
      return { id, type };
  }
}
