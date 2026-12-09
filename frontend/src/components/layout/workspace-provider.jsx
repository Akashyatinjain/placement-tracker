'use client';

import { useState } from 'react';
import { Provider } from 'react-redux';
import { createWorkspaceStore } from '@/stores/workspace-store';

export function WorkspaceProvider({ children }) {
  const [store] = useState(createWorkspaceStore);
  return <Provider store={store}>{children}</Provider>;
}
