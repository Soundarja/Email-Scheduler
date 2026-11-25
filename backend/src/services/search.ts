import { Client } from "@elastic/elasticsearch";
import { pool } from "../db/pool";
import { env } from "../config/env";

const INDEX = "emails";
export const es = new Client({ node: env.elasticsearchUrl });

function toDoc(r: any) {
  return {
    ...r,
    body_text: String(r.body_html).replace(/<[^>]*>/g, " "),
  };
}

async function ensureIndex() {
  const exists = await es.indices.exists({ index: INDEX });
  if (exists) return;
  await es.indices.create({
    index: INDEX,
    mappings: {
      properties: {
        id: { type: "keyword" },
        userId: {type: "integer"},
        sender_id: { type: "integer" },
        to_email: { type: "text" },
        subject: { type: "text" },
        body_text: { type: "text" },
        body_html: { type: "text", index: false },
        status: { type: "keyword" },
        scheduled_at: { type: "date" },
        sent_at: { type: "date" },
        created_at: { type: "date" },
      },
    },
  });
}

export async function syncEmails(ids: string[]) {
  if (ids.length === 0) return;
  try {
    const { rows } = await pool.query(
      "SELECT * FROM emails WHERE id = ANY($1::uuid[])",
      [ids]
    );
    const operations = rows.flatMap((r) => [
      { index: { _index: INDEX, _id: r.id } },
      toDoc(r),
    ]);
    await es.bulk({ operations });
  } catch (err: any) {
    console.error("Elasticsearch sync failed:", err.message);
  }
}

export async function initSearch() {
  try {
    await ensureIndex();
    const { rows } = await pool.query("SELECT id FROM emails");
    const ids = rows.map((r) => r.id as string);
    for (let i = 0; i < ids.length; i += 500) {
      await syncEmails(ids.slice(i, i + 500));
    }
    console.log(`Elasticsearch ready, ${ids.length} emails indexed`);
  } catch (err: any) {
    console.error("Elasticsearch init failed:", err.message);
  }
}

export async function searchEmails(q: string, userId: number, status?: string) {
  const statuses =
    status === "scheduled" ? ["scheduled", "processing"]
    : status === "sent" ? ["sent", "failed"]
    : undefined;

  const result = await es.search({
    index: INDEX,
    size: 500,
    query: {
      bool: {
        must: [{ multi_match: { query: q, fields: ["to_email", "subject", "body_text"], fuzziness: "AUTO" } }],
        filter: [
          { term: { user_id: userId } },
          ...(statuses ? [{ terms: { status: statuses } }] : []),
        ],
      },
    },
  });
  return result.hits.hits.map((h) => h._source);
}

export async function removeFromIndex(id: string) {
  try {
    await es.delete({ index: INDEX, id });
  } catch (err: any) {
    if (err?.meta?.statusCode !== 404) console.error("Elasticsearch delete failed:", err.message);
  }
}