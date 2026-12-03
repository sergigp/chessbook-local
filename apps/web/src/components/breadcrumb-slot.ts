import { createContext } from 'react';

/** The top bar's breadcrumb slot element (set by AppLayout). */
export const BreadcrumbSlot = createContext<HTMLElement | null>(null);
