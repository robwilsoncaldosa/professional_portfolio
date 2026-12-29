import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0c1210', color: '#f4f5f3', fontSize: 124, fontWeight: 900 }}>
        R
      </div>
    ),
    size
  );
}
