import { configureStore, createSlice } from '@reduxjs/toolkit';

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState: {
    sidebarCollapsed: false,
    mobileMenuOpen: false,
    commandPaletteOpen: false,
    applicationView: 'kanban',
    opportunitiesTab: 'live',
    interviewTab: 'tracker',
    interviewCategory: 'ALL',
  },
  reducers: {
    toggleSidebar: (state) => { state.sidebarCollapsed = !state.sidebarCollapsed; },
    setMobileMenuOpen: (state, action) => { state.mobileMenuOpen = action.payload; },
    setCommandPaletteOpen: (state, action) => { state.commandPaletteOpen = action.payload; },
    toggleCommandPalette: (state) => { state.commandPaletteOpen = !state.commandPaletteOpen; },
    setApplicationView: (state, action) => { state.applicationView = action.payload; },
    setOpportunitiesTab: (state, action) => { state.opportunitiesTab = action.payload; },
    setInterviewTab: (state, action) => { state.interviewTab = action.payload; },
    setInterviewCategory: (state, action) => { state.interviewCategory = action.payload; },
  },
});

export const {
  toggleSidebar,
  setMobileMenuOpen,
  setCommandPaletteOpen,
  toggleCommandPalette,
  setApplicationView,
  setOpportunitiesTab,
  setInterviewTab,
  setInterviewCategory,
} = workspaceSlice.actions;

export function createWorkspaceStore() {
  return configureStore({ reducer: { workspace: workspaceSlice.reducer } });
}
