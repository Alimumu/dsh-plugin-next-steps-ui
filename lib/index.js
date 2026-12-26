/**
 * dsh-plugin-next-steps-ui — Host plugin (zero external npm dependencies).
 *
 * 1. Registers the `propose_next_steps` tool on `ctx.tools`.
 * 2. Contributes a 4-line zero-config system prompt section on `ctx.systemPrompt`.
 * 3. Registers an owner-authenticated `/next-steps-ui` RPC channel on `ctx.connection`
 *    for zero-token `list`, `park`, and `unpark` operations + optional Markdown mirror.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const name = 'dsh-plugin-next-steps-ui';
export const inject = ['tools', 'systemPrompt', 'connection'];

/** Standard Schema v1 validator (zero external dependencies) for Cordis Loader config. */
export const Config = {
  '~standard': {
    version: 1,
    vendor: 'dsh-plugin-next-steps-ui',
    validate(input) {
      if (input === undefined || input === null) return { value: {} };
      if (typeof input !== 'object' || Array.isArray(input)) {
        return { issues: [{ message: 'config must be an object' }] };
      }
      const { dataDir, markdownMirror, autoPrompt } = input;
      if (dataDir !== undefined && typeof dataDir !== 'string') {
        return { issues: [{ message: 'dataDir must be a string', path: ['dataDir'] }] };
      }
      if (markdownMirror !== undefined && typeof markdownMirror !== 'string') {
        return { issues: [{ message: 'markdownMirror must be a string', path: ['markdownMirror'] }] };
      }
      if (autoPrompt !== undefined && typeof autoPrompt !== 'boolean') {
        return { issues: [{ message: 'autoPrompt must be a boolean', path: ['autoPrompt'] }] };
      }
      return { value: input };
    },
  },
};

const RPC_CHANNEL = '/next-steps-ui';

function expandHome(p) {
  if (!p || typeof p !== 'string') return '';
  if (p === '~') return homedir();
  if (p.startsWith('~/')) return join(homedir(), p.slice(2));
  return p;
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createStore(config = {}) {
  const dataDir = expandHome(config.dataDir || process.env.NEXT_STEPS_DATA_DIR || '~/.dsh/next-steps-ui');
  const storePath = join(dataDir, 'parked.json');
  const mirrorRaw = config.markdownMirror || process.env.NEXT_STEPS_MARKDOWN_PATH || '';
  const mirrorPath = mirrorRaw ? expandHome(mirrorRaw) : '';

  async function loadParked() {
    try {
      const raw = await readFile(storePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async function syncMarkdown(items) {
    if (!mirrorPath) return;
    try {
      const parent = dirname(mirrorPath);
      if (!existsSync(parent)) return;
      const lines = [
        '---',
        'type: parked-steps',
        `updated: ${nowStamp()}`,
        '---',
        '',
        '# 挂起池（Next Steps UI 自动同步）',
        '',
        '> 通过对话卡片点击「挂起」自动沉淀；唤醒或删除后自动更新。',
        '',
      ];
      if (!items.length) {
        lines.push('- *当前无挂起项*');
      } else {
        for (const item of items) {
          const heavy = item.heavy ? ' `[重/费Token]`' : '';
          const ctx = item.context ? `（来源：${item.context}）` : '';
          const ts = item.parked_at || '';
          lines.push(`- [ ] **${item.title || '未命名'}**${heavy} — ${item.detail || ''} ${ctx} \`${ts}\``);
        }
      }
      await writeFile(mirrorPath, lines.join('\n') + '\n', 'utf8');
    } catch (err) {
      console.warn('[dsh-plugin-next-steps-ui] syncMarkdown failed:', err);
    }
  }

  async function saveParked(items) {
    await mkdir(dataDir, { recursive: true });
    await writeFile(storePath, JSON.stringify(items, null, 2), 'utf8');
    await syncMarkdown(items);
  }

  return {
    storePath,
    mirrorPath,
    loadParked,
    async parkStep(input) {
      const parked = await loadParked();
      const title = String(input?.title || '').trim();
      const detail = String(input?.detail || '').trim();
      if (!title || !detail) throw new Error('title and detail are required');
      const context = String(input?.context || '').trim();
      const heavy = Boolean(input?.heavy);
      const exists = parked.some((x) => x.title === title && x.detail === detail);
      if (!exists) {
        parked.unshift({
          uid: randomUUID().replace(/-/g, '').slice(0, 8),
          id: String(input?.id || ''),
          title,
          detail,
          context,
          heavy,
          parked_at: nowStamp(),
        });
        await saveParked(parked);
      }
      return parked;
    },
    async unparkStep(uid) {
      const target = String(uid || '');
      const parked = (await loadParked()).filter((x) => x.uid !== target);
      await saveParked(parked);
      return parked;
    },
  };
}

const STEP_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: '短句柄，如 N1、N2、N3' },
    title: { type: 'string', description: '≤8字人话锚点' },
    detail: { type: 'string', description: '一句话具体说明' },
    heavy: { type: 'boolean', description: '是否为复杂/耗时/费Token任务' },
  },
  required: ['id', 'title', 'detail'],
  additionalProperties: false,
};

const PARKED_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    uid: { type: 'string' },
    id: { type: 'string' },
    title: { type: 'string' },
    detail: { type: 'string' },
    context: { type: 'string' },
    heavy: { type: 'boolean' },
    parked_at: { type: 'string' },
  },
  required: ['uid', 'title', 'detail'],
  additionalProperties: false,
};

