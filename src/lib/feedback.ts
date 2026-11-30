import { toast } from 'sonner';
import { message } from './errors';
export function reportError(error: unknown) {
  const text = message(error);
  toast.error(text, { id: text });
  return text;
}
export { toast };
