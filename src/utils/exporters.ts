function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsvReport(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCsv = (cell: string | number) => {
    const str = String(cell ?? '')
    return /[",\n;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
  }
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n')

  triggerDownload(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), filename)
}

export function downloadInstitutionalDocument(options: {
  filename: string
  title: string
  subtitle: string
  period: string
  author: string
  metadata: [string, string][]
  headers: string[]
  rows: (string | number)[][]
  footerNote?: string
}) {
  const metaHtml = options.metadata
    .map(
      ([k, v]) =>
        `<div><span style="color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.05em">${escapeHtml(k)}</span><div style="font-weight:700;color:#0f172a;margin-top:2px">${escapeHtml(v)}</div></div>`
    )
    .join('')

  const headerHtml = options.headers
    .map(
      (h) =>
        `<th style="text-align:left;padding:10px 12px;background:#0f3460;color:#ffffff;font-size:11px;text-transform:uppercase;letter-spacing:.04em">${escapeHtml(h)}</th>`
    )
    .join('')

  const bodyHtml = options.rows
    .map(
      (r, idx) =>
        `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}">${r
          .map(
            (c) =>
              `<td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#1e293b">${escapeHtml(String(c))}</td>`
          )
          .join('')}</tr>`
    )
    .join('')

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(options.title)} — UNAJ SIGAD</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 36px; background: #fff; }
  .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #123e70; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { font-size: 22px; font-weight: 800; color: #123e70; letter-spacing: .04em; }
  .inst { font-size: 12px; color: #475569; margin-top: 2px; }
  .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; background: #f3f8fe; border: 1px solid #dbeafe; border-radius: 10px; padding: 14px; margin-bottom: 22px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #e2e8f0; }
  .footer { font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">UNAJ · SIGAD DOCENTE</div>
      <div class="inst">Universidad Nacional de Juliaca — Sistema Integrado de Gestión Académica Docente</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:15px;font-weight:700;color:#0f3460">${escapeHtml(options.title)}</div>
      <div style="font-size:12px;color:#475569">Periodo Académico: ${escapeHtml(options.period)}</div>
    </div>
  </div>
  <p style="margin:0 0 14px 0;font-size:13px;color:#334155">${escapeHtml(options.subtitle)}</p>
  <div class="meta-grid">${metaHtml}</div>
  <table>
    <thead><tr>${headerHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
  <div class="footer">
    <span>Emitido por: ${escapeHtml(options.author)}</span>
    <span>${escapeHtml(options.footerNote || 'Documento generado desde SIGAD Docente UNAJ · Uso académico')}</span>
  </div>
</body>
</html>`

  triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), options.filename)
}
