import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { availability, checkout, purchase } from "../src/services/upmind.service.js";
import { db } from "../src/database/pool.js";

vi.mock("../src/database/pool.js", () => ({db:{query:vi.fn(),getConnection:vi.fn()}}));
vi.mock("../src/utils/security.js", () => ({encryptSecret:vi.fn(),decryptSecret:vi.fn()}));

const order=purchase.parse({
  id:"cb4f8626-9f4f-46e6-ad97-e0e794edc55b",domain:"example.com",domainOffer:1,hostingOffer:null,total:50,referral:null,
  contact:{name:"Example Owner",email:"buyer@example.com",phone:"+971501234567",address1:"Example Street",city:"Dubai",state:"Dubai",postcode:"00000",country_code:"AE"}
});
beforeEach(()=>{vi.stubEnv("UPMIND_API_TOKEN","test-token");vi.mocked(db.query).mockResolvedValue([[],[]]);});
afterEach(()=>{vi.clearAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("uses Upmind for a fresh availability check before checkout",async()=>{
  const fetch=vi.fn().mockResolvedValue(Response.json({data:{domain:"example.com",can_register:true,is_premium:true}}));
  vi.stubGlobal("fetch",fetch);
  await expect(checkout(1,order)).rejects.toThrow("no longer available");
  expect(fetch).toHaveBeenCalledWith("https://api.upmind.io/api/admin/modules/web_hosting/domains/availability/example.com?currency_code=AED&no_cache=1",expect.objectContaining({method:"GET"}));
  expect(db.getConnection).not.toHaveBeenCalled();
});
it("does not sell a different domain returned by an upstream lookup",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json({data:{domain:"other.com",can_register:true,is_premium:false}})));
  await expect(availability("example.com")).rejects.toThrow("confirm availability");
});
it("returns a customer's previously paid order without another availability check or debit",async()=>{
  vi.mocked(db.query).mockResolvedValueOnce([[{id:order.id}],[]] as never);
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  await expect(checkout(1,order)).resolves.toEqual({id:order.id});
  expect(fetch).not.toHaveBeenCalled();
  expect(db.getConnection).not.toHaveBeenCalled();
});

