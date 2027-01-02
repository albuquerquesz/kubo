// Pages join this address and a path, so a trailing slash would be doubled.
export function useServerUrl() {
  return useRuntimeConfig().public.serverUrl.replace(/\/+$/, "");
}
