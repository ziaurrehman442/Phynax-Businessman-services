import { createHmac, timingSafeEqual } from "node:crypto";
import { open } from "node:fs/promises";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { imageFile, loadImage } from "../database/images.js";

const folders = ["messages", "assistant", "whatsapp"] as const;
type Folder = typeof folders[number];
function signature(resource: string, expires: number) {
  return createHmac("sha256", config.JWT_ACCESS_SECRET)
    .update("message-image/" + resource + "/" + expires).digest("base64url");
}

export async function attachmentUrl(value: string | null, folder: Folder) {
  if (!value?.startsWith("disk-image:")) return value;
  if (!value.startsWith("disk-image:" + folder + "/")) return await loadImage(value) as string;
  const match = /^disk-image:[a-z-]+\/([a-f0-9]{64}):image\/([a-z0-9.+-]+)$/i.exec(value);
  if (!match) return await loadImage(value) as string;
  const resource = folder + "/" + match[1] + "/" + match[2];
  const expires = Math.floor(Date.now() / 1000) + 86400;
  return "/api/message-images/" + resource + "?expires=" + expires + "&sig=" + signature(resource, expires);
}

export async function messageImageRoutes(app: FastifyInstance) {
  app.get<{ Params: { folder: Folder; hash: string; subtype: string }; Querystring: { expires?: string; sig?: string } }>(
    "/api/message-images/:folder/:hash/:subtype", async (req, reply) => {
      const { folder, hash, subtype } = req.params;
      const expires = Number(req.query.expires);
      const supplied = Buffer.from(req.query.sig || "");
      const expected = Buffer.from(signature(folder + "/" + hash + "/" + subtype, expires));
      if (!folders.includes(folder) || !/^[a-f0-9]{64}$/.test(hash) || !/^[a-z0-9.+-]+$/i.test(subtype)
          || !Number.isSafeInteger(expires) || expires <= Date.now() / 1000
          || supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
        return reply.code(403).send();
      const mime = "image/" + subtype;
      try {
        const file = await open(imageFile(folder, hash, mime), "r");
        return reply.type(mime).header("Cache-Control", "private, no-store")
          .header("Content-Security-Policy", "sandbox; default-src 'none'")
          .header("Cross-Origin-Resource-Policy", "cross-origin").send(file.createReadStream());
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return reply.code(404).send();
        throw error;
      }
    });
}
