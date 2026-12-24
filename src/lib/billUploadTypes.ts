/** Supported files for Enter with ML, shared by picker and drag-and-drop. */
export const BILL_UPLOAD_ACCEPT = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
};

export const BILL_UPLOAD_INPUT_ACCEPT = "application/pdf,image/jpeg,.pdf,.jpg,.jpeg";

export function billUploadContentType(file: { name: string; type: string }): string {
  if (/\.(jpe?g)$/i.test(file.name)) return "image/jpeg";
  if (/\.pdf$/i.test(file.name)) return "application/pdf";
  return file.type || "application/pdf";
}