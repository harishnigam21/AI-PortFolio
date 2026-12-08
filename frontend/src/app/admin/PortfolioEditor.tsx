"use client";

import { useId, useRef } from "react";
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
    const items = Array.isArray(value) ? value : [];
    const move = (index: number, direction: -1 | 1) => {
      const updated = [...items];
      [updated[index], updated[index + direction]] = [updated[index + direction], updated[index]];
      set(updated);
    };
    return (
      <div className="admin-list">
        <div className="admin-row">
          <h3>{field.label}</h3>
          <button type="button" className="admin-small" onClick={() => set([...items, newItem(field.item, items)])}>Add {field.item.label.toLowerCase()}</button>
        </div>
        {items.length === 0 && <p className="portfolio-muted">No items yet.</p>}
        {items.map((item, index) => (
          <details className="admin-item" key={objectValue(item).id as number ?? index}>
            <summary>{itemLabel(item, `${field.item.label} ${index + 1}`)}</summary>
            <div className="admin-item-body">
              <FieldEditor field={field.item} value={item} path={[...path, index]} onChange={onChange} onUpload={onUpload} uploadsEnabled={uploadsEnabled} />
              <div className="admin-item-actions">
                <button type="button" className="admin-small" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
                <button type="button" className="admin-small" disabled={index === items.length - 1} onClick={() => move(index, 1)}>Move down</button>
                <button type="button" className="admin-small admin-remove" onClick={() => set(items.filter((_, position) => position !== index))}>Remove</button>
              </div>
            </div>
          </details>
        ))}
      </div>
    );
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
