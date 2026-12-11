"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HiBars3 } from "react-icons/hi2";
import { portfolioImage } from "../../services/portfolio-image";
import { newItem, objectValue, type Field } from "./editor-fields";

type Path = (string | number)[];
type Change = (path: Path, value: unknown) => void;

function itemLabel(value: unknown, fallback: string) {
  if (typeof value === "string") return value.trim().slice(0, 64) || fallback;
  const item = objectValue(value);
  const label = item.title || item.name || item.role || item.label || item.institute || item.link;
  return typeof label === "string" && label ? label : fallback;
}

export function updateField(value: unknown, [key, ...rest]: Path, replacement: unknown): unknown {
  if (key === undefined) return replacement;
  if (Array.isArray(value) && typeof key === "number") {
    return value.map((item, index) => index === key ? updateField(item, rest, replacement) : item);
  }
  const object = objectValue(value);
  return { ...object, [key]: updateField(object[key], rest, replacement) };
}

interface EditorProps {
  fields: Record<string, Field>;
  value: unknown;
  path?: Path;
  onChange: Change;
  onUpload: (path: Path, file: File) => void;
  uploadsEnabled: boolean;
}

export default function PortfolioEditor({ fields, value, path = [], ...actions }: EditorProps) {
  const object = objectValue(value);
  return (
    <div className="admin-field-grid">
      {Object.entries(fields).map(([key, field]) => (
        <FieldEditor key={key} field={field} value={object[key]} path={[...path, key]} {...actions} />
      ))}
    </div>
  );
}

function FieldEditor({ field, value, path, onChange, onUpload, uploadsEnabled }:
  Omit<EditorProps, "fields" | "path"> & { field: Field; path: Path }) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const set = (next: unknown) => onChange(path, next);
  const current = typeof value === "string" ? value : "";
  if (field.kind === "id") return null;

  if (field.kind === "group") {
    return (
      <fieldset className="admin-field-group">
        <legend>{field.label}</legend>
        <PortfolioEditor fields={field.fields} value={value} path={path} onChange={onChange} onUpload={onUpload} uploadsEnabled={uploadsEnabled} />
      </fieldset>
    );
  }

  if (field.kind === "list") {
    return <SortableFieldList field={field} value={value} path={path} onChange={onChange} onUpload={onUpload} uploadsEnabled={uploadsEnabled} />;
  }

  if (field.kind === "checkbox") {
    return <label className="admin-checkbox"><input type="checkbox" checked={value === true} onChange={(event) => set(event.target.checked)} />{field.label}</label>;
  }

  const preview = field.kind === "image" ? portfolioImage(current, field.area) : undefined;
  return (
    <div className={`admin-field ${field.kind === "image" || (field.kind === "text" && field.multiline) ? "admin-field-wide" : ""}`}>
      <label htmlFor={id}>{field.label}</label>
      {field.kind === "choice" ? (
        <select id={id} value={current} onChange={(event) => set(event.target.value)}>
          {field.options.map((option) => <option key={option}>{option}</option>)}
        </select>
      ) : field.kind === "text" && field.multiline ? (
        <textarea id={id} rows={3} value={current} onChange={(event) => set(event.target.value)} />
      ) : (
        <input id={id} type="text" value={current} onChange={(event) => set(event.target.value)} />
      )}
      {field.kind === "image" && (
        <div className="admin-image-tools">
          {preview && <img src={preview} alt={`${field.label} preview`} loading="lazy" />}
          <button type="button" className="admin-small" aria-label={`Upload image for ${field.label.toLowerCase()}`}
            disabled={!uploadsEnabled} onClick={() => fileInput.current?.click()}>
            Upload image
          </button>
          <input ref={fileInput} type="file" hidden
            disabled={!uploadsEnabled} accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) onUpload(path, file);
            }} />
        </div>
      )}
    </div>
  );
}

function dropSlot(rows: HTMLElement, y: number) {
  const before = Array.from(rows.children).findIndex((row) => {
    const rect = row.getBoundingClientRect();
    return y < rect.top + rect.height / 2;
  });
  return before === -1 ? rows.children.length : before;
}

