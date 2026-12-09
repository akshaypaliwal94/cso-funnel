import './dfy-v3.css';

import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';

import DfyV2Skin from './DfyV2Skin';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Your AI Marketing Team, Installed For You | TGO',
  description:
    "We first find what's stopping your business from growing through ads. Then we fix the gaps and install AI marketing workflows built from 7 years of hands-on agency experience.",
};

export const viewport: Viewport = {
  themeColor: '#000000',
};

/* dfy-v2-root is the class the cso skin's element rules in app/globals.css
   skip, so this page's own stylesheet is the only one styling it. */
export default function DfyV3Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`dfy-v2-root dfy3 ${inter.className}`}>
      <DfyV2Skin>{children}</DfyV2Skin>
    </div>
  );
}
