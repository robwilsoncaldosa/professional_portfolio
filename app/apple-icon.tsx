import { ImageResponse } from 'next/og';
import { DEFAULT_THEME } from '@/config/themes.config';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  const { field, ink } = DEFAULT_THEME;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: field, color: ink, fontSize: 138, fontWeight: 900 }}>
        R
      </div>
    ),
    size
  );
}
