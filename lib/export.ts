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
  const XLSX = await import("xlsx");
  const data = rows.map((row) => {
    const obj: Record<string, string | number> = {};
    for (const col of columns) {
      const v = row[col.key];
      obj[col.label] = v === null || v === undefined ? "" : v;
    }
    return obj;
  });
  const sheet = XLSX.utils.json_to_sheet(data, {
    header: columns.map((c) => c.label),
  });
  sheet["!cols"] = columns.map((c) => ({ wch: Math.max(12, Math.min(34, c.label.length + 6)) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName.slice(0, 31));
  const buffer = XLSX.write(book, { bookType: "xlsx", type: "array" });
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename,
  );
}
