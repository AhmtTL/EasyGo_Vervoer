/** İstemciye dönen iş hatası. code sözlükteki errors.* anahtarıdır; details kişisel sır içermez. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}
