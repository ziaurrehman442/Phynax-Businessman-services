import { expect, it } from "vitest";
import { pageFromPath, pathForPage } from "./routing";
it("restores the customer, agent and super-admin service pages from their URLs",()=>{
  expect(pageFromPath("user",pathForPage("user","Domains & hosting"))).toBe("Domains & hosting");
  expect(pageFromPath("agent",pathForPage("agent","Referral commissions"))).toBe("Referral commissions");
  expect(pageFromPath("super_admin",pathForPage("super_admin","Hosting providers"))).toBe("Hosting providers");
});
it("keeps the provider controls and agent balance out of company administration",()=>{
  expect(pageFromPath("admin","/admin/hosting-providers")).toBeNull();
  expect(pageFromPath("admin","/admin/referral-commissions")).toBeNull();
});

