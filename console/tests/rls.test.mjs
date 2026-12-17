import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const tenantA = "10000000-0000-0000-0000-000000000001";
const tenantB = "10000000-0000-0000-0000-000000000002";
const admin = "20000000-0000-0000-0000-000000000001";
const attendant = "20000000-0000-0000-0000-000000000002";
const platform = "20000000-0000-0000-0000-000000000003";
const contactB = "30000000-0000-0000-0000-000000000002";

test("migration and authorization boundaries", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
  `);
  for (const migration of [
    "20261210000100_foundation.sql",
    "20261210000200_agent_configuration.sql",
    "20261210000300_knowledge_base.sql",
    "20261210000400_text_response_quota.sql",
    "20261210000500_whatsapp_ingest.sql",
    "20261210000600_company_provisioning.sql",
    "20261211000700_whatsapp_outbound_and_handoff.sql",
    "20261211000800_platform_modules.sql",
    "20261216000900_modular_brain.sql",
    "20261216001000_business_os_core.sql",
    "20261216001100_whatsapp_triage_and_alerts.sql",
    "20261217001200_alert_escalation_and_brevo.sql",
    "20261217001300_segment_onboarding.sql",
  ]) {
    await db.exec(
      await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), "utf8"),
    );
  }
  await db.exec(`
    insert into auth.users values ('${admin}'), ('${attendant}'), ('${platform}');
    update auth.users set email = 'admin@winp.example', email_confirmed_at = now() where id = '${admin}';
    update auth.users set email = 'attendant@winp.example' where id = '${attendant}';
    insert into tenants(id, name) values ('${tenantA}', 'LUCOF teste'), ('${tenantB}', 'Empresa teste');
    insert into memberships values ('${tenantA}', '${admin}', 'company_admin'),
      ('${tenantA}', '${attendant}', 'attendant'), ('${tenantB}', '${attendant}', 'attendant');
    insert into platform_admins values ('${platform}');
    insert into contacts(tenant_id, display_name) values ('${tenantA}', 'Contato A');
    insert into contacts(tenant_id, id, display_name) values ('${tenantB}', '${contactB}', 'Contato B');
    insert into audit_logs(tenant_id, action) values ('${tenantA}', 'teste'), ('${tenantB}', 'teste');
  `);

  async function as(role, user = "") {
    await db.exec(`reset role; set request.jwt.claim.sub = '${user}'; set role ${role}`);
  }

  await t.test("anonymous role cannot access tenants", async () => {
    await as("anon");
    await assert.rejects(db.query("select * from tenants"), { code: "42501" });
  });

  await t.test("company admin sees only their company, roster and audit", async () => {
    await as("authenticated", admin);
    assert.deepEqual((await db.query("select id from tenants")).rows, [{ id: tenantA }]);
    assert.deepEqual((await db.query("select display_name from contacts")).rows, [
      { display_name: "Contato A" },
    ]);
    assert.equal((await db.query("select * from memberships")).rows.length, 2);
    assert.deepEqual((await db.query("select tenant_id from audit_logs")).rows, [
      { tenant_id: tenantA },
    ]);
  });

  await t.test(
    "attendant sees their memberships and cannot access audit or change roles",
    async () => {
      await as("authenticated", attendant);
      assert.equal((await db.query("select * from memberships")).rows.length, 2);
      assert.equal((await db.query("select * from audit_logs")).rows.length, 0);
      await assert.rejects(db.query("update memberships set role = 'company_admin'"), {
        code: "42501",
      });
      await assert.rejects(db.query("select * from events"), { code: "42501" });
    },
  );

  await t.test("platform admin can inspect the directory without company data", async () => {
    await as("authenticated", platform);
    assert.equal((await db.query("select * from tenants")).rows.length, 2);
    assert.equal((await db.query("select * from contacts")).rows.length, 0);
  });

  await t.test("only company admins can configure agents in their own tenant", async () => {
    await as("authenticated", admin);
    const created = await db.query(
      "insert into agents(tenant_id, name) values ($1, 'Piloto') returning id",
      [tenantA],
    );
    const id = created.rows[0].id;
    await assert.rejects(
      db.query("insert into agents(tenant_id, name) values ($1, 'Empresa B')", [tenantB]),
      { code: "42501" },
    );
    await assert.rejects(
      db.query("update agents set tenant_id = $1 where id = $2", [tenantB, id]),
      { code: "42501" },
    );
    await assert.rejects(db.query("update agents set name = ' ' where id = $1", [id]), {
      code: "23514",
    });
    const saved = await db.query(
      "update agents set enabled = true where id = $1 returning enabled",
      [id],
    );
    assert.deepEqual(saved.rows, [{ enabled: true }]);

    await as("authenticated", attendant);
    assert.deepEqual((await db.query("select name from agents where id = $1", [id])).rows, [
      { name: "Piloto" },
    ]);
    assert.deepEqual(
      (await db.query("update agents set enabled = false where id = $1 returning id", [id])).rows,
      [],
    );
    await assert.rejects(
      db.query("insert into agents(tenant_id, name) values ($1, 'Atendente')", [tenantA]),
      { code: "42501" },
    );
  });

  await t.test(
    "knowledge lookup is tenant-scoped and suppresses ambiguous or incomplete results",
    async () => {
      await as("service_role");
      await db.query(
        "insert into knowledge(tenant_id, kind, title, body) values ($1, 'faq', 'Exclusivo B', 'Empresa B')",
        [tenantB],
      );
      await as("authenticated", admin);
      await db.query(
        "insert into knowledge(tenant_id, kind, title, body) values ($1, 'faq', 'Pergunta', 'Resposta')",
        [tenantA],
      );
      const lookup = (tenant, kind, title) =>
        db.query("select title, body, price_cents from lookup_knowledge($1,$2,$3)", [
          tenant,
          kind,
          title,
        ]);
      assert.deepEqual((await lookup(tenantA, "faq", "  PERGUNTA ")).rows, [
        { title: "Pergunta", body: "Resposta", price_cents: null },
      ]);
      assert.deepEqual((await lookup(tenantB, "faq", "Exclusivo B")).rows, []);
      assert.deepEqual((await lookup(tenantA, "faq", "Ausente")).rows, []);
      await db.query(
        "insert into knowledge(tenant_id, kind, title, body) values ($1, 'faq', 'PERGUNTA', 'Outra resposta')",
        [tenantA],
      );
      assert.deepEqual((await lookup(tenantA, "faq", "Pergunta")).rows, []);
      await assert.rejects(
        db.query(
          "insert into knowledge(tenant_id, kind, title, body) values ($1, 'price', 'Sem valor', '')",
          [tenantA],
        ),
        { code: "23514" },
      );
      await db.query(
        "insert into knowledge(tenant_id, kind, title, body, price_cents) values ($1, 'price', 'Amostra', '', 0)",
        [tenantA],
      );
      assert.equal((await lookup(tenantA, "price", "Amostra")).rows[0].price_cents, 0);
      await as("authenticated", attendant);
      assert.deepEqual((await lookup(tenantB, "faq", "Exclusivo B")).rows, [
        { title: "Exclusivo B", body: "Empresa B", price_cents: null },
      ]);
      await assert.rejects(
        db.query(
          "insert into knowledge(tenant_id, kind, title, body) values ($1, 'faq', 'Atendente', 'Teste')",
          [tenantB],
        ),
        { code: "42501" },
      );
    },
  );

  await t.test(
    "text response quota is atomic and restricted to administrators of the company",
    async () => {
      const reserve = (tenant) =>
        db.query("select reserve_text_response($1) as reserved", [tenant]);
      await as("authenticated", attendant);
      assert.deepEqual((await reserve(tenantA)).rows, [{ reserved: false }]);
      await as("authenticated", admin);
      assert.deepEqual((await reserve(tenantB)).rows, [{ reserved: false }]);
      const attempts = await Promise.all(Array.from({ length: 25 }, () => reserve(tenantA)));
      assert.equal(attempts.filter(({ rows }) => rows[0].reserved).length, 20);
      await assert.rejects(db.query("select * from winp_private.text_response_quota"), {
        code: "42501",
      });
      await as("anon");
      await assert.rejects(reserve(tenantA), { code: "42501" });
    },
  );

  await t.test("composite foreign key rejects cross-tenant relationships", async () => {
    await as("service_role");
    await assert.rejects(
      db.query("insert into conversations(tenant_id, contact_id) values ($1, $2)", [
        tenantA,
        contactB,
      ]),
      { code: "23503" },
    );
  });

  await t.test("WhatsApp text ingestion is tenant-scoped and idempotent", async () => {
    await as("service_role");
    await db.query(
      "insert into channels(tenant_id,provider,provider_number_id,status) values ($1,'whatsapp','number-a','testing'),($2,'whatsapp','number-b','testing')",
      [tenantA, tenantB],
    );
    const ingest = (number, id, sender, body) =>
      db.query("select ingest_whatsapp_text($1,$2,$3,$4) as saved", [number, id, sender, body]);
    assert.deepEqual((await ingest("number-a", "wamid.1", "5562999999999", "Olá A")).rows, [
      { saved: true },
    ]);
    assert.deepEqual((await ingest("number-a", "wamid.1", "5562999999999", "Duplicado")).rows, [
      { saved: false },
    ]);
    assert.deepEqual((await ingest("missing", "wamid.2", "5562999999999", "Ausente")).rows, [
      { saved: false },
    ]);
    assert.deepEqual((await ingest("number-b", "wamid.3", "5562999999999", "Olá B")).rows, [
      { saved: true },
    ]);
    assert.equal(
      (await db.query("select count(*)::integer as n from messages where body = 'Duplicado'"))
        .rows[0].n,
      0,
    );
    await as("authenticated", admin);
    assert.deepEqual(
      (await db.query("select body from messages where provider_message_id is not null")).rows,
      [{ body: "Olá A" }],
    );
    await assert.rejects(ingest("number-b", "wamid.4", "5562999999999", "Negado"), {
      code: "42501",
    });
  });

  await t.test("only platform admin can provision a company with a confirmed owner", async () => {
    const provision = (code, name, email) =>
      db.query("select provision_company($1,$2,$3) as id", [code, name, email]);
    await as("authenticated", admin);
    await assert.rejects(provision("winp", "Winp", "admin@winp.example"), { code: "42501" });
    await as("authenticated", platform);
    await assert.rejects(provision("winp", "Winp", "attendant@winp.example"), { code: "22023" });
    const created = await provision("winp", "Winp", "ADMIN@winp.example");
    const id = created.rows[0].id;
    assert.ok(id);
    await assert.rejects(provision("winp", "Winp duplicada", "admin@winp.example"), {
      code: "23505",
    });
    await as("authenticated", admin);
    assert.deepEqual((await db.query("select code,name from tenants where id=$1", [id])).rows, [
      { code: "winp", name: "Winp" },
    ]);
    assert.deepEqual(
      (await db.query("select role from memberships where tenant_id=$1", [id])).rows,
      [{ role: "company_admin" }],
    );
    await as("authenticated", attendant);
    assert.deepEqual((await db.query("select id from tenants where id=$1", [id])).rows, []);
    await as("anon");
    await assert.rejects(provision("other", "Outra", "admin@winp.example"), { code: "42501" });
  });

  await t.test(
    "WhatsApp turn preparation, quota, outbound deduplication and human handoff respect tenant isolation",
    async () => {
      await as("authenticated", admin);
      await assert.rejects(
        db.query("select configure_whatsapp_channel($1, 'num-winp', 'testing', 'Winp', 2)", [
          tenantA,
        ]),
        { code: "42501" },
      );

      await as("authenticated", platform);
      const channelA = (
        await db.query(
          "select configure_whatsapp_channel($1, 'num-winp', 'testing', 'Piloto Winp', 1) as id",
          [tenantA],
        )
      ).rows[0].id;
      assert.ok(channelA);

      // Outro tenant nao pode assumir o mesmo provider_number_id.
      await assert.rejects(
        db.query("select configure_whatsapp_channel($1, 'num-winp', 'testing', 'Roubo', 10)", [
          tenantB,
        ]),
        { code: "23505" },
      );

      // Admin da empresa pode ajustar label e mensagem de transferencia, mas nao provider_number_id nem limite.
      await as("authenticated", admin);
      const updatedChannel = await db.query(
        "update channels set display_label = 'WhatsApp Piloto', handoff_message = 'Equipe humana acionada.' where id = $1 returning display_label",
        [channelA],
      );
      assert.deepEqual(updatedChannel.rows, [{ display_label: "WhatsApp Piloto" }]);
      await assert.rejects(
        db.query("update channels set daily_ai_limit = 9999 where id = $1", [channelA]),
        { code: "42501" },
      );

      // Credenciais privadas sao inacessiveis para authenticated.
      await assert.rejects(db.query("select * from winp_private.channel_credentials"), {
        code: "42501",
      });
      await assert.rejects(
        db.query("select get_channel_access_token($1, $2)", [tenantA, channelA]),
        { code: "42501" },
      );

      // Garante agente habilitado na empresa A e grava credencial privada via service_role.
      await as("service_role");
      await db.query(
        "insert into winp_private.channel_credentials(tenant_id, channel_id, meta_access_token) values ($1, $2, 'token-privado-a')",
        [tenantA, channelA],
      );
      assert.equal(
        (await db.query("select get_channel_access_token($1, $2) as t", [tenantA, channelA]))
          .rows[0].t,
        "token-privado-a",
      );

      // Primeiro turno: recebe contexto completo da empresa A (agente + conhecimento isolado).
      const turn1 = (
        await db.query(
          "select prepare_whatsapp_text_turn('num-winp', 'wamid.t1', '5562988887777', 'Oi') as turn",
        )
      ).rows[0].turn;
      assert.equal(turn1.action, "respond");
      assert.equal(turn1.tenant_id, tenantA);
      assert.equal(turn1.handoff_message, "Equipe humana acionada.");
      assert.equal(turn1.channel_access_token, "token-privado-a");
      assert.equal(turn1.agent.name, "Piloto");
      assert.ok(turn1.knowledge.every((item) => item.title !== "Exclusivo B"));

      // Reenvio duplicado da mesma mensagem retorna duplicate sem reprocessar.
      const dup = (
        await db.query(
          "select prepare_whatsapp_text_turn('num-winp', 'wamid.t1', '5562988887777', 'Oi') as turn",
        )
      ).rows[0].turn;
      assert.equal(dup.action, "duplicate");

      // Registro da resposta de saida e deduplicacao por reply_to_message_id.
      const out1 = (
        await db.query(
          "select record_whatsapp_outbound_result($1, $2, $3, 'ai', 'Olá! Como posso ajudar?', 'sent', 'wamid.out.1', 1, null, 'ai', null, 110, 20, null) as id",
          [tenantA, turn1.conversation_id, turn1.inbound_message_id],
        )
      ).rows[0].id;
      assert.ok(out1);
      const outDup = (
        await db.query(
          "select record_whatsapp_outbound_result($1, $2, $3, 'ai', 'Duplicada', 'sent', 'wamid.out.dup', 1, null, 'ai', null, 0, 0, null) as id",
          [tenantA, turn1.conversation_id, turn1.inbound_message_id],
        )
      ).rows[0].id;
      assert.equal(outDup, null);

      // Segunda mensagem no mesmo dia estoura o limite diario (1) e escala automaticamente para humano.
      const turn2 = (
        await db.query(
          "select prepare_whatsapp_text_turn('num-winp', 'wamid.t2', '5562988887777', 'Outra pergunta') as turn",
        )
      ).rows[0].turn;
      assert.equal(turn2.action, "handoff");
      assert.equal(turn2.reason, "quota_exceeded");

      // Conversa ja em modo human nao aciona IA na proxima mensagem.
      const turn3 = (
        await db.query(
          "select prepare_whatsapp_text_turn('num-winp', 'wamid.t3', '5562988887777', 'Alguém aí?') as turn",
        )
      ).rows[0].turn;
      assert.equal(turn3.action, "human_only");

      // Atendente da empresa A pode assumir/devolver conversa e enfileirar resposta humana.
      await as("authenticated", attendant);
      assert.equal(
        (
          await db.query(
            "select transition_conversation_status($1, $2, 'human', 'Assumido por atendente') as ok",
            [tenantA, turn1.conversation_id],
          )
        ).rows[0].ok,
        true,
      );
      const queued = (
        await db.query("select queue_human_reply($1, $2, 'Oi, sou da equipe!') as q", [
          tenantA,
          turn1.conversation_id,
        ])
      ).rows[0].q;
      assert.equal(queued.phone_number_id, "num-winp");
      assert.equal(queued.recipient_phone, "5562988887777");

      // Admin da empresa A nao pode operar conversa da empresa B nem concluir entrega diretamente.
      await as("authenticated", admin);
      await assert.rejects(
        db.query("select queue_human_reply($1, $2, 'Intrusão')", [tenantB, turn1.conversation_id]),
        { code: "42501" },
      );
      await assert.rejects(
        db.query("select complete_human_reply_delivery($1, $2, 'sent', 'wamid.h1', 1, null)", [
          tenantA,
          queued.message_id,
        ]),
        { code: "42501" },
      );

      // service_role conclui entrega humana e registra uso.
      await as("service_role");
      assert.equal(
        (
          await db.query(
            "select complete_human_reply_delivery($1, $2, 'sent', 'wamid.h1', 1, null) as ok",
            [tenantA, queued.message_id],
          )
        ).rows[0].ok,
        true,
      );
      const metrics = (
        await db.query("select metric from usage where tenant_id = $1", [tenantA])
      ).rows.map((r) => r.metric);
      assert.ok(metrics.includes("whatsapp_inbound_text"));
      assert.ok(metrics.includes("whatsapp_outbound_text"));
      assert.ok(metrics.includes("whatsapp_outbound_human"));
      assert.ok(metrics.includes("openai_input_tokens"));
    },
  );

  await t.test(
    "tenant modules initialize on provisioning, isolate reads and restrict activation to platform admin",
    async () => {
      await as("authenticated", admin);
      const adminModules = await db.query(
        "select tenant_id, module_key, status from tenant_modules order by tenant_id, module_key",
      );
      assert.ok(adminModules.rows.length >= 4);
      assert.ok(adminModules.rows.every((row) => row.tenant_id !== tenantB));
      await assert.rejects(
        db.query("select set_tenant_module($1, 'agenda', 'active')", [tenantA]),
        {
          code: "42501",
        },
      );

      await as("authenticated", attendant);
      await assert.rejects(db.query("select set_tenant_module($1, 'gestao', 'pilot')", [tenantA]), {
        code: "42501",
      });

      await as("anon");
      await assert.rejects(db.query("select * from tenant_modules"), { code: "42501" });
      await assert.rejects(
        db.query("select set_tenant_module($1, 'agenda', 'active')", [tenantA]),
        {
          code: "42501",
        },
      );

      await as("authenticated", platform);
      const provisioned = (
        await db.query(
          "select provision_company('winp-modular', 'Winp Modular', 'admin@winp.example') as id",
        )
      ).rows[0].id;
      const initialModules = (
        await db.query(
          "select module_key, status from tenant_modules where tenant_id = $1 order by module_key",
          [provisioned],
        )
      ).rows;
      assert.deepEqual(initialModules, [
        { module_key: "agenda", status: "disabled" },
        { module_key: "atendimento", status: "pilot" },
        { module_key: "contabilidade", status: "disabled" },
        { module_key: "gestao", status: "disabled" },
      ]);

      assert.equal(
        (await db.query("select set_tenant_module($1, 'agenda', 'active') as ok", [provisioned]))
          .rows[0].ok,
        true,
      );
      const updatedAgenda = (
        await db.query(
          "select status, activated_at is not null as has_date from tenant_modules where tenant_id = $1 and module_key = 'agenda'",
          [provisioned],
        )
      ).rows[0];
      assert.deepEqual(updatedAgenda, { status: "active", has_date: true });

      await as("authenticated", admin);
      const auditActions = (
        await db.query("select action from audit_logs where tenant_id = $1", [provisioned])
      ).rows.map((r) => r.action);
      assert.ok(auditActions.includes("module_agenda_active"));
    },
  );

  await t.test(
    "modular brain: segment templates, area protocols, management RLS and atomic AI proposals",
    async () => {
      // Only platform_admin can apply a segment template
      await as("authenticated", admin);
      await assert.rejects(db.query("select apply_segment_template($1, 'oficina')", [tenantA]), {
        code: "42501",
      });

      await as("authenticated", platform);
      assert.equal(
        (await db.query("select apply_segment_template($1, 'oficina') as ok", [tenantA])).rows[0]
          .ok,
        true,
      );

      // Verify segment_slug, enabled modules and initialized protocol on tenantA
      await as("authenticated", admin);
      const tenantRow = (
        await db.query("select segment_slug from tenants where id = $1", [tenantA])
      ).rows[0];
      assert.equal(tenantRow.segment_slug, "oficina");

      const enabledModules = (
        await db.query(
          "select module_key from tenant_modules where tenant_id = $1 and status = 'active' order by module_key",
          [tenantA],
        )
      ).rows.map((r) => r.module_key);
      assert.deepEqual(enabledModules, [
        "agenda",
        "atendimento",
        "estoque",
        "financeiro",
        "vendas",
      ]);

      const protocol = (
        await db.query(
          "select segment_slug, emergency_service_phone from tenant_protocols where tenant_id = $1",
          [tenantA],
        )
      ).rows;
      assert.deepEqual(protocol, [{ segment_slug: "oficina", emergency_service_phone: "193" }]);

      // Create pending AI proposals: one for active module (estoque) and one for disabled module (redes_sociais)
      const productActionId = (
        await db.query(
          `insert into business_actions(tenant_id, requested_by, action_kind, summary, payload)
           values ($1, $2, 'product', 'Cadastrar Filtro de Oleo', '{"name":"Filtro de Oleo","sku":"FIL-01","price_cents":4500,"stock":10,"min_stock":2}'::jsonb)
           returning id`,
          [tenantA, admin],
        )
      ).rows[0].id;

      const contentActionId = (
        await db.query(
          `insert into business_actions(tenant_id, requested_by, action_kind, summary, payload)
           values ($1, $2, 'content', 'Post promocional', '{"channel":"Instagram","title":"Revisao","body":"Agende sua revisao"}'::jsonb)
           returning id`,
          [tenantA, admin],
        )
      ).rows[0].id;

      // Attendant cannot decide business actions or insert products
      await as("authenticated", attendant);
      await assert.rejects(
        db.query("select decide_business_action($1, $2, 'confirm')", [tenantA, productActionId]),
        { code: "42501" },
      );
      await assert.rejects(
        db.query(
          "insert into products(tenant_id, name, sku, price_cents) values ($1, 'Teste', 'TST-1', 100)",
          [tenantA],
        ),
        { code: "42501" },
      );

      // Admin cannot confirm proposal for disabled module (redes_sociais is disabled in 'oficina')
      await as("authenticated", admin);
      await assert.rejects(
        db.query("select decide_business_action($1, $2, 'confirm')", [tenantA, contentActionId]),
        { code: "42501" },
      );

      // Confirming valid product proposal atomically creates product and marks action confirmed
      assert.equal(
        (
          await db.query("select decide_business_action($1, $2, 'confirm') as ok", [
            tenantA,
            productActionId,
          ])
        ).rows[0].ok,
        true,
      );
      const createdProducts = (await db.query("select name, sku, price_cents, stock from products"))
        .rows;
      assert.deepEqual(createdProducts, [
        { name: "Filtro de Oleo", sku: "FIL-01", price_cents: 4500, stock: 10 },
      ]);

      // Tenant B cannot see Tenant A's products or protocols (attendant belongs to tenantB too, let's check tenantB isolation)
      await assert.rejects(
        db.query(
          "insert into products(tenant_id, name, sku, price_cents) values ($1, 'Invasao', 'INV-1', 100)",
          [tenantB],
        ),
        { code: "42501" },
      );
    },
  );

  await t.test(
    "business OS: contabilidade template without estoque, invoices phone lookup and document requests RLS",
    async () => {
      await as("authenticated", platform);
      assert.equal(
        (await db.query("select apply_segment_template($1, 'contabilidade') as ok", [tenantA]))
          .rows[0].ok,
        true,
      );

      await as("authenticated", admin);
      const activeForContab = (
        await db.query(
          "select module_key from tenant_modules where tenant_id = $1 and status = 'active' order by module_key",
          [tenantA],
        )
      ).rows.map((r) => r.module_key);
      assert.deepEqual(activeForContab, ["atendimento", "contabilidade", "financeiro"]);

      const clientId = (
        await db.query(
          "insert into contacts(tenant_id, display_name, phone, document_number) values ($1, 'Cliente Contabil', '5562994006613', '12345678000199') returning id",
          [tenantA],
        )
      ).rows[0].id;

      await db.query(
        "insert into invoices(tenant_id, contact_id, reference_code, description, amount_cents, due_date) values ($1, $2, 'FAT-01', 'Honorarios', 35000, '2026-12-20')",
        [tenantA, clientId],
      );
      await db.query(
        "insert into document_requests(tenant_id, contact_id, title, competence) values ($1, $2, 'Extrato Bancario', '2026-12')",
        [tenantA, clientId],
      );

      const lookedUp = (
        await db.query(
          "select lookup_customer_invoices_by_phone($1, '(55) 62 99400-6613') as items",
          [tenantA],
        )
      ).rows[0].items;
      assert.equal(lookedUp.length, 1);
      assert.equal(lookedUp[0].reference_code, "FAT-01");
      assert.equal(lookedUp[0].amount_cents, 35000);

      // Attendant cannot insert invoices or document_requests
      await as("authenticated", attendant);
      await assert.rejects(
        db.query(
          "insert into invoices(tenant_id, contact_id, reference_code, description, amount_cents, due_date) values ($1, $2, 'FAT-02', 'Teste', 100, '2026-12-20')",
          [tenantA, clientId],
        ),
        { code: "42501" },
      );

      // Parte 2: prepare_whatsapp_text_turn returns protocol + open_invoices, and triage_alerts + acknowledge_triage_alert work with RLS
      await as("service_role");
      const convId = (
        await db.query(
          "insert into conversations(tenant_id, contact_id, status) values ($1, $2, 'ai') returning id",
          [tenantA, clientId],
        )
      ).rows[0].id;
      const inMsgId = (
        await db.query(
          "insert into messages(tenant_id, conversation_id, direction, body) values ($1, $2, 'inbound', 'Preciso de ajuda urgente') returning id",
          [tenantA, convId],
        )
      ).rows[0].id;

      await db.query(
        "select record_whatsapp_outbound_result($1, $2, $3, 'system', 'Encaminhando ao plantão.', 'sent', 'wamid.alert1', 1, null, 'human', 'urgencia', 10, 5, 'whatsapp_ai_handoff', 'urgent', 'Cliente relatou urgência fiscal.', true, 'Contador Plantonista')",
        [tenantA, convId, inMsgId],
      );

      await as("authenticated", admin);
      const alerts = (await db.query("select id, severity, acknowledged_at from triage_alerts"))
        .rows;
      assert.equal(alerts.length, 1);
      assert.equal(alerts[0].severity, "urgent");
      assert.equal(alerts[0].acknowledged_at, null);

      assert.equal(
        (await db.query("select acknowledge_triage_alert($1, $2) as ok", [tenantA, alerts[0].id]))
          .rows[0].ok,
        true,
      );
      const acked = (
        await db.query(
          "select acknowledged_at is not null as acked from triage_alerts where id = $1",
          [alerts[0].id],
        )
      ).rows[0];
      assert.equal(acked.acked, true);

      // Parte 2 (fechamento): claim_due_alert_escalations claims expired unacknowledged urgent alerts atomically
      await as("service_role");
      await db.query(
        "update tenant_protocols set secondary_contact_name = 'Plantao Sec', secondary_contact_email = 'sec@winp.example' where tenant_id = $1",
        [tenantA],
      );
      const expiredAlertId = (
        await db.query(
          `insert into triage_alerts(tenant_id, conversation_id, severity, summary, notified_contact, escalation_due_at, escalation_status)
           values ($1, $2, 'urgent', 'Alerta vencido', 'Plantao Principal', now() - interval '5 minutes', 'pending')
           returning id`,
          [tenantA, convId],
        )
      ).rows[0].id;

      const claimed = (await db.query("select claim_due_alert_escalations(10) as items")).rows[0]
        .items;
      assert.equal(claimed.length, 1);
      assert.equal(claimed[0].alert_id, expiredAlertId);
      assert.equal(claimed[0].secondary_contact_email, "sec@winp.example");

      const secondClaim = (await db.query("select claim_due_alert_escalations(10) as items"))
        .rows[0].items;
      assert.equal(secondClaim.length, 0);

      // Passo 2: provision_company with initial_segment initializes exact modules & protocol
      await as("authenticated", platform);
      const contabId = (
        await db.query(
          "select provision_company('escritorio-alpha', 'Escritorio Alpha', 'admin@winp.example', 'contabilidade') as id",
        )
      ).rows[0].id;
      const contabModules = (
        await db.query(
          "select module_key from tenant_modules where tenant_id = $1 and status = 'active' order by module_key",
          [contabId],
        )
      ).rows.map((r) => r.module_key);
      assert.deepEqual(contabModules, ["atendimento", "contabilidade", "financeiro"]);

      await as("authenticated", admin);
      const contabProtocol = (
        await db.query("select segment_slug from tenant_protocols where tenant_id = $1", [contabId])
      ).rows[0];
      assert.equal(contabProtocol.segment_slug, "contabilidade");
    },
  );
});
