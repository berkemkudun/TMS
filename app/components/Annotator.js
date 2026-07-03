'use client';
import { useEffect, useRef, useState } from 'react';

// Fotoğraf üzerine kırmızı kalemle işaretleme
export default function Annotator({ file, onSave, onClose }) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const maxW = Math.min(window.innerWidth - 32, 900);
      const scale = Math.min(1, maxW / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas._baseImage = img;
      setReady(true);
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }, [file]);

  function pos(e) {
    const c = canvasRef.current;
    const rect = c.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return {
      x: ((t.clientX - rect.left) / rect.width) * c.width,
      y: ((t.clientY - rect.top) / rect.height) * c.height,
    };
  }
  function start(e) {
    e.preventDefault();
    drawing.current = true;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = pos(e);
    ctx.strokeStyle = '#ff2d2d';
    ctx.lineWidth = Math.max(3, canvasRef.current.width / 180);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  }
  function move(e) {
    if (!drawing.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  function end() { drawing.current = false; }

  function clear() {
    const c = canvasRef.current;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(c._baseImage, 0, 0, c.width, c.height);
  }
  function save() {
    canvasRef.current.toBlob((blob) => blob && onSave(blob), 'image/jpeg', 0.85);
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.85)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <p style={{ color: '#fff', marginBottom: 10, fontSize: 14 }}>✏️ Kusuru parmağınla işaretle</p>
      <canvas ref={canvasRef}
        style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 12, touchAction: 'none', background: '#111' }}
        onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
        onTouchStart={start} onTouchMove={move} onTouchEnd={end}
      />
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <button className="btn secondary" style={{ width: 'auto' }} onClick={clear} disabled={!ready}>Temizle</button>
        <button className="btn secondary" style={{ width: 'auto' }} onClick={onClose}>İptal</button>
        <button className="btn" style={{ width: 'auto' }} onClick={save} disabled={!ready}>Kaydet</button>
      </div>
    </div>
  );
}
