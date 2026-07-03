import { NextResponse } from 'next/server';

export async function POST(req) {
  const { password } = await req.json();
  const expected = process.env.ADMIN_PASS || 'tmsadmin2026!';
  if (password !== expected) return NextResponse.json({ error: 'Hatalı' }, { status: 401 });
  return NextResponse.json({ ok: true });
}
