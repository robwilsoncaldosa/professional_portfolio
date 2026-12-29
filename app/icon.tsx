import { ImageResponse } from 'next/og';
import { cookies } from 'next/headers';
import { THEME_COOKIE, findTheme } from '@/config/themes.config';

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default async function Icon() {
  const { field, ink } = findTheme((await cookies()).get(THEME_COOKIE)?.value);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: field, color: ink, fontSize: 25, fontWeight: 900 }}>
        R
      </div>
    ),
    size
  );
}
