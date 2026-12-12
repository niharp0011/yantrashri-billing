'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

const FloatingChatPopup = dynamic(
  () => import('./FloatingChatPopup').then((m) => m.FloatingChatPopup),
  { ssr: false }
);

export const CopilotRootMount: React.FC = () => {
  const pathname = usePathname();

  // Strictly hide Copilot on the login screen
  if (pathname === '/login') {
    return null;
  }

  return <FloatingChatPopup />;
};

export const YantrashriCopilot = CopilotRootMount;
export default CopilotRootMount;