export function createNextStepsTool(store) {
  return {
    name: 'propose_next_steps',
    description:
      '在对话阶段性结束时展示 ≤3 条短句柄（N1/N2/N3）交互式下一步建议卡片，用户可直接点击「推进」「挂起」或「修改」。',
    parameters: {
      type: 'object',
      properties: {
        context: {
          type: 'string',
          description: '当前会话主题简述（≤12字），挂起时记录来源',
        },
        steps: {
          type: 'array',
          description: '建议列表（最多3条）',
          items: STEP_ITEM_SCHEMA,
        },
      },
      required: ['steps'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          context: { type: 'string' },
          steps: { type: 'array', items: STEP_ITEM_SCHEMA },
          parkedCount: { type: 'integer' },
          parked: { type: 'array', items: PARKED_ITEM_SCHEMA },
        },
        required: ['context', 'steps', 'parkedCount', 'parked'],
        additionalProperties: false,
      },
      render(_args, value) {
        const lines = (value.steps || []).map((s) => {
          const tag = s.heavy ? ' [重/费Token]' : '';
          return `- ${s.id} ${s.title}${tag}：${s.detail}`;
        });
        return [{ type: 'text', text: '已渲染交互式下一步建议卡片：\n' + lines.join('\n') }];
      },
      presentationMeta(_args, value) {
        return {
          context: value.context,
          steps: value.steps,
          parkedCount: value.parkedCount,
        };
      },
    },
    async execute(args) {
      const rawSteps = Array.isArray(args?.steps) ? args.steps.slice(0, 3) : [];
      const steps = rawSteps.map((s, i) => ({
        id: String(s?.id || `N${i + 1}`),
        title: String(s?.title || ''),
        detail: String(s?.detail || ''),
        ...(typeof s?.heavy === 'boolean' ? { heavy: s.heavy } : {}),
      }));
      const context = String(args?.context || '').trim();
      const parked = await store.loadParked();
      return {
        context,
        steps,
        parkedCount: parked.length,
        parked,
      };
    },
  };
}

const SYSTEM_RULE_TEXT = [
  '# Next Steps UI',
  'At the end of any substantive turn (skip trivial one-line acknowledgements), propose at most 3 actionable next steps (`N1 / N2 / N3`, concise anchor title + one-sentence detail; set `heavy: true` for slow or token-heavy tasks) by calling the `propose_next_steps` tool.',
  'Do not duplicate the same suggestions as a redundant plain-text list in your message when calling `propose_next_steps`.',
].join('\n');

export function apply(ctx, config = {}) {
  const store = createStore(config);

  ctx.tools.register(createNextStepsTool(store));

  if (config.autoPrompt !== false && ctx.systemPrompt?.section) {
    ctx.systemPrompt.section({
      name: 'next-steps-ui:rule',
      order: 900,
      text: SYSTEM_RULE_TEXT,
      interpolate: false,
      retirement: 'The next-steps-ui instructions no longer apply.',
    });
  }

  const mountRpc = (rpcCtx) => {
    rpcCtx.connection.rpc.handle(RPC_CHANNEL, async (endpoint, payload, _signal, peer) => {
      if (peer?.principal?.kind && peer.principal.kind !== 'owner') {
        return {
          ok: false,
          error: { code: 'next-steps-ui/forbidden', message: 'Owner access required', details: {} },
        };
      }
      try {
        if (endpoint === 'list') {
          const parked = await store.loadParked();
          return { ok: true, value: { parked } };
        }
        if (endpoint === 'park') {
          const parked = await store.parkStep(payload);
          return { ok: true, value: { parked } };
        }
        if (endpoint === 'unpark') {
          const parked = await store.unparkStep(payload?.uid);
          return { ok: true, value: { parked } };
        }
        return {
          ok: false,
          error: { code: 'next-steps-ui/not-found', message: `Unknown endpoint: ${endpoint}`, details: {} },
        };
      } catch (err) {
        return {
          ok: false,
          error: {
            code: 'next-steps-ui/internal',
            message: err instanceof Error ? err.message : String(err),
            details: {},
          },
        };
      }
    });
  };

  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], mountRpc);
  } else if (ctx.connection?.rpc?.handle) {
    mountRpc(ctx);
  }
}
