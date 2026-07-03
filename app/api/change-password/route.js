import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'crypto';

const DEFAULTS = {
  'MBB': process.env.PASS_MBB || 'mbb2026',
  'ADY': process.env.PASS_ADY || 'ady2026',
  'BK': process.env.PASS_BK || 'bk2026',
  'ECP': process.env.PASS_ECP || 'ecp2026',
};
const sha = (s) => createHash('sha256').update(s).digest('hex');

const db = () => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gngruahuxigzpjzswheg.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jx-txLaW3bU20w1vp8dYIQ_VAVoII_4'
);

export async function POST(req) {
  const { user, current, next } = await req.json();
  if (!DEFAULTS[user]) return NextResponse.json({ error: 'Kullanıcı yok' }, { status: 400 });
  if (!next || next.length < 4) return NextResponse.json({ error: 'Yeni şifre en az 4 karakter olmalı' }, { status: 400 });

  const supabase = db();
  const { data } = await supabase.from('user_settings').select('password_hash').eq('user_name', user).maybeSingle();
  const ok = data?.password_hash ? sha(current) === data.password_hash : current === DEFAULTS[user];
  if (!ok) return NextResponse.json({ error: 'Mevcut şifre hatalı' }, { status: 401 });

  const { error } = await supabase.from('user_settings')
    .upsert({ user_name: user, password_hash: sha(next), updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
