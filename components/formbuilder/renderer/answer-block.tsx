"use client";

import React from "react";
import { IntelDatePicker } from "@/components/ui/intel-date-picker";
import type { AnswerBlockProps } from "./types";
import {
  ChoiceGroup,
  FieldShell,
  SignatureCanvas,
} from "./field-renderers";
import { DiagnosticAnswerBlock, HypothesisAnswerBlock, LabAnswerBlock, MedFullAnswerBlock, MedMiniAnswerBlock, ProductListenerAnswerBlock, SymptomListenerAnswerBlock } from "./medical-answer-blocks";
import { OrdersListenerField, serializeOrdersListenerConfig } from "@/components/consultation/orders-listener-field";
import { isBlockViolating, getBlockErrorMessage, shouldRenderBlock, replacePlaceholders } from "./utils";
import { FileUploadAnswerBlock, type UploadedAnswerFile } from "./file-upload-block";
import { getMediaUrl } from "@/lib/media-url";
import {
  LayoutAnswerBlock,
  ParagraphAnswerBlock,
  TableAnswerBlock,
} from "./layout-answer-blocks";


export function AnswerBlock({
  block,
  answers,
  onAnswerChange,
  showErrors,
  inlineAnswers,
  onInlineChange,
  edit,
  context,
  blockHandlers,
  getBlockHandlers,
  allBlocks,
}: AnswerBlockProps) {
  if (!shouldRenderBlock(block, answers, getBlockHandlers, allBlocks)) return null;

  const ctx = context ?? { doctor: null, clinicProfile: null };
  const content = replacePlaceholders(block.content ?? "", ctx);

  const val = answers[block.id] ?? (block.type === "checkbox_group" ? [] : "");
  const isError = showErrors && isBlockViolating(block, answers, blockHandlers);
  const errorMessage = isError
    ? getBlockErrorMessage(block, answers, blockHandlers)
    : undefined;
  const alignClass =
    block.align === "center"
      ? "text-center"
      : block.align === "right"
        ? "text-right"
        : "text-left";
  const styleClass = [
    block.bold ? "font-bold" : "",
    block.italic ? "italic" : "",
    block.underline ? "underline" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const inputBase = `w-full rounded-md px-3 py-2 text-sm transition-all duration-150 shadow-xs placeholder:text-muted-foreground/60 ${
    isError
      ? "border border-red-400 ring-2 ring-red-400/20 bg-red-50/50 dark:bg-red-950/30 text-foreground"
      : edit
        ? "border border-slate-300 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-900/80 text-foreground hover:bg-slate-100/70 dark:hover:bg-slate-900 focus:bg-background dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
        : "border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 text-foreground"
  }`;

  switch (block.type) {
    case "heading1":
      return (
        <h1
          className={`text-3xl font-bold leading-tight my-4 ${alignClass} ${styleClass}`}
        >
          {content}
        </h1>
      );
    case "heading2":
      return (
        <h2
          className={`text-xl font-semibold leading-snug mt-6 mb-2 ${alignClass} ${styleClass}`}
        >
          {content}
        </h2>
      );
    case "heading3":
      return (
        <h3
          className={`text-base font-semibold leading-snug mt-4 mb-1.5 ${alignClass} ${styleClass}`}
        >
          {content}
        </h3>
      );
    case "divider":
      return <hr className="border-t-2 border-border my-4" />;
    case "spacer":
      return <div style={{ height: block.height ?? 32 }} />;
    case "paragraph":
      return (
        <ParagraphAnswerBlock
          {...{
            block: { ...block, content },
            inlineAnswers,
            onInlineChange,
            showErrors,
            alignClass,
            styleClass,
            edit,
          }}
        />
      );
    case "text_input":
      return (
        <FieldShell
          label={block.label}
          required={block.required}
          error={errorMessage}
        >
          {edit ? (
            <input
              type="text"
              className={inputBase}
              placeholder={block.placeholder || ""}
              value={(val as string) ?? ""}
              onChange={(e) => onAnswerChange(block.id, e.target.value)}
            />
          ) : (
            <div className={`${inputBase} min-h-9 flex items-center`}>
              {(val as string) || "—"}
            </div>
          )}
        </FieldShell>
      );
    case "textarea_input":
      return (
        <FieldShell
          label={block.label}
          required={block.required}
          error={errorMessage}
        >
          {edit ? (
            <textarea
              rows={4}
              className={`${inputBase} resize-y min-h-[4.5rem]`}
              placeholder={block.placeholder || ""}
              value={(val as string) ?? ""}
              onChange={(e) => onAnswerChange(block.id, e.target.value)}
            />
          ) : (
            <div className={`${inputBase} min-h-[4.5rem] whitespace-pre-wrap`}>
              {(val as string) || "—"}
            </div>
          )}
        </FieldShell>
      );
    case "number_input":
      return (
        <FieldShell
          label={block.label}
          required={block.required}
          error={errorMessage}
        >
          {edit ? (
            <input
              type="number"
              className={`${inputBase} w-36`}
              placeholder={block.placeholder || "0"}
              value={(val as string) ?? ""}
              onChange={(e) => onAnswerChange(block.id, e.target.value)}
            />
          ) : (
            <div className={`${inputBase} w-36`}>
              {(val as string) || "—"}
            </div>
          )}
        </FieldShell>
      );
    case "date_input":
      return (
        <FieldShell
          label={block.label}
          required={block.required}
          error={errorMessage}
        >
          {edit ? (
            <IntelDatePicker
              className="w-44"
              value={(val as string) ?? ""}
              onChange={(date) => onAnswerChange(block.id, date)}
            />
          ) : (
            <div className={`${inputBase} w-44`}>{(val as string) || "—"}</div>
          )}
        </FieldShell>
      );
    case "checkbox_single":
      return (
        <div
          className={`my-2 flex items-start gap-2.5 p-2.5 rounded-lg border transition-all ${
            isError
              ? "border-red-400 ring-2 ring-red-400/20 bg-red-50/50 dark:bg-red-950/30"
              : Boolean(val)
                ? "border-primary/40 bg-primary/5 dark:bg-primary/10 shadow-xs"
                : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:bg-slate-100/70 dark:hover:bg-slate-900"
          }`}
        >
          <input
            type="checkbox"
            id={`chk_${block.id}`}
            checked={Boolean(val)}
            onChange={(e) => onAnswerChange(block.id, e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-2 border-slate-300 dark:border-slate-600 accent-primary cursor-pointer disabled:cursor-default"
            disabled={!edit}
          />
          <label
            htmlFor={`chk_${block.id}`}
            className="text-sm font-medium text-foreground cursor-pointer flex-1"
          >
            {block.label}
            {block.required && <span className="text-red-500 ml-1">*</span>}
          </label>
        </div>
      );
    case "checkbox_group":
      return (
        <ChoiceGroup
          type="checkbox"
          block={block}
          value={Array.isArray(val) ? (val as string[]) : []}
          isError={isError}
          edit={edit}
          onChange={(next) => onAnswerChange(block.id, next)}
        />
      );
    case "radio_group":
      return (
        <ChoiceGroup
          type="radio"
          block={block}
          value={(val as string) ?? ""}
          isError={isError}
          edit={edit}
          onChange={(next) => onAnswerChange(block.id, next)}
        />
      );
    case "select_input":
      return (
        <FieldShell
          label={block.label}
          required={block.required}
          error={isError ? "Please select an option." : undefined}
        >
          {edit ? (
            <select
              className={`${inputBase} max-w-xs`}
              value={(val as string) ?? ""}
              onChange={(e) => onAnswerChange(block.id, e.target.value)}
            >
              <option value="">Select an option…</option>
              {(block.options ?? []).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          ) : (
            <div className={`${inputBase} max-w-xs`}>
              {(val as string) || "—"}
            </div>
          )}
        </FieldShell>
      );
    case "signature":
      return (
        <div className="my-3">
          <p className="text-sm leading-5 font-medium mb-1.5">
            {block.label ?? "Signature"}
            {block.required && <span className="text-red-500 ml-1">*</span>}
          </p>
          <div className="max-w-xs">
            <SignatureCanvas
              value={(val as string) ?? ""}
              onChange={(v) => onAnswerChange(block.id, v)}
              isError={isError}
              edit={edit}
            />
          </div>
          {isError && (
            <p className="text-xs text-red-500 mt-1">Signature is required.</p>
          )}
        </div>
      );
    case "table":
      return (
        <TableAnswerBlock
          {...{
            block,
            showErrors,
            inlineAnswers,
            onInlineChange,
            edit,
            context: ctx,
          }}
        />
      );
    case "diagnostic_record":
      return (
        <DiagnosticAnswerBlock
          block={block}
          value={Array.isArray(val) ? (val as any[]) : []}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
          handlers={blockHandlers}
        />
      );
    case "hypothesis_record":
      return (
        <HypothesisAnswerBlock
          block={block}
          value={Array.isArray(val) ? (val as any[]) : []}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
          handlers={blockHandlers}
        />
      );
    case "medication_full":
      return (
        <MedFullAnswerBlock
          block={block}
          value={(val as any[]) ?? []}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
          handlers={blockHandlers}
        />
      );
    case "medication_mini":
      return (
        <MedMiniAnswerBlock
          block={block}
          value={(val as any[]) ?? []}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
          handlers={blockHandlers}
        />
      );
    case "lab_record":
      return (
        <LabAnswerBlock
          block={block}
          value={(val as Record<string, any>) ?? {}}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
        />
      );
    case "product_listener":
      return (
        <ProductListenerAnswerBlock
          block={block}
          value={(val as any[]) ?? []}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
          handlers={blockHandlers}
        />
      );
    case "orders_listener": {
      const cfgTokens = serializeOrdersListenerConfig({
        scope: block.ordersListenerScope || "all",
        departmentIds: block.ordersListenerDepartmentIds || [],
        allowAdd: block.ordersListenerAllowAdd !== false,
        allowRemove: block.ordersListenerAllowRemove !== false,
        showPending: block.ordersListenerShowPending !== false,
        showResults: block.ordersListenerShowResults !== false,
        showCancelled: block.ordersListenerShowCancelled !== false,
        liveUpdates: block.ordersListenerLiveUpdates !== false,
      }).split("\n");
      return (
        <OrdersListenerField
          visitId={blockHandlers?.visitId}
          visitDepartmentId={blockHandlers?.visitDepartmentId}
          readOnly={!edit || Boolean(blockHandlers?.productsLocked)}
          options={cfgTokens}
          label={block.label}
        />
      );
    }
    case "symptom_listener":
      return (
        <SymptomListenerAnswerBlock
          block={block}
          value={Array.isArray(val) ? (val as any[]) : []}
          onChange={(v: any) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
          handlers={blockHandlers}
        />
      );
    case "media_embed": {
      const widthClass =
        block.mediaWidth === "sm"
          ? "max-w-xs"
          : block.mediaWidth === "lg"
            ? "max-w-lg"
            : block.mediaWidth === "full"
              ? "w-full"
              : "max-w-sm";
      const mediaAlignClass =
        block.align === "center"
          ? "mx-auto"
          : block.align === "right"
            ? "ml-auto"
            : "";
      if (!block.mediaUrl) return null;
      return (
        <figure
          className={`my-4 ${block.align === "center" ? "text-center" : block.align === "right" ? "text-right" : "text-left"}`}
        >
          <img
            src={getMediaUrl(block.mediaUrl)}
            alt={block.mediaCaption || ""}
            className={`${widthClass} ${mediaAlignClass} rounded-md`}
          />
          {block.mediaCaption && (
            <figcaption className="text-xs text-muted-foreground mt-1.5">
              {block.mediaCaption}
            </figcaption>
          )}
        </figure>
      );
    }
    case "file_upload":
      return (
        <FileUploadAnswerBlock
          block={block}
          value={(val as UploadedAnswerFile[]) ?? []}
          onChange={(v) => onAnswerChange(block.id, v)}
          isError={isError}
          edit={edit}
        />
      );
    case "layout":
      return (
        <LayoutAnswerBlock
          block={block}
          answers={answers}
          onAnswerChange={onAnswerChange}
          showErrors={showErrors}
          inlineAnswers={inlineAnswers}
          onInlineChange={onInlineChange}
          edit={edit}
          context={ctx}
          getBlockHandlers={getBlockHandlers}
          allBlocks={allBlocks}
        />
      );
    default:
      return null;
  }
}
