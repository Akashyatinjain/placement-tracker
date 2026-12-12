'use client';

import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createWorkspaceQueryClient } from '@/lib/workspace-query-client';
import { WORKSPACE_SIGN_OUT_EVENT } from '@/lib/workspace-sign-out';

export function QueryProvider({ userId, children }) {
  const [queryClient] = useState(() => createWorkspaceQueryClient(userId));
  useEffect(() => {
    function onSignOut(event) {
      if (event.key !== WORKSPACE_SIGN_OUT_EVENT) return;
      queryClient.clear();
      window.location.replace('/sign-in');
    }
    function onPageShow(event) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener('storage', onSignOut);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('storage', onSignOut);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
