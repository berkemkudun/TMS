'use client';
// Yük listesi modülünün ortak arayüz parçaları.

import { useEffect, useRef, useState } from 'react';

export function Modal({ open, title, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="yk-ov" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={'yk-mod' + (wide ? ' wide' : '')}>
        <div className="yk-mod-h">
          <span style={{ flex: 1 }}>{title}</span>
          <button className="yk-x" onClick={onClose} aria-label="Kapat">×</button>
        </div>
        <div className="yk-mod-b">{children}</div>
        {footer && <div className="yk-mod-f">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, style }) {
  return (
    <div className="yk-f" style={style}>
      {label && <label className="yk-lbl">{label}</label>}
      {children}
      {hint && <div className="yk-hint" style={{ marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

export const Alert = ({ kind = '', children }) =>
  children ? <div className={'yk-alert ' + kind}>{children}</div> : null;

export const Spinner = () => <span className="yk-sp" />;

export function Empty({ icon = '📋', title, children, action }) {
  return (
    <div className="yk-empty">
      <div className="big">{icon}</div>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>{title}</div>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Silme gibi geri alınamaz işlemler için onay penceresi. */
export function Confirm({ open, title, body, danger, onCancel, onConfirm, confirmText = 'Sil' }) {
  return (
    <Modal
      open={open} title={title} onClose={onCancel}
      footer={<>
        <button className="yk-btn gh" onClick={onCancel}>Vazgeç</button>
        <button className={'yk-btn ' + (danger ? 'dg' : '')} onClick={onConfirm}>{confirmText}</button>
      </>}
    >
      <div className="yk-hint" style={{ fontSize: 13.5 }}>{body}</div>
    </Modal>
  );
}

/** Yazma durduğunda tetiklenen arama kutusu değeri. */
export function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Kısa süreli "kaydedildi" bildirimi. */
export function useToast() {
  const [msg, setMsg] = useState(null);
  const timer = useRef(null);
  const show = (m, kind = 'ok') => {
    setMsg({ m, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const node = msg ? (
    <div style={{
      position: 'fixed', bottom: 22, right: 22, zIndex: 200,
      padding: '11px 16px', borderRadius: 10, fontSize: 13.5, fontWeight: 600,
      border: '1px solid', maxWidth: 420, lineHeight: 1.5,
      background: msg.kind === 'er' ? 'rgba(255,107,129,.16)' : 'rgba(55,201,138,.16)',
      borderColor: msg.kind === 'er' ? 'rgba(255,107,129,.5)' : 'rgba(55,201,138,.5)',
      color: msg.kind === 'er' ? '#ffc2cc' : '#9df0cd',
      backdropFilter: 'blur(8px)',
    }}>{msg.m}</div>
  ) : null;
  return { show, node };
}

/** Sayıyı Türkçe biçimde gösterir. */
export const tr = (n, d = 2) =>
  n === null || n === undefined || Number.isNaN(Number(n))
    ? '—'
    : Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: d });

/** Watt değerini okunur biçime çevirir. */
export const wattText = (w) =>
  w === null || w === undefined ? '—' : (w >= 1000 ? `${tr(w / 1000, 2)} kW` : `${tr(w, 0)} W`);
