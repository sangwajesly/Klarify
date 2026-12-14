import { QueryClient } from "@tanstack/react-query";

// Configure a shared QueryClient with sensible defaults to minimize redundant DB calls.
// staleTime keeps data fresh for 5 minutes; gcTime retains cache for 15 minutes across navigation.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 15, // 15 minutes
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

export default queryClient;
