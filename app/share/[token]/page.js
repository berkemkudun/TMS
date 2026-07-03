'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '../../../lib/supabase';
import ReportView from '../../components/ReportView';

export default function SharedReport() {
  const { token } = useParams();
  const [r, setR] = useState(undefined);
  useEffect(() => {
    supabase.from('reports').select('*').eq('share_token', token).single().then(({ data }) => setR(data || null));
  }, [token]);
  if (r === undefined) return null;
  if (r === null) return <div style={{ padding: 40, textAlign: 'center', color: '#888' }}>Rapor bulunamadı veya link geçersiz.</div>;
  return <ReportView report={r} />;
}
