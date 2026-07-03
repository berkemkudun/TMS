'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '../../../../lib/supabase';
import ReportView from '../../../components/ReportView';

export default function PrintReport() {
  const { id } = useParams();
  const [r, setR] = useState(null);
  useEffect(() => {
    supabase.from('reports').select('*').eq('id', id).single().then(({ data }) => setR(data));
  }, [id]);
  if (!r) return null;
  return <ReportView report={r} printable />;
}
