"use client";

/**
 * Barrel export seluruh TanStack Query hooks per modul Kelo-ERP.
 * Masing-masing modul mengelola file hooks-nya sendiri untuk mencegah konflik merge.
 */
export { queryKeys } from "./queryKeys";
export * from "./auth";
export * from "./users";
export * from "./sales";
export * from "./scm";
export * from "./finance";
export * from "./hr";
export * from "./attendance";
