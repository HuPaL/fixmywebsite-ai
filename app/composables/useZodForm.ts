import { z } from 'zod'

/** Validates form values against a Zod schema and keeps the first message per field. */
export function useZodForm<S extends z.ZodType>(schema: S) {
  const fieldErrors = ref<Record<string, string | undefined>>({})

  function validate(values: unknown): z.output<S> | null {
    const result = schema.safeParse(values)
    if (result.success) {
      fieldErrors.value = {}
      return result.data
    }

    const flattened = z.flattenError(result.error as z.ZodError<Record<string, unknown>>).fieldErrors as
      Record<string, string[] | undefined>
    fieldErrors.value = Object.fromEntries(
      Object.entries(flattened).map(([field, messages]) => [field, messages?.[0]]),
    )
    return null
  }

  return { fieldErrors, validate }
}
