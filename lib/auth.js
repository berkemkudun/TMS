// Client-side helper: current user is stored in a cookie set by /api/login
export function getUserFromCookie() {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(/(?:^|; )tms_user=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
