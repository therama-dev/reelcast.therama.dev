import { Link, type LinkComponentProps } from "@tanstack/react-router";
import type { ReactElement } from "react";
import type { createAdminRouter } from "./router";

type AdminRouter = ReturnType<typeof createAdminRouter>;

export function AdminLink<const TTo extends string>(
  props: LinkComponentProps<"a", AdminRouter, string, TTo, string, "">,
): ReactElement {
  return <Link<AdminRouter, string, TTo> {...props} />;
}
