export const WORKSPACE_SIGN_OUT_EVENT = 'placepilot:sign-out';

export function clearWorkspaceSession(queryClient, destination) {
  queryClient.clear();
  try {
    window.localStorage.setItem(WORKSPACE_SIGN_OUT_EVENT, String(Date.now()));
  } catch {
    // A browser can disallow storage while still allowing navigation.
  }
  window.location.replace(destination);
}
