// Reads a photo of a comp sheet with Claude and returns product rows.
// The Anthropic key lives only in the Vercel environment (ANTHROPIC_API_KEY). It is never sent to the app.
// The photo is sent to Anthropic for this one request and is not stored here.
import Anthropic from '@anthropic-ai/sdk';

export const config = { maxDuration: 60 };

const MODEL = 'claude-opus-5-5';
const MEDIA = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_CHARS = 6_000_000; // about 4.5 MB of image
const PAY = ['flat', 'pct', 'pct_gross', 'per_unit', 'multiple', 'over_base'];

const SCHEMA = {
  type: 'object',
  properties: {
    rows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'The product, add-on or accessory name, as written on the sheet' },
          category: { type: 'string', enum: ['Product', 'Add-on', 'Accessory', 'Service', ''] },
          pay: { type: 'string', enum: PAY, description: 'How the commission is paid' },
          commission: { type: ['number', 'null'], description: 'What the rep earns. For pct, the percentage number (e.g. 10 for 10%)' },
          customer_price: { type: ['number', 'null'], description: 'What the customer pays, if the sheet shows it' },
          note: { type: 'string', description: 'Anything unclear about this row' }
        },
        required: ['name', 'category', 'pay', 'commission', 'customer_price', 'note'],
        additionalProperties: false
      }
    }
  },
  required: ['rows'],
  additionalProperties: false
};

const PROMPT = `This is a photo of a sales commission sheet (a comp plan or pay table) for a commissioned salesperson.
List every product, add-on, accessory or service that pays this person commission, one row each.
- Read the sheet's layout: match each name to its own commission and price, even when columns are far apart or the photo is at an angle.
- If a row pays a percentage, use pay "pct" and put the percentage number in commission (10% is 10).
- If a row pays a fixed dollar amount, use pay "flat" and put the dollars in commission.
- Put the amount the customer pays in customer_price only when the sheet shows it.
- Skip headers, totals, dates, page numbers and general notes.
- Never guess a number. If a value is unreadable, leave it null and say so in note.`;

function send(res, code, body) {
  res.status(code).json(body);
}

function clean(row) {
  const num = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
  return {
    name: String(row.name || '').trim().slice(0, 100),
    category: ['Product', 'Add-on', 'Accessory', 'Service'].includes(row.category) ? row.category : '',
    pay: PAY.includes(row.pay) ? row.pay : 'flat',
    commission: num(row.commission),
    customer_price: num(row.customer_price),
    note: String(row.note || '').slice(0, 200)
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });

  // Only the app itself may use this. A browser on another site sends a different Origin.
  const origin = req.headers.origin;
  if (origin && origin !== `https://${req.headers.host}` && origin !== `http://${req.headers.host}`) {
    return send(res, 403, { error: 'origin' });
  }

  if (!process.env.ANTHROPIC_API_KEY) return send(res, 503, { error: 'not_configured' });

  const { image, media_type } = req.body || {};
  if (typeof image !== 'string' || !MEDIA.has(media_type)) return send(res, 400, { error: 'photo' });
  if (image.length > MAX_CHARS) return send(res, 413, { error: 'too_big' });

  try {
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type, data: image } },
          { type: 'text', text: PROMPT }
        ]
      }]
    });

    if (msg.stop_reason === 'refusal') return send(res, 422, { error: 'refused' });
    const text = (msg.content.find(b => b.type === 'text') || {}).text || '';
    let parsed;
    try { parsed = JSON.parse(text); } catch { return send(res, 502, { error: 'unreadable' }); }
    const rows = Array.isArray(parsed.rows) ? parsed.rows.map(clean).filter(r => r.name) : [];
    return send(res, 200, { rows });
  } catch (e) {
    const status = e && e.status;
    if (status === 401 || status === 403) return send(res, 503, { error: 'not_configured' });
    if (status === 429) return send(res, 429, { error: 'busy' });
    return send(res, 502, { error: 'failed' });
  }
}
