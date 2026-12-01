import { storeBuilderImage } from "../database/images.js";
import { randomUUID } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { db } from "../database/pool.js";
import { generateWebsiteCode } from "./ai-agent.service.js";
import { fail } from "./upmind.service.js";

export const pageKeys = [
  "Home",
  "About Us",
  "Services",
  "Gallery",
  "Contact Us",
  "Blog / News",
] as const;
const pageKey = z.enum(pageKeys);
const options = z.object({
  templateId:z.number().int().positive().optional(),
  designKey:z.string().max(30).optional(),
  layout:z.enum(["studio","journal","showcase"]).optional(),
  brand: z.string().trim().max(100),
  brief: z.string().trim().min(12).max(5000),
  type: z.string().min(1).max(70),
  goal: z.string().min(1).max(120),
  audience: z.string().max(180),
  language: z.enum(["English", "Arabic"]),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  style: z.string().min(1).max(70),
  pages: z
    .array(pageKey)
    .min(1)
    .max(6)
    .refine((v) => v.includes("Home") && new Set(v).size === v.length),
  typescript: z.boolean(),
  bootstrap: z.boolean(),
});
const common = { id: z.uuid(), revision: z.number().int().nonnegative() };
export const jobInput = z.discriminatedUnion("operation", [
  z.object({ ...common, operation: z.literal("generate"), options }),
  z.object({
    ...common,
    operation: z.literal("edit"),
    request: z.string().trim().min(4).max(5000),
    page: pageKey,
    section: z.number().int().min(0).max(7).nullable(),
    scope: z.enum(["content", "styles", "motion"]),
  }),
]);
type Input = z.infer<typeof jobInput>;
const imageId = z.union([
  z.enum(["studio", "wellness", "store", "property"]),
  z.uuid(),
]);
const section = z.object({
  title: z.string().trim().min(1).max(180),
  html: z.string().trim().min(1).max(12000),
  images: z.array(imageId).max(8),
});
const page = z.object({
  key: pageKey,
  sections: z.array(section).min(1).max(8),
});
const css = z
  .string()
  .max(18000)
  .refine((s) => !/[<\\]|@import|url\s*\(|image-set\s*\(/i.test(s));
const motion = z.enum(["fade", "slide", "zoom", "none"]);
const animationOptions = z
  .object({
    target: z.enum(["sections", "images", "headings"]),
    duration: z.number().int().min(100).max(4000),
    distance: z.number().int().min(1).max(120),
    easing: z.enum(["ease", "ease-in", "ease-out", "ease-in-out", "linear"]),
  })
  .optional();
type Project = {
  options: z.infer<typeof options>;
  pages: z.infer<typeof page>[];
  css: string;
  motion: z.infer<typeof motion>;
  animation?: z.infer<typeof animationOptions>;
};
const decode = <T>(v: unknown): T =>
  typeof v === "string" ? JSON.parse(v) : (v as T);
export const usedFils = (tokens: number) => Math.ceil(tokens / 200);
type LayoutSection={key:z.infer<typeof pageKey>;sections:number;photos?:number[]};
export async function layoutTemplates(before?:number){
  const fields = "id,layout,structure,design,featured";
  const [featured] = before ? [[]] : await db.query<RowDataPacket[]>(`SELECT ${fields} FROM builder_layout_templates WHERE featured=1 ORDER BY id`);
  const [recent] = await db.query<RowDataPacket[]>(`SELECT ${fields} FROM builder_layout_templates WHERE featured=0 AND design IS NOT NULL AND id<? ORDER BY id DESC LIMIT 24`,[before??4294967296]);
  return [...featured,...recent].map(r=>({...r,featured:Boolean(r.featured),design:decode(r.design),structure:decode<LayoutSection[]>(r.structure)}));
}
async function transaction<T>(fn: (c: PoolConnection) => Promise<T>) {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const value = await fn(c);
    await c.commit();
    return value;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
async function lock(c: PoolConnection, user: number) {
  await c.query("SELECT id FROM users WHERE id=? FOR UPDATE", [user]);
}
async function orgAndBalance(c: PoolConnection, user: number) {
  const [orgs] = await c.query<RowDataPacket[]>(
    "SELECT organization_id FROM client_ownerships WHERE client_user_id=? AND released_at IS NULL LIMIT 1",
    [user],
  );
  const org = orgs[0]?.organization_id;
  if (!org) return { org: null, balance: 0 };
  const [wallet] = await c.query<RowDataPacket[]>(
    "SELECT COALESCE(SUM(IF(direction='income',amount,-amount)),0) balance FROM platform_transactions WHERE organization_id=? AND customer_user_id=? AND currency='AED' AND status='completed'",
    [org, user],
  );
  return { org, balance: Number(wallet[0]?.balance || 0) };
}
async function ledger(
  c: PoolConnection,
  user: number,
  org: number,
  id: string,
  fils: number,
  credit: boolean,
) {
  if (!fils) return;
  await c.execute(
    `INSERT INTO platform_transactions(organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description) VALUES(?,?,?,'wallet',?,'AED','completed',?,?)`,
    [
      org,
      user,
      credit ? "income" : "subtraction",
      fils / 100,
      (credit ? "BUILD-RETURN-" : "BUILD-") + id,
      credit
        ? "Website builder unused reservation returned"
        : "Website builder prepaid token reservation",
    ],
  );
}
async function release(user: number, id: string) {
  await transaction(async (c) => {
    await lock(c, user);
    const [rows] = await c.query<RowDataPacket[]>(
      "SELECT * FROM builder_jobs WHERE id=? AND customer_id=? AND status='reserved' FOR UPDATE",
      [id, user],
    );
    const j = rows[0];
    if (!j) return;
    await ledger(c, user, j.organization_id, id, j.reserved_fils, true);
    await c.execute("UPDATE builder_jobs SET status='released' WHERE id=?", [
      id,
    ]);
  });
}
export async function releaseExpiredBuilderJobs() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id,customer_id FROM builder_jobs WHERE status='reserved' AND created_at < NOW() - INTERVAL 10 MINUTE LIMIT 100",
  );
  for (const j of rows) await release(j.customer_id, j.id);
}
async function readProject(c: PoolConnection, user: number) {
  const [rows] = await c.query<RowDataPacket[]>(
    "SELECT revision,content,preview_token FROM builder_projects WHERE customer_id=?",
    [user],
  );
  return {
    revision: Number(rows[0]?.revision || 0),
    project: rows[0] ? decode<Project>(rows[0].content) : null,
    previewToken: (rows[0]?.preview_token || null) as string | null,
  };
}
export async function builderState(user: number) {
  const c = await db.getConnection();
  try {
    let state = await readProject(c, user);
    if (state.project && !state.previewToken) {
      await c.execute(
        "UPDATE builder_projects SET preview_token=? WHERE customer_id=? AND preview_token IS NULL",
        [randomUUID(), user],
      );
      state = await readProject(c, user);
    }
    const { balance } = await orgAndBalance(c, user);
    const [jobs] = await c.query<RowDataPacket[]>(
      "SELECT id,status,operation,tokens,reserved_fils reservedFils,charged_fils chargedFils,created_at createdAt FROM builder_jobs WHERE customer_id=? ORDER BY created_at DESC,id DESC LIMIT 20",
      [user],
    );
    const [images] = await c.query<RowDataPacket[]>(
      "SELECT id,mime,bytes FROM builder_images WHERE customer_id=?",
      [user],
    );
    return {
      ...state,
      balance,
      jobs,
      images: Object.fromEntries(
        images.map((i) => [
          i.id,
          "data:" + i.mime + ";base64," + i.bytes.toString("base64"),
        ]),
      ),
    };
  } finally {
    c.release();
  }
}
export async function sharedPreview(token: string, slug?:string) {
  return transaction(async (c) => {
    const [rows] = await c.query<RowDataPacket[]>(
      "SELECT customer_id,content FROM builder_projects WHERE preview_token=?",
      [token],
    );
    if (!rows[0]) throw fail("This preview is unavailable.", 404);
    const {options,pages,css,motion,animation}=decode<Project>(rows[0].content);
    const {brand,language,color,bootstrap,layout,designKey}=options;
    const visiblePages=slug?pages.map(p=>p.key.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"")===slug?p:{...p,sections:[]}):pages;
    const ids=[...new Set(visiblePages.flatMap(p=>p.sections.flatMap(s=>s.images)).filter(id=>id.length===36))];
    const images=ids.length?(await c.query<RowDataPacket[]>(
      "SELECT id,mime,bytes FROM builder_images WHERE customer_id=? AND id IN (?)",
      [rows[0].customer_id,ids],
    ))[0]:[];
    return {
      project: {options:{brand,language,color,bootstrap,layout:layout||"studio",designKey},pages:visiblePages,css,motion,animation},
      images: Object.fromEntries(
        images.map((i) => [
          i.id,
          "data:" + i.mime + ";base64," + i.bytes.toString("base64"),
        ]),
      ),
    };
  });
}
async function assertIdle(c: PoolConnection, user: number) {
  const [pending] = await c.query<RowDataPacket[]>(
    "SELECT id FROM builder_jobs WHERE customer_id=? AND status='reserved' LIMIT 1",
    [user],
  );
  if (pending.length)
    throw fail("A website generation is already in progress.");
}
const policy = `You design polished, small static websites. Return only JSON matching the requested schema. Write specific, well-structured content in the chosen language. Use elegant editorial layouts and relevant images. Each section is {title,html,images}. html is a body fragment using paragraphs, headings, lists, divs, links and semantic markup. Put photos in the images array; use studio, wellness, store, property or an existing image ID from the context. Include a relevant hero photo. Each page is {key,sections}. CSS is local stylesheet rules, no URLs, imports, escapes or HTML. The wrapper provides .site-header, .site-section, .section-copy, .section-images, .site-footer, --accent. Motion is one of fade, slide, zoom, none. Only static content, no scripts, forms, network calls, backend or external resources. Use Bootstrap classes only if requested. Use the selected layout and templateStructure section counts and image positions when supplied. Home opens with a clear value proposition and links to a requested page. About describes the company and its approach. Services groups offerings and next steps. Gallery leads with captioned images. Contact presents supplied contact methods. Blog / News groups article summaries. Each section already has a rendered heading from title; start html with its supporting content. Use relative page filenames for navigation. Use var(--brand) for primary accents; do not add branding with pseudo-elements or restyle the global shell. Do not invent contact details or testimonials.`;
async function createChange(input: Input, current: Project | null, structure:LayoutSection[], designGuide:string) {
  const generate = input.operation === "generate";
  const target = !generate
    ? current?.pages.find((p) => p.key === input.page)
    : undefined;
  const selected =
    !generate && input.section !== null
      ? target?.sections[input.section]
      : undefined;
  const context = generate
    ? {...input.options,designGuide,templateStructure:structure.filter(p=>input.options.pages.includes(p.key))}
    : {
        options: current!.options,
        scope: input.scope,
        request: input.request,
        context:
          input.scope === "styles"
            ? current!.css
            : input.scope === "motion"
              ? current!.motion
              : selected || target,
      };
  const shape = generate
    ? "Create an original design following the designGuide, adapting its subject matter to the customer brief. Where the brief gives a business name, use it. If the brand field is empty, return a brand derived from the brief (up to 100 characters). Include exactly these page keys: " +
      input.options.pages.join(", ")
    : input.scope === "styles"
      ? "Return {css} with the revised stylesheet."
      : input.scope === "motion"
        ? "Return {motion}."
        : selected
          ? "Return {section} for only the requested section."
          : "Return {page} for only the requested page.";
  const motionPrompt =
    generate || input.scope === "motion"
      ? ' Include animation settings {target:"sections"|"images"|"headings",duration:100..4000 in milliseconds,distance:1..120 in pixels,easing:"ease"|"ease-in"|"ease-out"|"ease-in-out"|"linear"} tailored to the request.'
      : "";
  const obj = (properties: Record<string, unknown>) => ({
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const str = { type: "string" };
  const choices = (values: string[]) => ({ type: "string", enum: values });
  const array = (items: object) => ({ type: "array", items });
  const validImages = [
    ...new Set([
      "studio",
      "wellness",
      "store",
      "property",
      ...(current?.pages.flatMap((p) => p.sections.flatMap((s) => s.images)) ||
        []),
    ]),
  ];
  const sectionShape = obj({
    title: str,
    html: str,
    images: array(choices(validImages)),
  });
  const pageShape = obj({
    key: choices(generate ? input.options.pages : [input.page]),
    sections: array(sectionShape),
  });
  const motionFields = {
    motion: choices(motion.options),
    animation: obj({
      target: choices(["sections", "images", "headings"]),
      duration: { type: "integer" },
      distance: { type: "integer" },
      easing: choices(["ease", "ease-in", "ease-out", "ease-in-out", "linear"]),
    }),
  };
  const schema = generate
    ? obj({ ...(!input.options.brand ? {brand:str} : {}), pages: array(pageShape), css: str, ...motionFields })
    : input.scope === "styles"
      ? obj({ css: str })
      : input.scope === "motion"
        ? obj(motionFields)
        : selected
          ? obj({ section: sectionShape })
          : obj({ page: pageShape });
  let tokens = 0;
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await generateWebsiteCode(
      policy +
        " " +
        shape +
        motionPrompt +
        " For pages without a template structure, use 2–4 concise sections. CSS must be under 18,000 characters." +
        feedback,
      JSON.stringify(context),
      schema,
    );
    tokens += response.tokens;
    try {
      return { next: applyOutput(response.output), tokens };
    } catch (error) {
      const issue =
        error instanceof z.ZodError
          ? error.issues
              .slice(0, 4)
              .map((i) => i.path.join(".") + " (" + i.code + ")")
              .join(", ")
          : "page keys or image identifiers";
      if (attempt === 1)
        throw Object.assign(
          new Error(
            "The generated website did not match its requested structure.",
          ),
          { code: "builder_invalid_output", fields: issue },
        );
      feedback =
        " Correct the previous response's invalid fields: " +
        issue +
        ". Use exact page keys, listed image IDs, and short CSS without imports, URLs or escapes.";
    }
  }
  throw new Error("Website generation exhausted retries.");
  function applyOutput(output: Record<string, any>) {
    let next: Project;
    if (generate) {
      const result = z
        .object({
          pages: z.array(page).max(6),
          css,
          motion,
          animation: animationOptions,
        })
        .parse(output);
      if (
        result.pages.length !== input.options.pages.length ||
        input.options.pages.some((k) => !result.pages.find((p) => p.key === k))
      )
        throw Error("Incomplete page set.");
      next = {
        ...result,
        options: {...input.options,brand:input.options.brand || z.string().trim().min(1).max(100).parse(output.brand)},
        pages: input.options.pages.map((k) =>
          result.pages.find((p) => p.key === k)!,
        ),
      };
    } else {
      next = structuredClone(current!);
      if (input.scope === "styles") next.css = css.parse(output.css);
      else if (input.scope === "motion") {
        next.motion = motion.parse(output.motion);
        next.animation = animationOptions.parse(output.animation);
      } else {
        const p = next.pages.find((p) => p.key === input.page)!;
        if (input.section !== null)
          p.sections[input.section] = section.parse(output.section);
        else {
          const replacement = page.parse(output.page);
          if (replacement.key !== p.key) throw Error("Wrong page.");
          p.sections = replacement.sections;
        }
      }
    }
    if (
      next.pages.some((p) =>
        p.sections.some((s) => s.images.some((i) => !validImages.includes(i))),
      )
    )
      throw Error("Unknown project image.");
    return next;
  }
}
export async function runBuilderJob(user: number, input: Input) {
  const hold =
    5000 * (input.operation === "generate" ? input.options.pages.length : 1);
  const reservation = await transaction(async (c) => {
    await lock(c, user);
    const [existing] = await c.query<RowDataPacket[]>(
      "SELECT status FROM builder_jobs WHERE id=? AND customer_id=?",
      [input.id, user],
    );
    if (existing.length) return { duplicate: true as const };
    await assertIdle(c, user);
    const { project, revision } = await readProject(c, user);
    if (revision !== input.revision)
      throw fail("The website has changed. Refresh before editing.");
    if (input.operation === "edit") {
      const target = project?.pages.find((p) => p.key === input.page);
      if (
        !target ||
        (input.section !== null && !target.sections[input.section])
      )
        throw fail("Choose an existing page or section.");
    }
    let structure:LayoutSection[]=[];
    let designGuide="";
    if(input.operation==="generate"){
      const [templates]=await c.query<RowDataPacket[]>(input.options.templateId
        ? "SELECT id,layout,structure,design,featured FROM builder_layout_templates WHERE id=? AND design IS NOT NULL"
        : "SELECT id,layout,structure,design,featured FROM builder_layout_templates WHERE featured=1 ORDER BY id LIMIT 1",[...(input.options.templateId?[input.options.templateId]:[])]);
      if(!templates[0])throw fail("Choose an available website template.");
      const design=decode<{key:string;guide:string}>(templates[0].design);
      input.options.templateId=templates[0].id;
      input.options.designKey=design.key;
      designGuide=design.guide;
      input.options.layout=templates[0].layout;
      structure=design.key==="black" && templates[0].featured ? [] : decode<LayoutSection[]>(templates[0].structure);
    }
    const { org, balance } = await orgAndBalance(c, user);
    if (!org || Math.round(balance * 100) < hold)
      throw fail("Top up your wallet before using the website builder.", 402);
    await ledger(c, user, org, input.id, hold, false);
    await c.execute(
      "INSERT INTO builder_jobs(id,customer_id,organization_id,operation,status,reserved_fils) VALUES(?,?,?,?,'reserved',?)",
      [input.id, user, org, input.operation, hold],
    );
    return { duplicate: false as const, project, org, structure, designGuide };
  });
  if (!reservation.duplicate) {
    try {
      const { next, tokens } = await createChange(input, reservation.project,reservation.structure,reservation.designGuide);
      const charge = usedFils(tokens);
      if (charge > hold) throw Error("Usage exceeded the reservation.");
      await transaction(async (c) => {
        await lock(c, user);
        const [jobs] = await c.query<RowDataPacket[]>(
          "SELECT status FROM builder_jobs WHERE id=? FOR UPDATE",
          [input.id],
        );
        if (jobs[0]?.status !== "reserved") throw fail("Reservation expired.");
        await c.execute(
          "INSERT INTO builder_projects(customer_id,revision,content,preview_token) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE revision=VALUES(revision),content=VALUES(content),preview_token=IF(?,VALUES(preview_token),COALESCE(preview_token,VALUES(preview_token)))",
          [
            user,
            input.revision + 1,
            JSON.stringify(next),
            randomUUID(),
            input.operation === "generate",
          ],
        );
        await ledger(c, user, reservation.org, input.id, hold - charge, true);
        await c.execute(
          "UPDATE builder_jobs SET status='completed',tokens=?,charged_fils=? WHERE id=?",
          [tokens, charge, input.id],
        );
        await pruneImages(c, user, next);
        if(input.operation==="generate"){
          const outline=next.pages.map(p=>({key:p.key,sections:p.sections.length,photos:p.sections.map(s=>s.images.length)}));
          await c.execute("INSERT INTO builder_layout_templates(layout,structure,design) SELECT layout,?,design FROM builder_layout_templates WHERE id=?",[JSON.stringify(outline),next.options.templateId!]);
        }
      });
    } catch (error) {
      await release(user, input.id);
      const e = error as {
        statusCode?: number;
        status?: number;
        code?: string;
        name?: string;
        fields?: string;
      };
      console.warn("Website generation failed", {
        jobId: input.id,
        stage: e.code || e.name,
        status: e.status || e.statusCode,
        fields: e.fields,
      });
      if (e.statusCode === 503) throw error;
      const reason =
        e.code === "builder_invalid_output"
          ? "The AI returned an invalid website layout."
          : e.code === "builder_output_limit"
            ? "The AI reached its output limit. Try fewer pages or a shorter brief."
            : e.status === 429
              ? "The AI provider has reached its rate or quota limit."
              : e.status === 401 || e.status === 403
                ? "The AI provider rejected the platform credentials."
                : e.status === 400 || e.status === 404
                  ? "The configured AI model could not accept the generation request."
                  : e.name === "APIConnectionTimeoutError"
                    ? "The AI provider timed out."
                    : "The website could not be generated or saved.";
      throw fail(
        reason +
          " The reservation was returned to your wallet. Reference " +
          input.id +
          ".",
        502,
      );
    }
  }
  return builderState(user);
}
async function pruneImages(c: PoolConnection, user: number, p: Project) {
  const used = p.pages
    .flatMap((pg) => pg.sections.flatMap((s) => s.images))
    .filter((s) => s.length === 36);
  if (used.length)
    await c.query(
      "DELETE FROM builder_images WHERE customer_id=? AND id NOT IN (?)",
      [user, used],
    );
  else
    await c.execute("DELETE FROM builder_images WHERE customer_id=?", [user]);
}
export const uploadInput = z.object({
  revision: z.number().int(),
  page: pageKey,
  section: z.number().int().min(0).max(7),
  index: z.number().int().min(0).max(7).nullable(),
  data: z.string().max(1400000),
});
export async function editImage(
  user: number,
  input: z.infer<typeof uploadInput>,
) {
  const match = /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/=]+)$/.exec(
    input.data,
  );
  if (!match) throw fail("Select a JPEG, PNG or WebP image.", 400);
  const bytes = Buffer.from(match[2]!, "base64");
  const mime = match[1];
  const valid =
    mime === "jpeg"
      ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      : mime === "png"
        ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
        : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid || bytes.length > 1024 * 1024)
    throw fail("Use a valid image under 1 MB.", 400);
  await transaction(async (c) => {
    await lock(c, user);
    await assertIdle(c, user);
    const { project, revision } = await readProject(c, user);
    const s = project?.pages.find((p) => p.key === input.page)?.sections[
      input.section
    ];
    if (!project || !s || revision !== input.revision)
      throw fail("Refresh the project before editing images.");
    if (input.index === null && s.images.length >= 8)
      throw fail("This section already has eight images.");
    if (input.index !== null && input.index >= s.images.length)
      throw fail("Image changed. Refresh the page.");
    const id = randomUUID();
    s.images.splice(
      input.index ?? s.images.length,
      input.index === null ? 0 : 1,
      id,
    );
    const uploaded = new Set(
      project.pages
        .flatMap((p) => p.sections.flatMap((s) => s.images))
        .filter((s) => s.length === 36),
    );
    if (uploaded.size > 12)
      throw fail("A small website supports up to 12 uploaded images.");
    await c.execute(
      "INSERT INTO builder_images(id,customer_id,mime,bytes) VALUES(?,?,?,?)",
      [id, user, "image/" + mime, await storeBuilderImage(bytes)],
    );
    await c.execute(
      "UPDATE builder_projects SET revision=revision+1,content=? WHERE customer_id=?",
      [JSON.stringify(project), user],
    );
    await pruneImages(c, user, project);
  });
  return builderState(user);
}
