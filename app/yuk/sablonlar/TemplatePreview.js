'use client';
import { fillToCss, colorToCss } from '../../../lib/yuk/excelSpec';

/** Şablonun Excel'de nasıl görüneceğini HTML olarak taklit eder. */
export default function TemplatePreview({ spec, rows = [], title }) {
  if (!spec?.columns?.length) return null;
  const cols = spec.columns;

  const cellStyle = (st, fill) => ({
    background: fillToCss(fill) || '#fff',
    color: colorToCss(st?.font?.color) || '#16283d',
    fontWeight: st?.font?.bold ? 700 : 400,
    fontSize: (st?.font?.size || 11) - 0.5,
    textAlign: st?.alignment?.horizontal || 'left',
    verticalAlign: st?.alignment?.vertical === 'middle' ? 'middle'
      : st?.alignment?.vertical === 'top' ? 'top' : 'bottom',
    whiteSpace: st?.alignment?.wrapText ? 'pre-wrap' : 'nowrap',
    minWidth: Math.min(Math.max((spec.columns.find(() => true)?.width || 12) * 3, 60), 260),
  });

  const fillFor = (c, gi) => {
    if (c.fillMode === 'none') return null;
    if (c.fillMode === 'fixed') return c.fixedFill;
    const f = spec.groupFills || [];
    return f.length ? f[gi % f.length] : null;
  };

  return (
    <div className="yk-xlw">
      <table className="yk-xl">
        <thead>
          {spec.titleRow && (
            <tr>
              <th colSpan={cols.length} style={{
                ...cellStyle(spec.titleRow.style, spec.titleRow.style?.fill),
                textAlign: spec.titleRow.style?.alignment?.horizontal || 'center',
              }}>
                {title || spec.titleRow.text}
              </th>
            </tr>
          )}
          <tr>
            {cols.map((c) => (
              <th key={c.index} style={{
                ...cellStyle(c.headerStyle, c.headerStyle?.fill),
                minWidth: Math.min(Math.max((c.width || 12) * 3.2, 58), 240),
              }}>
                {c.header || ' '}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c.index} style={cellStyle(c.bodyStyle, fillFor(c, r._g ?? 0))}>
                  {c.role === 'photo'
                    ? <span style={{ opacity: .55 }}>🖼 foto</span>
                    : (r[c.role] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Önizleme için örnek satırlar. */
export const SAMPLE_ROWS = [
  { _g: 0, location: 'MAIN SALOON', brand: 'BOWERS & WILKINS', model: 'CCM382', name: '8" 2-Way in-Ceiling Speaker',
    category: 'Speaker', qty: 5, dimensions: 'Ø290 mm x 85 mm\nKesim: Ø249 mm',
    supply: 'N/A – Pasif', load: 'N/A – Pasif', index: 1 },
  { _g: 0, location: 'MAIN SALOON', brand: 'MARANTZ', model: 'NR1510', name: 'Network AV Receiver',
    category: 'Amplifier', qty: 1, dimensions: 'G 440 × D 368 × Y 105 mm',
    supply: 'AC 230 V, 50/60 Hz', load: '0,91 A / 210 W', index: 2 },
  { _g: 1, location: 'MASTER CABIN', brand: 'CONTROL 4', model: 'C4-CORE 3', name: 'CORE 3 Controller',
    category: 'Controller', qty: 1, dimensions: 'Y 42,9 × G 220 × D 140 mm',
    supply: '100–240 V AC / PoE+', load: '0,08 A / 18 W', index: 3 },
  { _g: 2, location: 'FLY BRIDGE', brand: 'JL AUDIO', model: 'M6-770X', name: '7.7" Marine Coaxial Speaker',
    category: 'Speaker', qty: 6, dimensions: 'Ø196 mm · kesim Ø159 mm',
    supply: 'N/A – Pasif', load: 'N/A – Pasif', index: 4 },
];
