"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Check } from "lucide-react";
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

import { useDebounce } from "@/hooks/use-debounce";

type InventoryAuditCondition = "good" | "worn" | "damaged";

interface InventoryAuditRecord {
  id: string;
  recordNumber: number;
  referenceNumber: string | null;
  serialNumber: string | null;
  condition: InventoryAuditCondition | null;
  notes: string | null;
  checkedAt: Date | null;
}

interface InventoryAuditRecordRowProps {
  record: InventoryAuditRecord;
  editable: boolean;
  onUpdate: (
    recordId: string,
    changes: {
      condition?: InventoryAuditCondition | null;
      notes?: string | null;
      checked?: boolean;
    },
  ) => Promise<void>;
}

export const InventoryAuditRecordRow = ({
  record,
  editable,
  onUpdate,
}: InventoryAuditRecordRowProps) => {
  const t = useTranslations("dashboard.products.inventoryReports.detail");
  const [condition, setCondition] = useState<InventoryAuditCondition | null>(record.condition);
  const [notes, setNotes] = useState(record.notes ?? "");
  const submittedNotes = useRef(record.notes ?? "");
  const notesDraft = useRef(record.notes ?? "");
  const notesDirty = useRef(false);
  const noteSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const debouncedNotes = useDebounce(notes, 500);
  const checked = record.checkedAt !== null;

  useEffect(() => {
    setCondition(record.condition);
  }, [record.condition]);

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

    if (!notesDirty.current || !editable) {
      setNotes(savedNotes);
      notesDraft.current = savedNotes;
      submittedNotes.current = savedNotes;
      notesDirty.current = false;
    }
  }, [editable, record.notes]);

  const saveNotes = useCallback(
    (value: string) => {
      const savedValue = record.notes ?? "";
      if (!editable) return;
      if (value === submittedNotes.current) {
        if (value === savedValue) notesDirty.current = false;
        return;
      }

      submittedNotes.current = value;
      const save = noteSaveQueue.current.then(() => onUpdate(record.id, { notes: value || null }));
      noteSaveQueue.current = save.catch(() => {});
      void save.catch(() => {
        if (submittedNotes.current === value) submittedNotes.current = savedValue;
      });
    },
    [editable, onUpdate, record.id, record.notes],
  );

  useEffect(() => {
    saveNotes(debouncedNotes);
  }, [debouncedNotes, saveNotes]);

  const handleConditionChange = (value: InventoryAuditCondition | null) => {
    setCondition(value);
    void onUpdate(record.id, { condition: value }).catch(() => {});
  };

  return (
    <div className="space-y-3 border-t p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium">{t("recordNumber", { number: record.recordNumber })}</p>
          <div className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
            {record.referenceNumber ? (
              <span>
                {t("reference")}: {record.referenceNumber}
              </span>
            ) : null}
            {record.serialNumber ? (
              <span>
                {t("serialNumber")}: {record.serialNumber}
              </span>
            ) : null}
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant={checked ? "default" : "outline"}
          disabled={!editable || (!checked && !condition)}
          onClick={() =>
            void onUpdate(record.id, {
              condition,
              checked: !checked,
            }).catch(() => {})
          }
        >
          <Check aria-hidden="true" />
          {checked ? t("undoCheck") : t("confirmCheck")}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t("condition")}</Label>
          <Select
            value={condition ?? undefined}
            onValueChange={handleConditionChange}
            disabled={!editable}
          >
            <SelectTrigger aria-label={t("condition")}>
              <SelectValue placeholder={t("chooseCondition")}>
                {condition ? t(condition) : null}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="good">{t("good")}</SelectItem>
              <SelectItem value="worn">{t("worn")}</SelectItem>
              <SelectItem value="damaged">{t("damaged")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`inventory-audit-note-${record.id}`}>{t("notes")}</Label>
          <Textarea
            id={`inventory-audit-note-${record.id}`}
            value={notes}
            maxLength={5000}
            disabled={!editable}
            onChange={(event) => {
              const value = event.target.value;
              notesDraft.current = value;
              notesDirty.current = true;
              setNotes(value);
            }}
            onBlur={() => saveNotes(notes)}
            placeholder={t("notes")}
            rows={2}
          />
        </div>
      </div>
    </div>
  );
};
