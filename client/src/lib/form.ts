import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { errorFields, errorMessage } from './api';

/** Puts the server's field messages next to the right inputs. Returns a general message when none fits. */
export function applyServerErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, known: string[]): string | null {
  const fields = errorFields(error);
  let placed = 0;
  for (const [name, message] of Object.entries(fields)) {
    if (!known.includes(name)) continue;
    setError(name as Path<T>, { message }, { shouldFocus: placed === 0 });
    placed++;
  }
  return placed ? null : errorMessage(error);
}
