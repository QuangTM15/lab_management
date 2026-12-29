import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const express = require("express");
const { Limits } = require("../apps/api/dist/auth/limits");
const { requestBudget, importGate } = require("../apps/api/dist/auth/http-security");
const { hash, verify } = require("../apps/api/dist/auth/policy");

test("Argon2id hashes are salted, verify correctly and never contain raw passwords", async () => {
  const pass = "Example!A99";
  const a = await hash(pass), b = await hash(pass);
  assert.match(a, /^\$argon2id\$/);
  assert.notEqual(a, b);
  assert.ok(!a.includes(pass));
  assert.equal(await verify(a, pass), true);
  assert.equal(await verify(a, pass + "x"), false);
});

test("rate limiting stays bounded and source limits can be released", () => {
  const limits = new Limits();
  assert.equal(limits.hit("guest:127.0.0.1", 1, "127.0.0.1"), "ok");
  assert.equal(limits.hit("guest:127.0.0.1", 1, "127.0.0.1"), "first");
  assert.equal(limits.hit("guest:127.0.0.1", 1, "127.0.0.1"), "limited");
  assert.equal(limits.list().length, 1);
  limits.clear("127.0.0.1");
  assert.equal(limits.hit("guest:127.0.0.1", 1, "127.0.0.1"), "ok");
});

test("early guard rejects anonymous or member upload before body parsing", async t => {
  process.env.WEB_ORIGIN = "http://localhost:3000";
  const limits = new Limits();
  const app = express();
  app.use(requestBudget(limits));
  const db = { session: { findUnique: async () => ({ expiresAt: new Date(Date.now()+60000), user:{state:"ACTIVE",role:"MEMBER"} }) } };
  let parsed = 0;
  app.use("/upload", importGate(db), (_req,_res,next)=>{parsed++;next();}, express.json());
  app.post("/upload", (_req,res)=>res.json({ok:true}));
  const server = app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  t.after(()=>server.close());
  const url = "http://127.0.0.1:"+server.address().port+"/upload";
  for(const [cookie,status] of [["",401],["lab_session="+"a".repeat(64),403]]) {
    const r=await fetch(url,{method:"POST",headers:{origin:process.env.WEB_ORIGIN,"x-lab-request":"1","content-type":"application/json",cookie},body:"not json"});
    assert.equal(r.status,status);
    assert.equal(r.headers.get("cache-control"),"no-store");
    await r.text();
  }
  assert.equal(parsed,0);
});
