import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { searchDomains, domainStatus, providerCatalog, checkout, purchase } from "../src/services/upmind.service.js";
import { db } from "../src/database/pool.js";

vi.mock("../src/database/pool.js", () => ({db:{query:vi.fn(),getConnection:vi.fn()}}));
vi.mock("../src/utils/security.js", () => ({encryptSecret:vi.fn(),decryptSecret:vi.fn()}));

const order=purchase.parse({
  id:"cb4f8626-9f4f-46e6-ad97-e0e794edc55b",domain:"example.com",domainOffer:1,hostingOffer:null,total:50,referral:null,
  contact:{name:"Example Owner",email:"buyer@example.com",phone:"+971501234567",address1:"Example Street",city:"Dubai",state:"Dubai",postcode:"00000",country_code:"AE"}
});
beforeEach(()=>{vi.stubEnv("UPMIND_API_TOKEN","test-token");vi.mocked(db.query).mockResolvedValue([[],[]]);});
afterEach(()=>{vi.clearAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("excludes a stale local offer when Upmind no longer lists it",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockImplementation(async()=>Response.json({data:[],total:0})));
  await expect(checkout(1,order)).rejects.toThrow("package is no longer available");
  expect(db.getConnection).not.toHaveBeenCalled();
});
it("does not sell a different domain returned by an upstream lookup",async()=>{
  const provider={id:"registrar",category_id:"domains",provider_id:"namesilo",category:"Domain Names",provider:"NameSilo",preferred:true,name:"Registrar"};
  const fetch=vi.fn().mockResolvedValue(Response.json({data:{results:[{status:"ok",data:{domains:[{domain:"other.com",can_register:true,is_premium:false}]}}]}}));
  vi.stubGlobal("fetch",fetch);
  await expect(domainStatus("example.com",provider)).rejects.toThrow("confirm domain availability");
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toMatchObject({configuration_id:"registrar",function_name:"domainAvailabilityCheck",parameter_values:{sld:"example",tlds:["com"]}});
});
it("returns a customer's previously paid order without another availability check or debit",async()=>{
  vi.mocked(db.query).mockResolvedValueOnce([[{id:order.id}],[]] as never);
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  await expect(checkout(1,order)).resolves.toEqual({id:order.id});
  expect(fetch).not.toHaveBeenCalled();
  expect(db.getConnection).not.toHaveBeenCalled();
});


it("uses an annual AED price and the hosting provider's package identifier",async()=>{
  const config={id:"config",category_id:"hosting",provider_id:"20i",name:"Hosting",enabled:true,enabled_for_setup:true,category:{name:"Web Hosting"},provider:{name:"20i"}};
  const product={id:"bronze",name:"Bronze",provision_category_id:"hosting",provision_provider_id:"20i",clients_can_order:1,available_for_sales:1,
    provision_field_values:[{blueprint_field:{name:"package_name"},value:"42"}],
    prices:[{currency_code:"USD",price:80,billing_cycle_months:12,available_for_clients:true},{currency_code:"AED",price:55,billing_cycle_months:1,available_for_clients:true},{currency_code:"AED",price:550,billing_cycle_months:12,available_for_clients:true}]};
  vi.stubGlobal("fetch",vi.fn(async(url:string)=>Response.json({data:url.includes("/products?")?[product]:[config],total:1})));
  const groups=await providerCatalog();
  expect(groups.find(g=>g.category==="Web Hosting")?.packages[0]).toMatchObject({label:"Bronze",sku:"42",price:550,issue:""});
});

it("searches all catalogue extensions for a bare name and shows available matches first", async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({total:2,data:[
    {id:"com",tld:".com",domain_available:false},{id:"net",tld:".net",domain_available:true}
  ]}));
  vi.stubGlobal("fetch",fetch);
  expect((await searchDomains(" NeXa ")).map(r=>r.domain)).toEqual(["nexa.net","nexa.com"]);
  const query = new URL(fetch.mock.calls[0]![0]).searchParams;
  expect(query.get("sld")).toBe("nexa");
  expect(query.has("tlds[]")).toBe(false);
  expect((await searchDomains("nexa.com")).map(r=>r.domain)).toEqual(["nexa.com"]);
  expect(new URL(fetch.mock.calls[1]![0]).searchParams.get("tlds[]")).toBe("com");
  await expect(searchDomains("bad name")).rejects.toMatchObject({statusCode:400});
});
