import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { apply as applyHost } from '../lib/index.js';

test('Host store + tool + RPC + systemPrompt contract', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-nsu-test-'));
  try {
    const mirror = join(dir, 'parked-steps.md');
    let registeredTool = null;
    let promptSection = null;
    let rpcHandler = null;

    const fakeCtx = {
      tools: {
        register(t) {
          registeredTool = t;
        },
      },
      systemPrompt: {
        section(s) {
          promptSection = s;
          return () => {};
        },
      },
      inject(deps, cb) {
        assert.deepEqual(deps, ['webServer']);
        cb(fakeCtx);
      },
      connection: {
        rpc: {
          handle(ch, fn) {
            assert.equal(ch, '/next-steps-ui');
            rpcHandler = fn;
            return async () => {};
          },
        },
      },
    };

    applyHost(fakeCtx, { dataDir: dir, markdownMirror: mirror });

    assert.ok(registeredTool, 'tool registered');
    assert.equal(registeredTool.name, 'propose_next_steps');
    assert.ok(promptSection && promptSection.interpolate === false, 'systemPrompt section registered');
    assert.ok(rpcHandler, 'RPC handler registered');

    const out = await registeredTool.execute({
      context: 'dsh 测试',
      steps: [{ id: 'N1', title: '跑通卡片', detail: '验证三态按钮', heavy: true }],
    });
    assert.equal(out.steps.length, 1);
    assert.equal(out.parkedCount, 0);
    const meta = registeredTool.output.presentationMeta({}, out);
    assert.equal(meta.steps[0].id, 'N1');

    const parkRes = await rpcHandler(
      'park',
      { id: 'N1', title: '挂起测试', detail: '同步到 Markdown', context: '单元测试', heavy: true },
      new AbortController().signal,
      { principal: { kind: 'owner' } },
    );
    assert.equal(parkRes.ok, true);
    assert.equal(parkRes.value.parked.length, 1);

    const md = await readFile(mirror, 'utf8');
    assert.match(md, /挂起测试/);

    const denied = await rpcHandler('list', {}, new AbortController().signal, {
      principal: { kind: 'guest' },
    });
    assert.equal(denied.ok, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('Client registers turn-level Definition + persistent turnTail card + toolview receipt', async () => {
  let loaded = null;
  globalThis.window = {
    __ModuleLoader__: {
      load(spec) {
        loaded = spec;
      },
    },
  };
  await import('../lib/client.js');
  assert.ok(loaded);
  assert.equal(loaded.id, 'dsh-plugin-next-steps-ui');

  const fakeReact = {
    Component: class {},
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (v) => [v, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
  };
  const plugin = loaded.factory((mod) => {
    assert.equal(mod, 'react');
    return fakeReact;
  });
  assert.deepEqual(plugin.inject, ['slots', 'sessions', 'connection', 'uiConversation']);

  let eventDef = null;
  const registrations = new Map();
  plugin.apply({
    uiConversation: {
      events: {
        register(def) {
          eventDef = def;
        },
      },
    },
    slots: {
      inject(_slotName, fn) {
        fn();
      },
      register(opts, comp) {
        registrations.set(opts.name, { opts, comp });
      },
    },
    sessions: {
      binding: () => ({
        session: { prompt: async () => ({ ok: true, value: { accepted: true } }) },
      }),
    },
    connection: {
      rpc: { call: async () => ({ ok: true, value: { parked: [] } }) },
    },
  });

  // 1. Verify ConversationNodeDefinition folds turn/start -> tool/call -> tool/result into Turn data
  assert.ok(eventDef);
  const startEv = { type: 'turn/start', data: { turn: 3 } };
  assert.deepEqual(eventDef.match(startEv), { id: '3', role: 'start' });
  let state = eventDef.start({}, { event: startEv });

  const callEv = {
    type: 'tool/call',
    data: {
      turn: 3,
      callId: 'call_42',
      name: 'propose_next_steps',
      arguments: JSON.stringify({
        context: '回合持久化测试',
        steps: [{ id: 'N1', title: '回合末保留', detail: '不再随过程折叠消失', heavy: false }],
      }),
    },
  };
  assert.deepEqual(eventDef.match(callEv), { id: '3', role: 'update' });
  state = eventDef.update({ state }, { event: callEv });

  const resEv = {
    type: 'tool/result',
    surfaceOp: 'append',
    data: {
      turn: 3,
      message: { isError: false, source: { callId: 'call_42' } },
      meta: {
        context: '回合持久化测试',
        steps: [{ id: 'N1', title: '回合末保留', detail: '不再随过程折叠消失', heavy: false }],
        parkedCount: 2,
      },
    },
  };
  state = eventDef.update({ state }, { event: resEv });
  const loc = eventDef.buildLocationData({ state }, 'turn', null);
  assert.equal(loc.kind, 'turn');
  assert.equal(loc.turn, 3);
  assert.equal(loc.key, 'next-steps-ui');
  assert.equal(loc.value.steps.length, 1);
  assert.equal(loc.value.initialParkedCount, 2);

  // 2. Verify conversation.chat.turnTail renders card on matching turns and a fallback row on turns without data
  const tailReg = registrations.get('conversation.chat.turnTail');
  assert.ok(tailReg);
  assert.equal(tailReg.opts.id, 'dsh-plugin-next-steps-ui');
  const fallbackTail = tailReg.comp({
    sessionId: 'sess_1',
    turn: { data: new Map() },
    ...tailReg.opts.inject('sess_1'),
  });
  assert.ok(fallbackTail, 'turnTail renders fallback suggestion row when Turn has no next-steps-ui data');
  const renderedTail = tailReg.comp({
    sessionId: 'sess_1',
    turn: { data: new Map([['next-steps-ui', loc.value]]) },
    ...tailReg.opts.inject('sess_1'),
  });
  assert.ok(renderedTail, 'turnTail renders persistent card when Turn has next-steps-ui data');

  // 3. Verify tool.call.toolview compact receipt
  const toolReg = registrations.get('tool.call.toolview');
  assert.ok(toolReg);
  assert.equal(toolReg.opts.key, 'propose_next_steps');
});
