import { expect, it } from "vitest";
import sharp from "sharp";
import { compressImage } from "../src/database/compress-image.js";

it("shrinks profile photos and preserves the JPEG format", async () => {
  const input = await sharp({ create: { width: 3000, height: 1600, channels: 3, background: "blue" } }).jpeg().toBuffer();
  const output = await compressImage(input, "profiles", "image/jpeg");
  expect(output.length).toBeLessThan(input.length);
  expect(await sharp(output).metadata()).toMatchObject({ format: "jpeg", width: 768, height: 410 });
  expect(await compressImage(input, "documents", "image/jpeg")).toEqual(input);
});

it("preserves every receipt pixel, including transparency", async () => {
  const input = await sharp({ create: { width: 300, height: 200, channels: 4, background: {r: 42, g: 26, b: 175, alpha: 0.4} } })
    .png({ compressionLevel: 0 }).toBuffer();
  const output = await compressImage(input, "receipts", "image/png");
  expect(output.length).toBeLessThan(input.length);
  expect((await sharp(output).raw().toBuffer()).equals(await sharp(input).raw().toBuffer())).toBe(true);
});
