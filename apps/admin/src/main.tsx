import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { ThemeProvider } from "@/lib/theme";
import { createAdminRouter } from "./router";
import "./styles.css";

const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <ThemeProvider>
      <RouterProvider router={createAdminRouter()} />
    </ThemeProvider>
  </QueryClientProvider>,
);
