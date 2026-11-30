import axios from 'axios';
export function message(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      (error.code === 'ECONNABORTED'
        ? 'So‘rov vaqti tugadi. Qayta urinib ko‘ring.'
        : 'Ulanishda xatolik. Qayta urinib ko‘ring.')
    );
  }
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error && 'message' in error)
    return String(error.message);
  return 'Xatolik yuz berdi. Qayta urinib ko‘ring.';
}
