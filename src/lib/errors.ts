export class RunError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = "RUN_ERROR", status = 400) {
    super(message);
    this.name = "RunError";
    this.code = code;
    this.status = status;
  }
}
