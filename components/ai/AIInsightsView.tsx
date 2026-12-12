'use client';

import React from 'react';
import { BusinessCopilotChat } from './BusinessCopilotChat';

export const AIInsightsView: React.FC = () => {
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] p-3 md:p-6">
      <BusinessCopilotChat fullHeight={true} />
    </div>
  );
};
