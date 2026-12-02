"use client";

export type ExportColumn = { key: string; label: string };

type Row = Record<string, string | number | null | undefined>;

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadCsv(filename: string, columns: ExportColumn[], rows: Row[]) {
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };
  const lines = [
    columns.map((c) => escape(c.label)).join(";"),
    ...rows.map((row) => columns.map((c) => escape(row[c.key])).join(";")),
  ];
  triggerDownload(
    new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
    filename,
  );
}

export async function downloadXlsx(
  filename: string,
  sheetName: string,
  columns: ExportColumn[],
  rows: Row[],
) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const header = columns.map((c) => ({ value: c.label, fontWeight: "bold" as const }));
  const data = rows.map((row) =>
    columns.map((col) => {
      const v = row[col.key];
      return v === null || v === undefined ? "" : v;
    }),
  );
  const blob = await writeXlsxFile([header, ...data], {
    sheet: sheetName.slice(0, 31),
    columns: columns.map((c) => ({ width: Math.max(12, Math.min(34, c.label.length + 6)) })),
  }).toBlob();
  triggerDownload(blob, filename);
}
