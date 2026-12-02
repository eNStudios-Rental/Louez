"use client";

import Image from "next/image";

import { useCallback, useEffect, useRef, useState } from "react";

import { Check, LoaderCircle, Upload, X } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { useImageUpload } from "@/hooks/use-image-upload";
import { useDebounce } from "@/hooks/use-debounce";

type InventoryAuditCondition = "good" | "worn" | "damaged" | "missing";
const emptyConditionValue = "empty";

const conditionColorClasses = {
  good: "text-green-700 dark:text-green-400",
  worn: "text-amber-700 dark:text-amber-400",
  damaged: "text-red-700 dark:text-red-400",
  missing: "text-muted-foreground",
} satisfies Record<InventoryAuditCondition, string>;

const isInventoryAuditCondition = (value: string | null): value is InventoryAuditCondition =>
  value === "good" || value === "worn" || value === "damaged" || value === "missing";

interface InventoryAuditRecord {
  id: string;
  recordNumber: number;
  referenceNumber: string | null;
  serialNumber: string | null;
  condition: InventoryAuditCondition | null;
  notes: string | null;
  photoUrls: string[];
  checkedAt: Date | null;
}

interface InventoryAuditRecordRowProps {
  record: InventoryAuditRecord;
  editable: boolean;
  highlighted: boolean;
  onUpdate: (
    recordId: string,
    changes: {
      condition?: InventoryAuditCondition | null;
      notes?: string | null;
      photoUrls?: string[];
      checked?: boolean;
    },
  ) => Promise<void>;
}

