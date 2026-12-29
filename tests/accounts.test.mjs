// Integration suite: only a new disposable loopback database, no external email.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Client } = require("pg");
const { NestFactory } = require("@nestjs/core");
const { AppModule } = require("../apps/api/dist/app.module");
const { Mailer, mailContent } = require("../apps/api/dist/auth/mailer");
const { PrismaService } = require("../apps/api/dist/database/prisma.service");
const { bootstrapAdmin } = require("../apps/api/dist/admin");

test("Phase 02: HTTP + PostgreSQL", async (t) => {
  const dbName = "lab_test_" + randomBytes(8).toString("hex");
  const pass = parseEnv(
    readFileSync("apps/api/.env.catalog.local", "utf8"),
  ).POSTGRES_PASSWORD;
  assert.match(pass, /^[0-9a-f]{48}$/);
  const address = "postgresql://lab_dev:" + pass + "@127.0.0.1:55433/";
  const pg = new Client({ connectionString: address + "postgres" });
  await pg.connect();
  let app;
  let created = false;
  t.after(async () => {
    try {
      if (app) await app.close();
      if (created) await pg.query("DROP DATABASE " + dbName + " WITH (FORCE)");
    } finally {
      await pg.end();
    }
  });
  await pg.query("CREATE DATABASE " + dbName);
  created = true;
  process.env.DATABASE_URL = address + dbName;
  process.env.NODE_ENV = "test";
  delete process.env.SMTP_HOST;
  const origin = (process.env.WEB_ORIGIN = "http://localhost:3000");
  const tmp = new Client({ connectionString: process.env.DATABASE_URL });
  await tmp.connect();
  try {
    const root = "apps/api/prisma/migrations";
    for (const dir of readdirSync(root)
      .filter((x) => /^\d/.test(x))
      .sort())
      await tmp.query(
        readFileSync(root + "/" + dir + "/migration.sql", "utf8"),
      );
  } finally {
    await tmp.end();
  }
  app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const db = app.get(PrismaService);
  await db.zone.createMany({
    data: [
      { code: "B", name: "Zone B" },
      { code: "C", name: "Zone C" },
    ],
  });
  const mail = {};
  const delivered = [];
  let failMail = false;
  assert.throws(
    () => app.get(Mailer).assertConfigured(),
    /disabled in automated tests/,
  );
  app.get(Mailer).send = async (email, purpose, raw) => {
    delivered.push({ email, purpose });
    if (failMail) return false;
    mail[purpose] = raw;
    return true;
  };
  await app.listen(0, "127.0.0.1");
  const url = await app.getUrl();
  async function request(
    route,
    data,
    cookie = "",
    expected = data ? 201 : 200,
    from = origin,
  ) {
    const r = await fetch(url + "/" + route, {
      method: data ? "POST" : "GET",
      headers: {
        cookie,
        origin: from,
        "content-type": "application/json",
        "x-lab-request": "1",
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await r.json();
    assert.equal(
      r.status,
      expected,
      route + " " + (result.message || r.status),
    );
    return {
      ...result,
      cookie: r.headers.get("set-cookie")?.split(";")[0],
      setCookie: r.headers.get("set-cookie"),
    };
  }
  const password = "Lab!9" + randomBytes(10).toString("hex");
  const admin = {
    name: "Lab Owner",
    username: "owner",
    email: "owner@example.org",
    password,
  };
  const member = {
    username: "quang",
    email: "member@example.org",
    phone: "0912345678",
    name: "Test Member",
    studentId: "AS123",
    memberType: "STUDENT",
    major: "AS",
    password,
    confirm: password,
  };
  const sign = (login, pass = password, status = 201) =>
    request("auth/login", { login, password: pass }, "", status);
  const manage = (cookie, id, action, extra = {}, status = 201) =>
    request(
      "accounts/manage",
      { id, action, password, ...extra },
      cookie,
      status,
    );
  let owner, a, m, b, user;
  await t.test("one-time bootstrap and protected inventory", async () => {
    owner = await bootstrapAdmin(db, admin);
    await assert.rejects(bootstrapAdmin(db, admin), /ALREADY_EXISTS/);
    await request("inventory", null, "", 401);
    await request("inventory/filters", null, "", 401);
    await request(
      "auth/login",
      { login: "owner", password },
      "",
      403,
      "http://other.invalid",
    );
    a = (await sign("owner")).cookie;
    assert.ok(a);
    await request("inventory", null, a);
    assert.equal(
      (await request("accounts/managed-zones", null, a))[1].code,
      "C",
    );
    assert.match((await request("auth/me", null, a)).email, /example.org$/);
    await manage(a, owner, "ROLE", { role: "MEMBER", password: "wrong" }, 403);
    await manage(a, owner, "DELETE", {}, 409);
  });
  await t.test("reject weak passwords and role injection", async () => {
    for (const weak of [
      "Ab1!",
      "onlylower1!",
      "ONLYUPPER1!",
      "NoDigits!",
      "NoSymbols1",
      "Password1!",
    ])
      await request(
        "auth/register",
        { ...member, password: weak, confirm: weak },
        "",
        400,
      );
    await request("auth/register", { ...member, role: "ADMIN" }, "", 400);
  });
  await t.test("verify once, then require admin approval", async () => {
    await request("auth/register", member);
    user = await db.user.findUniqueOrThrow({ where: { email: member.email } });
    assert.equal(user.role, "MEMBER");
    assert.match(user.passwordHash, /^\$argon2id/);
    assert.equal((await sign(member.email)).state, "UNVERIFIED");
    await manage(a, user.id, "APPROVE", {}, 409);
    await request(
      "auth/resend",
      { email: member.email, password: "incorrect" },
      "",
      401,
    );
    failMail = true;
    assert.equal(
      (await request("auth/resend", { email: member.email, password }))
        .delivery,
      "FAILED",
    );
    failMail = false;
    assert.equal(
      (await request("auth/resend", { email: member.email, password }))
        .delivery,
      "SENT",
    );
    const verify = { token: mail.VERIFY, password };
    await request("auth/verify", verify);
    await request("auth/verify", verify, "", 400);
    const pending = await sign(member.username);
    assert.equal(pending.state, "PENDING");
    assert.equal(pending.cookie, "lab_session=");
    const approved = await manage(a, user.id, "APPROVE");
    assert.equal(approved.notification, "SENT");
    assert.ok(
      delivered.some(
        (d) => d.email === member.email && d.purpose === "APPROVED",
      ),
    );
    m = (await sign(member.email)).cookie;
  });
  await t.test(
    "directory privacy, RBAC, CSRF and session isolation",
    async () => {
      const people = await request("accounts/members", null, m);
      assert.equal(
        Object.keys(people).filter((k) => /^\d+$/.test(k)).length,
        2,
      );
      for (const field of ["email", "studentId", "phone", "passwordHash"])
        assert.ok(!(field in people[0]));
      await request("accounts/admin", null, m, 403);
      await request("accounts/managed-zones", null, m, 403);
      await request("accounts/release", { ip: "127.0.0.1" }, m, 403);
      await request("accounts/revoke", { userId: owner }, m, 403);
      await request("auth/logout", {}, m, 403, "https://other.invalid");
      await manage(a, user.id, "ROLE", { role: "MANAGER", zones: ["B"] });
      await request("inventory", null, m, 401);
      m = (await sign(member.email)).cookie;
      const me = await request("auth/me", null, m);
      assert.equal(me.assignments[0].zone.code, "B");
      const zones = await request("accounts/managed-zones", null, m);
      assert.equal(zones[0].code, "B");
      assert.equal(zones[1], undefined);
      const second = (await sign(member.username)).cookie;
      const session = await request("auth/me", null, second);
      const revoked = await request(
        "accounts/revoke",
        { userId: user.id, sessionId: session.sessionId },
        second,
      );
      assert.equal(revoked.cookie, "lab_session=");
      await request("auth/me", null, second, 401);
      await request("auth/me", null, m);
      await request("accounts/security", null, m, 403);
    },
  );
  await t.test("member detail protects contact fields and respects sharing preferences", async () => {
    const route = "accounts/members/" + user.id;
    const ownerRoute = "accounts/members/" + owner;
    await request(route, null, "", 401);
    await request("accounts/members/invalid", null, m, 400);
    const viewer = await db.user.create({
      data: {
        username: "contact_viewer",
        name: "Contact Viewer",
        email: "viewer@example.org",
        passwordHash: "disabled",
        state: "ACTIVE",
      },
    });
    const raw = randomBytes(32).toString("hex");
    const { createHash } = await import("node:crypto");
    await db.session.create({
      data: {
        userId: viewer.id,
        hash: createHash("sha256").update(raw).digest("hex"),
        ip: "127.0.0.1",
        agent: "test",
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    const cookie = "lab_session=" + raw;
    const profile = {
      name: member.name, phone: member.phone, memberType: "STUDENT",
      major: "AS", cohort: "20A", bio: "Robotics", skills: "Embedded",
      interests: "", website: "", avatar: "bot",
    };
    try {
      const hidden = await request(route, null, cookie);
      for (const field of ["phone", "email", "studentId"])
        assert.equal(hidden[field], null);
      for (const field of ["passwordHash", "failures", "sessions", "username", "sharePhone", "shareEmail", "shareStudentId"])
        assert.ok(!(field in hidden));
      assert.equal((await request(ownerRoute, null, m)).email, null);
      const self = await request(route, null, m);
      const adminView = await request(route, null, a);
      for (const result of [self, adminView]) {
        assert.equal(result.phone, member.phone);
        assert.equal(result.email, member.email);
        assert.equal(result.studentId, member.studentId);
      }
      const identity = await request("auth/me", null, m);
      assert.equal(identity.sharePhone, false);
      assert.equal(identity.shareEmail, false);
      assert.equal(identity.shareStudentId, false);
      await request("accounts/profile", { ...profile, sharePhone: "true" }, m, 400);
      await request("accounts/profile", { ...profile, id: owner, sharePhone: true }, m, 400);
      await request("accounts/profile", { ...profile, sharePhone: true }, m, 403, "https://other.invalid");
      await request("accounts/profile", {
        ...profile, sharePhone: true, shareEmail: false, shareStudentId: false,
      }, m);
      const phoneOnly = await request(route, null, cookie);
      assert.equal(phoneOnly.phone, member.phone);
      assert.equal(phoneOnly.email, null);
      assert.equal(phoneOnly.studentId, null);
      assert.equal(phoneOnly.cohort, "20A");
      assert.equal(phoneOnly.bio, profile.bio);
      await request("accounts/profile", profile, m);
      assert.equal((await request(route, null, cookie)).phone, member.phone);
      await request("accounts/profile", {
        ...profile, sharePhone: false, shareEmail: true, shareStudentId: true,
      }, m);
      const shared = await request(route, null, cookie);
      assert.equal(shared.phone, null);
      assert.equal(shared.email, member.email);
      assert.equal(shared.studentId, member.studentId);
      const people = await request("accounts/members", null, cookie);
      for (const person of Object.values(people).filter(p => p?.id)) {
        for (const field of ["email", "phone", "studentId", "passwordHash"])
          assert.ok(!(field in person));
      }
      await request("accounts/profile", {
        ...profile, shareEmail: false, shareStudentId: false,
      }, m);
      const privateAgain = await request(route, null, cookie);
      assert.equal(privateAgain.email, null);
      assert.equal(privateAgain.studentId, null);
      const response = await fetch(url + "/" + route, { headers: { cookie } });
      assert.equal(response.headers.get("cache-control"), "no-store");
      await response.text();
      await db.user.update({ where: { id: viewer.id }, data: { state: "PENDING" } });
      await request(route, null, cookie, 401);
      await request("accounts/members/" + viewer.id, null, m, 404);
      await request("accounts/members/" + viewer.id, null, a, 404);
    } finally {
      await db.session.deleteMany({ where: { userId: viewer.id } });
      await db.user.delete({ where: { id: viewer.id } });
    }
  });
  await t.test("reject identity type change and out-of-zone inventory requests", async () => {
    await request("accounts/profile", { name: member.name, phone: member.phone, memberType: "TEACHER",
      bio: "", skills: "", interests: "", website: "", avatar: "bot" }, m, 403);
    const zone = await db.zone.findUniqueOrThrow({ where: { code: "C" } });
    await request("inventory/manage/options", null, m);
    await request("inventory/manage?zoneId=" + zone.id, null, m, 403);
    const forged = await request("auth/me", null, "lab_session=not-a-session", 401);
    assert.match(forged.setCookie, /lab_session=/);
  });
  await t.test("borrow handover restricted; authorized managers and admins can receive returns", async () => {
    const zone = await db.zone.findUniqueOrThrow({ where: { code: "B" } });
    const category = await db.category.create({data:{name:"Security test"}});
    const component = await db.component.create({data:{name:"Security test component", unit:"cái",categoryId:category.id}});
    const stock = await db.inventory.create({data:{componentId:component.id,zoneId:zone.id,available:10}});
    const borrower = await db.user.create({data:{username:"security_borrower",name:"Borrower",email:"borrow@example.org",passwordHash:"disabled",state:"ACTIVE"}});
    const raw = randomBytes(32).toString("hex");
    const { createHash } = await import("node:crypto");
    await db.session.create({data:{userId:borrower.id,hash:createHash("sha256").update(raw).digest("hex"),ip:"127.0.0.1",agent:"test",expiresAt:new Date(Date.now()+600000)}});
    const borrowCookie = "lab_session=" + raw;
    const { randomUUID } = await import("node:crypto");
    const created = await request("borrow",{batchId:randomUUID(),purpose:"Security test",dueDate:"2099-01-01",items:[{inventoryId:stock.id,quantity:2}]},borrowCookie);
    const ticket = created[0];
    const act = (cookie, action, extra = {}, expected = 201) => request("borrow/"+ticket.id+"/action",{operationId:randomUUID(),action,...extra},cookie,expected);
    await act(borrowCookie,"APPROVE",{},403);
    await act(m,"APPROVE");
    await act(a,"HANDOVER",{},403);
    await act(m,"HANDOVER");
    await act(a,"RETURN",{items:[{itemId:ticket.items[0].id,returned:1,damaged:0,lost:0}]});
    await act(m,"RETURN",{items:[{itemId:ticket.items[0].id,returned:1,damaged:0,lost:0}]});
    assert.equal((await db.inventory.findUniqueOrThrow({where:{id:stock.id}})).available,10);
    const second = (await request("borrow",{batchId:randomUUID(),purpose:"Recovery test",dueDate:"2099-01-01",items:[{inventoryId:stock.id,quantity:1}]},borrowCookie))[0];
    await request("borrow/"+second.id+"/action",{operationId:randomUUID(),action:"APPROVE_HANDOVER"},m);
    await db.managerZone.delete({where:{userId_zoneId:{userId:user.id,zoneId:zone.id}}});
    try {
      const queue = await request("borrow?manage=1",null,a);
      assert.equal(Object.values(queue).find(p=>p?.id===second.id)?.canProcess,true);
      await request("borrow/"+second.id+"/action",{operationId:randomUUID(),action:"RETURN",items:[{itemId:second.items[0].id,returned:1,damaged:0,lost:0}]},a);
      const returned = await db.borrowEvent.findFirstOrThrow({where:{requestId:second.id,action:"RETURN"}});
      assert.equal(returned.actorId,owner);
      assert.equal(returned.details.adminRecovery,undefined);
    } finally {
      await db.managerZone.create({data:{userId:user.id,zoneId:zone.id}});
    }
  });
  await t.test("block, revoke, throttle and unlock", async () => {
    await manage(a, user.id, "BLOCK");
    await request("auth/me", null, m, 401);
    await manage(a, user.id, "RESTORE");
    for (let i = 0; i < 5; i++)
      await sign(
        i % 2 ? member.username : member.email,
        "incorrect",
        i === 4 ? 429 : 401,
      );
    await sign(member.email, password, 429);
    await manage(a, user.id, "UNLOCK");
    m = (await sign(member.email)).cookie;
  });
  const next = password + "2";
  await t.test(
    "reset link single use and invalidates all sessions",
    async () => {
      await request("auth/forgot", { email: member.email });
      const payload = { token: mail.RESET, password: next, confirm: next };
      const response = await request("auth/reset", payload, m);
      assert.equal(response.cookie, "lab_session=");
      assert.match(response.setCookie, /Expires=.*1970/);
      await request("auth/reset", payload, "", 400);
      await request("auth/me", null, m, 401);
      await sign(member.email, password, 401);
      await manage(a, user.id, "ROLE", { role: "ADMIN" });
      await manage(a, owner, "ROLE", { role: "MEMBER" }, 409);
      b = (await sign(member.email, next)).cookie;
      await manage(a, user.id, "DELETE", {}, 403);
      await manage(a, user.id, "ROLE", { role: "MEMBER" }, 403);
    },
  );
  await t.test(
    "concurrent self-demotion preserves an active admin",
    async () => {
      const outcomes = await Promise.all(
        [
          [a, owner, password],
          [b, user.id, next],
        ].map(async ([cookie, id, pass]) => {
          const r = await fetch(url + "/accounts/manage", {
            method: "POST",
            headers: {
              cookie,
              origin,
              "content-type": "application/json",
              "x-lab-request": "1",
            },
            body: JSON.stringify({
              id,
              action: "ROLE",
              role: "MEMBER",
              password: pass,
            }),
          });
          return r.status;
        }),
      );
      assert.deepEqual(outcomes.sort(), [201, 409]);
      assert.equal(
        await db.user.count({ where: { state: "ACTIVE", role: "ADMIN" } }),
        1,
      );
    },
  );
  await t.test("source limit is temporary, admin can release it", async () => {
    const survivor = await db.user.findFirstOrThrow({
      where: { role: "ADMIN", state: "ACTIVE" },
    });
    const active = survivor.id === owner ? a : b;
    const attempts = async () =>
      fetch(url + "/auth/forgot", {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/json",
          "x-lab-request": "1",
        },
        body: JSON.stringify({ email: "nobody@example.org" }),
      });
    let blocked = false;
    for (let i = 0; i < 36; i++) {
      const r = await attempts();
      await r.text();
      if (r.status === 429) {
        blocked = true;
        break;
      }
      assert.equal(r.status, 201);
    }
    assert.equal(blocked, true);
    const security = await request("accounts/security", null, active);
    assert.equal(security.sources.length, 1);
    await request("accounts/release", { ip: security.sources[0].ip }, active);
    const response = await attempts();
    await response.text();
    assert.equal(response.status, 201);
  });
  await t.test(
    "expired reset, password change, logout and admin handover",
    async () => {
      const survivor = await db.user.findFirstOrThrow({
        where: { role: "ADMIN", state: "ACTIVE" },
      });
      const active = survivor.id === owner ? a : b;
      const survivorPass = survivor.id === owner ? password : next;
      const survivorLogin = survivor.id === owner ? admin.email : member.email;
      const recipient = survivor.id === owner ? user.id : owner;
      const recipientPass = survivor.id === owner ? next : password;
      const recipientLogin = survivor.id === owner ? member.email : admin.email;
      await manage(
        active,
        survivor.id,
        "DISABLE_SELF",
        { password: survivorPass },
        409,
      );
      await manage(
        active,
        survivor.id,
        "DELETE",
        { password: survivorPass },
        409,
      );
      await request("auth/forgot", { email: survivorLogin });
      const ticket = await db.authToken.findFirstOrThrow({
        where: { userId: survivor.id, purpose: "RESET" },
      });
      assert.notEqual(ticket.hash, mail.RESET);
      await db.authToken.update({
        where: { hash: ticket.hash },
        data: { expiresAt: new Date(0) },
      });
      await request(
        "auth/reset",
        { token: mail.RESET, password: survivorPass, confirm: survivorPass },
        "",
        400,
      );
      const changed = survivorPass + "3";
      const changedResponse = await request(
        "auth/password",
        { current: survivorPass, password: changed, confirm: changed },
        active,
      );
      assert.equal(changedResponse.cookie, "lab_session=");
      await request("auth/me", null, active, 401);
      const fresh = (await sign(survivorLogin, changed)).cookie;
      await manage(fresh, recipient, "ROLE", {
        role: "ADMIN",
        password: changed,
      });
      const receiving = (await sign(recipientLogin, recipientPass)).cookie;
      const deleted = await manage(fresh, survivor.id, "DELETE", {
        password: changed,
      });
      assert.equal(deleted.cookie, "lab_session=");
      assert.equal(
        (await db.user.findUniqueOrThrow({ where: { id: survivor.id } })).state,
        "DELETED",
      );
      await request("auth/me", null, fresh, 401);
      await manage(
        receiving,
        recipient,
        "DELETE",
        { password: recipientPass },
        409,
      );
      assert.equal(
        (await request("auth/logout", {}, receiving)).cookie,
        "lab_session=",
      );
      await request("auth/me", null, receiving, 401);
    },
  );
  await t.test(
    "real mail templates and failed notification preserve account state",
    async () => {
      const raw = randomBytes(32).toString("hex");
      for (const purpose of ["VERIFY", "RESET", "APPROVED", "REJECTED"]) {
        const content = mailContent(
          purpose,
          ["VERIFY", "RESET"].includes(purpose) ? raw : undefined,
        );
        assert.match(content.html, /AI Robotics Lab/);
        assert.match(content.text, /http:\/\/localhost:3000/);
        assert.ok(!content.subject.includes(raw));
        if (purpose === "VERIFY" || purpose === "RESET") {
          assert.ok(content.html.includes("#" + raw));
          assert.ok(content.text.includes("#" + raw));
        }
      }
      const activeAdmin = await db.user.findFirstOrThrow({
        where: { role: "ADMIN", state: "ACTIVE" },
      });
      const activePass = activeAdmin.id === owner ? password : next;
      const active = (await sign(activeAdmin.email, activePass)).cookie;
      const pending = await db.user.create({
        data: {
          ...{
            username: "pendingtest",
            email: "pending@example.org",
            name: "Pending Test",
          },
          passwordHash: "disabled",
          state: "PENDING",
          verifiedAt: new Date(),
        },
      });
      failMail = true;
      const rejected = await manage(active, pending.id, "REJECT");
      assert.equal(rejected.notification, "FAILED");
      assert.equal(
        (await db.user.findUniqueOrThrow({ where: { id: pending.id } })).state,
        "REJECTED",
      );
      assert.ok(
        delivered.some(
          (d) => d.email === pending.email && d.purpose === "REJECTED",
        ),
      );
      failMail = false;
    },
  );
  await t.test("unverified account can recover via email without becoming approved", async () => {
    const recovery = { ...member, username: "unverified_recovery", email: "unverified@example.org" };
    await request("auth/register", recovery);
    const old = mail.VERIFY;
    await request("auth/forgot", {email:recovery.email});
    const changed = password + "Recovery1!";
    await request("auth/reset", {token:mail.RESET,password:changed,confirm:changed});
    const user = await db.user.findUniqueOrThrow({where:{email:recovery.email}});
    assert.equal(user.state,"UNVERIFIED");
    await request("auth/verify",{token:old,password:recovery.password},"",400);
    assert.equal((await sign(recovery.email,changed)).state,"UNVERIFIED");
  });
});
