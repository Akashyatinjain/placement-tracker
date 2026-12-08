'use client';

import { create } from 'zustand';

export const useUiStore = create((set) => ({
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  commandPaletteOpen: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (val) => set({ sidebarCollapsed: val }),
  setMobileMenuOpen: (val) => set({ mobileMenuOpen: val }),
  setCommandPaletteOpen: (val) => set({ commandPaletteOpen: val }),
}));
