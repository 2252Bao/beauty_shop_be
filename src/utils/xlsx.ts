import * as XLSX from "xlsx";

export function toXlsxBuffer(sheetName: string, rows: unknown[]) {
  const workbook = XLSX.utils.book_new();
  const normalized = rows.map((row) => {
    if (row && typeof row === "object") return row as Record<string, unknown>;
    return { value: row };
  });
  const worksheet = normalized.length
    ? XLSX.utils.json_to_sheet(normalized)
    : XLSX.utils.json_to_sheet([{ notice: "Không có dữ liệu" }]);
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

export function sendXlsx(res: {
  setHeader: (name: string, value: string) => unknown;
  status: (statusCode: number) => { send: (body: unknown) => unknown };
}, buffer: Buffer, filename: string) {
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  return res.status(200).send(buffer);
}
