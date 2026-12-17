import type { ComponentType } from "react";
export type PageLoader<Props extends object> = () => Promise<ComponentType<Props>>;
