/**
 * Recursively converts Prisma BigInt fields into safe JSON numbers for API DTOs.
 * Note: Integer paise up to Number.MAX_SAFE_INTEGER (~₹90 trillion) is exact.
 */
export function serializeJson<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_key, value) => (typeof value === 'bigint' ? Number(value) : value))
  ) as T;
}
