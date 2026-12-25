/** Error terkontrol yang boleh ditampilkan ke pengguna (dipetakan ke status HTTP). */
export class AppError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(message: string, status = 400, fields?: Record<string, string>) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.fields = fields;
  }
}