export const InventoryAuditRecordRow = ({
  record,
  editable,
  highlighted,
  onUpdate,
}: InventoryAuditRecordRowProps) => {
  const t = useTranslations("dashboard.products.inventoryReports.detail");
  const [condition, setCondition] = useState<InventoryAuditCondition | null>(record.condition);
  const [notes, setNotes] = useState(record.notes ?? "");
  const [photoUrls, setPhotoUrls] = useState(record.photoUrls);
  const [isConditionSaving, setIsConditionSaving] = useState(false);
  const [isPhotoSaving, setIsPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const submittedNotes = useRef(record.notes ?? "");
  const notesDraft = useRef(record.notes ?? "");
  const notesDirty = useRef(false);
  const noteSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const debouncedNotes = useDebounce(notes, 500);
  const { uploadImage, deleteImage } = useImageUpload("inventory-audit");
  const checked = record.checkedAt !== null;
  const canEdit = editable && !checked;

  useEffect(() => {
    setCondition(record.condition);
  }, [record.condition]);

  useEffect(() => {
    setPhotoUrls(record.photoUrls);
  }, [record.photoUrls]);

  useEffect(() => {
    notesDraft.current = notes;
  }, [notes]);

  useEffect(() => {
    const savedNotes = record.notes ?? "";
    if (savedNotes === notesDraft.current) {
      submittedNotes.current = savedNotes;
      notesDirty.current = false;
      return;
    }

    if (!notesDirty.current || !canEdit) {
      setNotes(savedNotes);
      notesDraft.current = savedNotes;
      submittedNotes.current = savedNotes;
      notesDirty.current = false;
    }
  }, [canEdit, record.notes]);

  const saveNotes = useCallback(
    (value: string) => {
      const savedValue = record.notes ?? "";
      if (!canEdit) return Promise.resolve();
      if (value === submittedNotes.current) {
        if (value === savedValue) notesDirty.current = false;
        return Promise.resolve();
      }

      submittedNotes.current = value;
      const save = noteSaveQueue.current.then(() => onUpdate(record.id, { notes: value || null }));
      noteSaveQueue.current = save.catch(() => {});
      void save.catch(() => {
        if (submittedNotes.current === value) submittedNotes.current = savedValue;
      });
      return save;
    },
    [canEdit, onUpdate, record.id, record.notes],
  );

  useEffect(() => {
    void saveNotes(debouncedNotes);
  }, [debouncedNotes, saveNotes]);

  const handleConditionChange = async (value: InventoryAuditCondition | null) => {
    setCondition(value);
    setIsConditionSaving(true);
    try {
      await onUpdate(record.id, { condition: value });
    } catch {
      setCondition(record.condition);
    } finally {
      setIsConditionSaving(false);
    }
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    if (files.length > 5 - photoUrls.length) {
      setPhotoError(t("photosLimit"));
      return;
    }

    setPhotoError(null);
    setIsPhotoSaving(true);
    try {
      let nextPhotoUrls = photoUrls;
      for (const file of Array.from(files)) {
        const uploaded = await uploadImage(file);
        nextPhotoUrls = [...nextPhotoUrls, uploaded.url];
        try {
          await onUpdate(record.id, { photoUrls: nextPhotoUrls });
          setPhotoUrls(nextPhotoUrls);
        } catch (error) {
          await deleteImage(uploaded.url);
          throw error;
        }
      }
    } catch {
      setPhotoError(t("photoUploadError"));
    } finally {
      setIsPhotoSaving(false);
    }
  };

  const removePhoto = async (url: string) => {
    const nextPhotoUrls = photoUrls.filter((photoUrl) => photoUrl !== url);
    setPhotoError(null);
    setIsPhotoSaving(true);
    try {
      await onUpdate(record.id, { photoUrls: nextPhotoUrls });
      setPhotoUrls(nextPhotoUrls);
      try {
        await deleteImage(url);
      } catch {
        setPhotoError(t("photoDeleteError"));
      }
    } catch {
      setPhotoError(t("photoUploadError"));
    } finally {
      setIsPhotoSaving(false);
    }
  };

  const handleCheck = async () => {
    if (checked) {
      await onUpdate(record.id, { checked: false });
      return;
    }

    try {
      await saveNotes(notes);
      await onUpdate(record.id, { checked: true });
    } catch {
      return;
    }
  };

  return (
    <div
      id={`inventory-audit-record-${record.id}`}
      className={cn(
        "space-y-3 border-t p-3 transition-colors sm:p-4",
        highlighted && "bg-primary/10 ring-2 ring-inset ring-primary",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium">
            {record.referenceNumber ?? t("recordNumber", { number: record.recordNumber })}
          </p>
          {record.serialNumber ? (
            <p className="text-muted-foreground text-xs">
              {t("serialNumber")}: {record.serialNumber}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant={checked ? "default" : "outline"}
          disabled={!editable || (!checked && (!condition || isConditionSaving || isPhotoSaving))}
          onClick={() => void handleCheck().catch(() => {})}
        >
          <Check aria-hidden="true" />
          {checked ? t("undoCheck") : t("confirmCheck")}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t("condition")}</Label>
          <Select
            value={condition ?? emptyConditionValue}
            onValueChange={(value) => {
              if (value === emptyConditionValue) {
                void handleConditionChange(null);
              } else if (isInventoryAuditCondition(value)) {
                void handleConditionChange(value);
              }
            }}
            disabled={!canEdit || isConditionSaving}
          >
            <SelectTrigger aria-label={t("condition")}>
              <SelectValue
                placeholder={t("chooseCondition")}
                className={condition ? conditionColorClasses[condition] : "text-muted-foreground"}
              >
                {condition ? t(condition) : t("chooseCondition")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="good">
                <span className={conditionColorClasses.good}>{t("good")}</span>
              </SelectItem>
              <SelectItem value="worn">
                <span className={conditionColorClasses.worn}>{t("worn")}</span>
              </SelectItem>
              <SelectItem value="damaged">
                <span className={conditionColorClasses.damaged}>{t("damaged")}</span>
              </SelectItem>
              <SelectItem value="missing">
                <span className={conditionColorClasses.missing}>{t("missing")}</span>
              </SelectItem>
              <SelectItem value={emptyConditionValue} aria-label={t("clearCondition")}>
                <span className="text-muted-foreground">—</span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`inventory-audit-note-${record.id}`}>{t("notes")}</Label>
          <Textarea
            id={`inventory-audit-note-${record.id}`}
            value={notes}
            maxLength={5000}
            disabled={!canEdit}
            className="[&_[data-slot=textarea]]:min-h-9 [&_[data-slot=textarea]]:resize-none max-sm:[&_[data-slot=textarea]]:min-h-9"
            onChange={(event) => {
              const value = event.target.value;
              notesDraft.current = value;
              notesDirty.current = true;
              setNotes(value);
            }}
            onBlur={() => void saveNotes(notes)}
            placeholder={t("notes")}
            rows={1}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label>{t("photoAttachment")}</Label>
          {photoUrls.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {photoUrls.map((url, index) => (
                <div key={url} className="relative size-20 overflow-hidden rounded-md border">
                  <a href={url} target="_blank" rel="noreferrer" aria-label={t("attachmentPhoto")}>
                    <Image
                      src={url}
                      alt={t("attachmentPhoto")}
                      width={80}
                      height={80}
                      unoptimized
                      className="size-20 object-cover"
                    />
                  </a>
                  {canEdit ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="destructive"
                      className="absolute end-1 top-1 size-6"
                      aria-label={t("removePhoto", { number: index + 1 })}
                      disabled={isPhotoSaving}
                      onClick={() => void removePhoto(url)}
                    >
                      <X aria-hidden="true" className="size-3" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          {canEdit && photoUrls.length < 5 ? (
            <div>
              <input
                id={`inventory-audit-photo-${record.id}`}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                multiple
                disabled={isPhotoSaving}
                className="sr-only"
                onChange={(event) => {
                  void handlePhotoUpload(event.target.files);
                  event.target.value = "";
                }}
              />
              <Label
                htmlFor={`inventory-audit-photo-${record.id}`}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"
              >
                {isPhotoSaving ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Upload aria-hidden="true" className="size-4" />
                )}
                {isPhotoSaving ? t("uploadingPhoto") : t("addPhoto")}
              </Label>
            </div>
          ) : null}
          {photoError ? (
            <p role="alert" className="text-destructive text-sm">
              {photoError}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
};
