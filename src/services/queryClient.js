import { QueryClient } from "@tanstack/react-query";

const isNonRetryableStatus = (status) =>
  typeof status === "number" && status >= 400 && status < 500;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // 401/403/404/429 are answers, not outages — retrying them burns
        // rate-limit budget and hides the real message from the UI.
        if (isNonRetryableStatus(error?.status)) return false;
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

export default queryClient;
