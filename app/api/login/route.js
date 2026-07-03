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
  const { user, password, remember } = await req.json();
  if (!DEFAULTS[user]) return NextResponse.json({ error: 'Kullanıcı yok' }, { status: 401 });

  let ok = false;
  try {
    const { data } = await db().from('user_settings').select('password_hash').eq('user_name', user).single();
    if (data?.password_hash) ok = sha(password) === data.password_hash;
    else ok = password === DEFAULTS[user];
  } catch {
    ok = password === DEFAULTS[user];
  }
  if (!ok) return NextResponse.json({ error: 'Şifre hatalı' }, { status: 401 });

  const res = NextResponse.json({ ok: true });
  const opts = { path: '/', sameSite: 'lax' };
  if (remember) opts.maxAge = 60 * 60 * 24 * 365;
  res.cookies.set('tms_user', user, opts);
  return res;
}
