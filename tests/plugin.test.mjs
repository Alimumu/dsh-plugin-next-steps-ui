import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { apply as applyHost, createNextStepsTool, createStore } from '../lib/index.js';

test('Host store + tool + RPC + systemPrompt contract', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-nsu-test-'));
  try {
    const mirror = join(dir, 'parked-steps.md');
    let registeredTool = null;
    let promptSection = null;
    let rpcHandler = null;

    const fakeCtx = {
      get: (k) => (k === 'webServer' ? {} : undefined),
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

    // Execute tool
    const out = await registeredTool.execute({
      context: 'dsh 测试',
      steps: [{ id: 'N1', title: '跑通卡片', detail: '验证三态按钮', heavy: true }],
    });
    assert.equal(out.steps.length, 1);
    assert.equal(out.parkedCount, 0);
    const rendered = registeredTool.output.render({}, out);
    assert.match(rendered[0].text, /N1 跑通卡片 \[重\/费Token\]/);

    // RPC park -> list -> markdown mirror -> unpark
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
    assert.match(md, /单元测试/);

    // Non-owner blocked
    const denied = await rpcHandler('list', {}, new AbortController().signal, {
      principal: { kind: 'guest' },
    });
    assert.equal(denied.ok, false);

    const uid = parkRes.value.parked[0].uid;
    const unparkRes = await rpcHandler('unpark', { uid }, new AbortController().signal, {
      principal: { kind: 'owner' },
    });
    assert.equal(unparkRes.ok, true);
    assert.equal(unparkRes.value.parked.length, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('Client ModuleLoader bundle registers tool.call.toolview slot', async () => {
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
  assert.deepEqual(plugin.inject, ['slots', 'sessions', 'connection']);

  let slotReg = null;
  let slotComp = null;
  plugin.apply({
    slots: {
      inject(slotName, fn) {
        assert.equal(slotName, 'tool.call.toolview');
        fn();
      },
      register(opts, comp) {
        slotReg = opts;
        slotComp = comp;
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

  assert.equal(slotReg.name, 'tool.call.toolview');
  assert.equal(slotReg.key, 'propose_next_steps');
  assert.equal(typeof slotReg.inject, 'function');
  assert.equal(typeof slotComp, 'function');
});
