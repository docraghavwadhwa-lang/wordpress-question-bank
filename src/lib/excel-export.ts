import * as XLSX from "xlsx";

export type PriorityLevel = "high" | "medium" | "low";

export interface ExcelColumn {
  key: string;
  label: string;
  width?: number;
}


/** Every exported list starts with a serial-number column. */
function withSerialNumbers<T extends Record<string, any>>(columns: ExcelColumn[], rows: T[]) {
  if (columns.some((col) => col.key === "__sno")) return { columns, rows };
  return {
    columns: [{ key: "__sno", label: "S.No.", width: 7 }, ...columns],
    rows: rows.map((row, i) => ({ ...row, __sno: i + 1 })) as T[],
  };
}

/**
 * Downloads a well-formatted .xlsx file with automatic column widths
 */
export function downloadExcelReport<T extends Record<string, any>>(
  filename: string,
  sheetName: string,
  columns: ExcelColumn[],
  inputRows: T[]
) {
  const { columns: cols, rows } = withSerialNumbers(columns, inputRows);
  columns = cols;
  // Map rows according to column definitions
  const formattedRows = rows.map((row) => {
    const formatted: Record<string, any> = {};
    for (const col of columns) {
      formatted[col.label] = row[col.key] ?? "—";
    }
    return formatted;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(formattedRows);

  // Auto-calculate column widths
  const colWidths = columns.map((col) => {
    let maxLen = col.label.length;
    for (const row of rows) {
      const val = String(row[col.key] ?? "");
      if (val.length > maxLen) {
        maxLen = Math.min(val.length, 50);
      }
    }
    return { wch: Math.max(maxLen + 3, col.width || 12) };
  });
  ws["!cols"] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

/**
 * Downloads an XML Spreadsheet (.xls) with real color-coded cells (Red, Yellow, Green)
 * Opens seamlessly with full background colors in Microsoft Excel, Apple Numbers, and Google Sheets.
 */
export function downloadColorCodedExcelReport<T extends Record<string, any>>(
  filename: string,
  title: string,
  columns: ExcelColumn[],
  inputRows: T[],
  getPriority: (row: T) => PriorityLevel
) {
  const { columns: cols, rows } = withSerialNumbers(columns, inputRows);
  columns = cols;
  const COLOR_STYLES = `
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Borders/>
      <Font ss:FontName="Calibri" x:Family="Swiss" ss:Size="11" ss:Color="#000000"/>
      <Interior/>
      <NumberFormat/>
      <Protection/>
    </Style>
    <Style ss:ID="Header">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0D4347"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#082428" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="PriorityHigh">
      <Alignment ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#991B1B" ss:Bold="1"/>
      <Interior ss:Color="#FEE2E2" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="PriorityMedium">
      <Alignment ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#92400E" ss:Bold="1"/>
      <Interior ss:Color="#FEF3C7" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="PriorityLow">
      <Alignment ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#065F46"/>
      <Interior ss:Color="#D1FAE5" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="RowRegular">
      <Alignment ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1F2937"/>
    </Style>
  `;

  let xmlRows = "";

  // Title Row
  xmlRows += `
    <Row ss:Height="24">
      <Cell ss:MergeAcross="${columns.length - 1}" ss:StyleID="Header">
        <Data ss:Type="String">${escapeXml(title)}</Data>
      </Cell>
    </Row>
    <Row ss:Height="20">
      ${columns.map((c) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`).join("")}
    </Row>
  `;

  for (const row of rows) {
    const priority = getPriority(row);
    const rowStyle =
      priority === "high"
        ? "PriorityHigh"
        : priority === "medium"
        ? "PriorityMedium"
        : "PriorityLow";

    xmlRows += `
      <Row ss:Height="19">
        ${columns
          .map((col) => {
            const val = row[col.key] ?? "—";
            const isPriorityCol = col.key.toLowerCase().includes("priority");
            const style = isPriorityCol ? rowStyle : "RowRegular";
            const num = typeof val === "number" ? val : null;
            if (num !== null) {
              return `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${num}</Data></Cell>`;
            }
            return `<Cell ss:StyleID="${style}"><Data ss:Type="String">${escapeXml(String(val))}</Data></Cell>`;
          })
          .join("")}
      </Row>
    `;
  }

  const xmlSpreadsheet = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    ${COLOR_STYLES}
  </Styles>
  <Worksheet ss:Name="Report">
    <Table>
      ${columns.map((c) => `<Column ss:Width="${(c.width || 14) * 8}"/>`).join("")}
      ${xmlRows}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xmlSpreadsheet], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