function SortableFieldList({ field, value, path, onChange, ...actions }:
  Omit<EditorProps, "fields" | "path"> & { field: Extract<Field, { kind: "list" }>; path: Path }) {
  const items = Array.isArray(value) ? value : [];
  const [keys, setKeys] = useState(() => items.map((_, index) => `row-${index}`));
  const rowKeys = keys.length === items.length ? keys : items.map((_, index) => `row-${index}`);
  const [source, setSource] = useState<number>();
  const [slot, setSlot] = useState<number>();
  const [announcement, setAnnouncement] = useState("");
  const helpId = useId();
  const rows = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; start: number; y: number } | null>(null);

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return;
    const reordered = [...items];
    reordered.splice(to, 0, ...reordered.splice(from, 1));
    const reorderedKeys = [...rowKeys];
    reorderedKeys.splice(to, 0, ...reorderedKeys.splice(from, 1));
    setKeys(reorderedKeys);
    onChange(path, reordered);
    setAnnouncement(`${itemLabel(items[from], field.item.label)} moved to position ${to + 1} of ${items.length}.`);
  }

  function cancelDrag() {
    pointer.current = null;
    setSource(undefined);
    setSlot(undefined);
  }

  useEffect(() => {
    const list = rows.current;
    if (source === undefined || !list) return;
    const pane = list.closest<HTMLElement>(".admin-editor-scroll");
    const scroller = pane && pane.scrollHeight > pane.clientHeight ? pane : window;
    let frame: number;
    function autoScroll() {
      const drag = pointer.current;
      if (!drag || !list) return;
      if (Math.abs(drag.y - drag.start) >= 5) {
        const rect = pane?.getBoundingClientRect();
        const top = scroller === window ? 0 : Math.max(0, rect?.top ?? 0);
        const bottom = scroller === window ? window.innerHeight : Math.min(window.innerHeight, rect?.bottom ?? window.innerHeight);
        const edge = 42;
        const step = drag.y < top + edge ? -10 : drag.y > bottom - edge ? 10 : 0;
        if (step) {
          scroller.scrollBy({ top: step, behavior: "instant" });
          setSlot(dropSlot(list, drag.y));
        }
      }
      frame = requestAnimationFrame(autoScroll);
    }
    frame = requestAnimationFrame(autoScroll);
    return () => cancelAnimationFrame(frame);
  }, [source]);

  return (
    <div className="admin-list">
      <div className="admin-row">
        <h3>{field.label}</h3>
        <button type="button" className="admin-small" onClick={() => {
          setKeys([...rowKeys, crypto.randomUUID()]);
          onChange(path, [...items, newItem(field.item, items)]);
        }}>Add {field.item.label.toLowerCase()}</button>
      </div>
      {items.length === 0 && <p className="portfolio-muted">No items yet.</p>}
      <p id={helpId} className="sr-only">Drag to reorder, or press the Up and Down arrow keys on the handle.</p>
      <div ref={rows} className="admin-sort-rows">
        {items.map((item, index) => {
          const label = itemLabel(item, `${field.item.label} ${index + 1}`);
          const showSlot = source !== undefined && slot !== source && slot !== source + 1;
          return (
            <div className="admin-sort-row" key={rowKeys[index]}
              data-dragging={source === index}
              data-drop-before={showSlot && slot === index}
              data-drop-after={showSlot && slot === items.length && index === items.length - 1}>
              <button type="button" className="admin-small admin-drag-handle"
                aria-label={`Reorder ${label}`} aria-describedby={helpId} title="Drag to reorder"
                disabled={items.length < 2}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && pointer.current) cancelDrag();
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  event.preventDefault();
                  if (!pointer.current) move(index, index + (event.key === "ArrowUp" ? -1 : 1));
                }}
                onPointerDown={(event) => {
                  if (event.button !== 0 || !event.isPrimary || pointer.current) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pointer.current = { id: event.pointerId, start: event.clientY, y: event.clientY };
                  setSource(index);
                }}
                onPointerMove={(event) => {
                  const drag = pointer.current;
                  if (drag?.id !== event.pointerId || !rows.current) return;
                  drag.y = event.clientY;
                  if (Math.abs(drag.y - drag.start) >= 5) setSlot(dropSlot(rows.current, drag.y));
                  else setSlot(undefined);
                }}
                onPointerUp={(event) => {
                  const drag = pointer.current;
                  if (drag?.id !== event.pointerId) return;
                  if (rows.current && Math.abs(event.clientY - drag.start) >= 5) {
                    const destination = dropSlot(rows.current, event.clientY);
                    move(index, destination > index ? destination - 1 : destination);
                  }
                  cancelDrag();
                }}
                onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}>
                <HiBars3 aria-hidden="true" />
              </button>
              <details className="admin-item">
                <summary>{label}</summary>
                <div className="admin-item-body">
                  <FieldEditor field={field.item} value={item} path={[...path, index]} onChange={onChange} {...actions} />
                  <div className="admin-item-actions">
                    <button type="button" className="admin-small admin-remove" onClick={() => {
                      setKeys(rowKeys.filter((_, position) => position !== index));
                      onChange(path, items.filter((_, position) => position !== index));
                    }}>Remove</button>
                  </div>
                </div>
              </details>
            </div>
          );
        })}
      </div>
      <p className="sr-only" role="status">{announcement}</p>
    </div>
  );
}
