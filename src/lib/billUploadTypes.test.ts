// @ts-ignore
import { expect, test } from "bun:test";
import { BILL_UPLOAD_ACCEPT, billUploadContentType } from "./billUploadTypes";

test("PDF bills remain accepted with the PDF content type", () => {
  expect(BILL_UPLOAD_ACCEPT["application/pdf"]).toContain(".pdf");
  expect(billUploadContentType({ name: "bill.pdf", type: "" })).toBe("application/pdf");
});

test("JPG bills are accepted and use the image content type even without browser metadata", () => {
  expect(BILL_UPLOAD_ACCEPT["image/jpeg"]).toContain(".jpg");
  expect(billUploadContentType({ name: "bill.JPG", type: "" })).toBe("image/jpeg");
});

test("JPEG bills are accepted and use the standard JPEG content type", () => {
  expect(BILL_UPLOAD_ACCEPT["image/jpeg"]).toContain(".jpeg");
  expect(billUploadContentType({ name: "bill.JPEG", type: "image/jpg" })).toBe("image/jpeg");
});