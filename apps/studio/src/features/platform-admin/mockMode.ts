// URL parameters, storage and account claims cannot enable this preview.
export function isPlatformAdminMock(
  env: { DEV?: boolean; VITE_P0_PLATFORM_ADMIN_MOCK?: string } | undefined,
): boolean {
  return env?.DEV === true && env.VITE_P0_PLATFORM_ADMIN_MOCK === "true";
}
export function platformAdminMockFlag(): boolean {
  return isPlatformAdminMock(import.meta.env);
}
