import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { expect, it, vi } from "vitest";

const model = vi.hoisted(() => vi.fn());
vi.mock("../src/services/ai-agent.service.js", () => ({
  generateWebsiteCode: model,
}));
it.skipIf(process.env.TEST_BUILDER_MYSQL !== "1")(
  "prepares payment before inference, settles usage once, isolates edits and returns failed reservations",
  async () => {
    expect(["localhost", "127.0.0.1", "::1"]).toContain(process.env.DB_HOST);
    const schema = "builder_test_" + randomUUID().replaceAll("-", "");
    const original = process.env.DB_NAME!;
    const sql = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    });
    await sql.query("CREATE DATABASE ??", [schema]);
    let pool: typeof import("../src/database/pool.js").db | undefined;
    try {
      await sql.query("USE ??", [schema]);
      for (const table of [
        "users",
        "client_ownerships",
        "platform_transactions",
      ])
        await sql.query("CREATE TABLE ?? LIKE ??.??", [table, original, table]);
      const migration = await readFile(
        "migrations/039_website_builder.sql",
        "utf8",
      );
      for (const stmt of migration.split(/;\s*(?:\r?\n|$)/))
        if (stmt.trim()) await sql.query(stmt);
      await sql.query(await readFile("migrations/040_private_website_previews.sql","utf8"));
      for(const statement of (await readFile("migrations/041_builder_layout_templates.sql","utf8")).split(/;\s*(?:\r?\n|$)/)){
        if(statement.trim()) await sql.query(statement);
      }
      for (const statement of (await readFile("migrations/042_builder_design_catalog.sql","utf8")).split(/;\s*(?:\r?\n|$)/)) {
        if(statement.trim()) await sql.query(statement);
      }
      process.env.DB_NAME = schema;
      pool = (await import("../src/database/pool.js")).db;
      const {
        runBuilderJob,
        jobInput,
        builderState,
        sharedPreview,
        editImage,
        releaseExpiredBuilderJobs,
      } = await import("../src/services/website-builder.service.js");
      await sql.query(
        "INSERT INTO users(id,organization_id,role,full_name) VALUES(1,1,'user','Buyer')",
      );
      await sql.query(
        "INSERT INTO client_ownerships(client_user_id,organization_id,assigned_by) VALUES(1,1,1)",
      );
      const input = jobInput.parse({
        id: randomUUID(),
        operation: "generate",
        revision: 0,
        options: {
          brand: "",
          brief: "Acme architecture practice. ".padEnd(4999,"x")+"!",
          type: "Business",
          goal: "Clients",
          audience: "Owners",
          language: "English",
          color: "#115522",
          style: "Editorial",
          pages: ["Home", "Services"],
          typescript: true,
          bootstrap: true,
        },
      });
      await expect(runBuilderJob(1, input)).rejects.toThrow(/Top up/);
      expect(model).not.toHaveBeenCalled();
      await sql.query(
        "INSERT INTO platform_transactions(organization_id,customer_user_id,direction,payment_method,amount,status) VALUES(1,1,'income','gateway',100,'completed')",
      );
      const section = {
        title: "Studio",
        html: "<p>Design for people.</p>",
        images: ["studio"],
      };
      model.mockResolvedValueOnce({output:{pages:[],css:"",motion:"fade"},tokens:200});
      model.mockImplementationOnce(async () => {
        expect((await builderState(1)).balance).toBe(0);
        return {
          output: {
            brand: "Acme",
            pages: ["Home", "Services"].map((key) => ({
              key,
              sections: [section],
            })),
            css: ".site-header > nav {color:teal}",
            motion: "fade",
          },
          tokens: 9800,
        };
      });
      const first = await runBuilderJob(1, input);
      expect(first.previewToken).toMatch(/^[a-f0-9-]{36}$/);
      const preview=await sharedPreview(first.previewToken!);
      expect(preview.project.pages).toHaveLength(2);
      expect(Object.keys(preview.project.options).sort()).toEqual(["bootstrap","brand","color","designKey","language","layout"]);
      await expect(sharedPreview(randomUUID())).rejects.toMatchObject({statusCode:404});
      expect(first.balance).toBe(99.5);
      expect(first.jobs[0]?.chargedFils).toBe(50);
      expect((await runBuilderJob(1, input)).balance).toBe(99.5);
      const {layoutTemplates}=await import("../src/services/website-builder.service.js");
      const catalog=await layoutTemplates();
      expect(catalog).toHaveLength(12);
      expect(first.project?.options.brand).toBe("Acme");
      expect(catalog.filter(t=>t.featured)).toHaveLength(11);
      expect(model.mock.calls[1]?.[1]).toContain("A black canvas");
      expect(catalog.at(-1)).toMatchObject({featured:false,layout:"studio",structure:["Home","Services"].map(key=>({key,sections:1,photos:[1]}))});
      expect(model).toHaveBeenCalledTimes(2);
      expect(model.mock.calls[1]?.[0]).toContain("Correct the previous response");
      expect(model.mock.calls[1]?.[2]).toMatchObject({type:"object",additionalProperties:false});
      const update = jobInput.parse({
        id: randomUUID(),
        revision: 1,
        operation: "edit",
        page: "Services",
        section: 0,
        scope: "content",
        request: "Change only the heading",
      });
      model.mockResolvedValueOnce({
        output: { section: { ...section, title: "Interior architecture" } },
        tokens: 201,
      });
      const edited = await runBuilderJob(1, update);
      expect(edited.previewToken).toBe(first.previewToken);
      expect(edited.project?.pages[0]).toEqual(first.project?.pages[0]);
      expect(edited.project?.pages[1]?.sections[0]?.title).toBe(
        "Interior architecture",
      );
      expect(edited.balance).toBe(99.48);
      model.mockRejectedValueOnce(new Error("provider timed out"));
      await expect(
        runBuilderJob(1, { ...update, id: randomUUID(), revision: 2 }),
      ).rejects.toThrow(/returned/);
      expect((await builderState(1)).balance).toBe(99.48);
      const afterUpload = await editImage(1, {
        revision: 2,
        page: "Home",
        section: 0,
        index: 0,
        data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=",
      });
      expect(afterUpload.balance).toBe(99.48);
      expect(Object.keys(afterUpload.images)).toHaveLength(1);
      const interrupted = randomUUID();
      await sql.query(
        "INSERT INTO builder_jobs(id,customer_id,organization_id,operation,status,reserved_fils,created_at) VALUES(?,1,1,'edit','reserved',5000,NOW()-INTERVAL 20 MINUTE)",
        [interrupted],
      );
      await sql.query(
        "INSERT INTO platform_transactions(organization_id,customer_user_id,direction,payment_method,amount,status) VALUES(1,1,'subtraction','wallet',50,'completed')",
      );
      await releaseExpiredBuilderJobs();
      await releaseExpiredBuilderJobs();
      expect((await builderState(1)).balance).toBe(99.48);
    } finally {
      if (pool) await pool.end();
      process.env.DB_NAME = original;
      await sql.query("DROP DATABASE ??", [schema]);
      await sql.end();
    }
  },
);
