/**
 * Lỗi nghiệp vụ. Error handler trong app.ts đọc statusCode / errorCode (và field nếu có)
 * nên dùng được trực tiếp: throw new AppError(409, "PROD_SKU_DUPLICATED", "SKU đã tồn tại", "sku").
 * `field` = tên trường lỗi để giao diện hiện lỗi đúng ô nhập.
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public errorCode: string,
    message: string,
    public field?: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}
