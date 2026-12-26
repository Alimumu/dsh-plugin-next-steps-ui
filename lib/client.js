/**
 * dsh-plugin-next-steps-ui — Browser Client plugin (v0.1.4).
 *
 * Why two surfaces:
 * 1. `tool.call.toolview` (`key: 'propose_next_steps'`) lives inside the Turn's
 *    process group, which `ui-chat` automatically folds into "Worked for Xs"
 *    when `turn/end` fires. We render a compact 1-line receipt row there.
 * 2. `uiConversation.events` folds durable `turn/start` + `tool/call` + `tool/result`
 *    into Turn location data (`key: 'next-steps-ui'`), and `conversation.chat.turnTail`
 *    renders the full interactive 3-state card (`▶ 推进` / `⏸ 挂起` / `✎ 修改` + `挂起池`)
 *    permanently below the Assistant's closing reply (outside process folding,
 *    surviving `turn/end`, session switches, and history replay).
 * 3. Completed Turns whose model never called `propose_next_steps` render a
 *    compact fallback row (`✨ 生成建议`) in `conversation.chat.turnTail`, so
 *    every Turn keeps a one-click entry that asks the model for the card.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-next-steps-ui',
  factory: function (require) {
    'use strict';
    const React = require('react');
    const h = React.createElement;

    const STYLE_ID = 'dsh-next-steps-ui-styles';
    const CSS_TEXT = `
.dsh-nsu-wrap {
  margin: 8px 0 4px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, currentColor 4%, transparent);
  overflow: hidden;
  font-size: 13px;
  line-height: 1.45;
}
.dsh-nsu-receipt {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 2px;
  font-size: 12px;
  opacity: 0.75;
}
.dsh-nsu-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 12px;
  border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}
.dsh-nsu-top-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.dsh-nsu-title {
  font-weight: 600;
  font-size: 12px;
  letter-spacing: 0.02em;
}
.dsh-nsu-tag {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: color-mix(in srgb, currentColor 9%, transparent);
  opacity: 0.8;
}
.dsh-nsu-warn {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  font-weight: 500;
  background: rgba(217, 119, 6, 0.16);
  color: #d97706;
}
.dsh-nsu-toast {
  font-size: 11px;
  color: #2563eb;
}
.dsh-nsu-row {
  padding: 9px 12px;
  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
}
.dsh-nsu-row:last-child {
  border-bottom: none;
}
.dsh-nsu-row.is-done {
  opacity: 0.6;
}
.dsh-nsu-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.dsh-nsu-info {
  flex: 1 1 220px;
  min-width: 0;
}
.dsh-nsu-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dsh-nsu-handle {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 5px;
  background: color-mix(in srgb, currentColor 11%, transparent);
}
.dsh-nsu-step-title {
  font-weight: 600;
  font-size: 13px;
}
.dsh-nsu-detail {
  margin-top: 2px;
  font-size: 12px;
  opacity: 0.76;
}
.dsh-nsu-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.dsh-nsu-btn {
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: transparent;
  color: inherit;
  border-radius: 6px;
  padding: 4px 9px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.dsh-nsu-btn:hover:not(:disabled) {
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.dsh-nsu-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dsh-nsu-btn-primary {
  border-color: rgba(37, 99, 235, 0.55);
  background: rgba(37, 99, 235, 0.14);
  color: #3b82f6;
  font-weight: 600;
}
.dsh-nsu-btn-primary:hover:not(:disabled) {
  background: rgba(37, 99, 235, 0.22);
}
.dsh-nsu-edit {
  display: flex;
  gap: 6px;
  margin-top: 8px;
}
.dsh-nsu-input {
  flex: 1;
  min-width: 0;
  padding: 5px 8px;
  font-size: 12px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 24%, transparent);
  background: transparent;
  color: inherit;
  outline: none;
}
.dsh-nsu-input:focus {
  border-color: #3b82f6;
}
.dsh-nsu-status-ok {
  font-size: 12px;
  font-weight: 500;
  color: #16a34a;
}
.dsh-nsu-status-muted {
  font-size: 12px;
  opacity: 0.72;
}
.dsh-nsu-empty {
  padding: 12px;
  font-size: 12px;
  opacity: 0.7;
}
`;

    function ensureStyles() {
      if (typeof document === 'undefined') return;
      if (document.getElementById(STYLE_ID)) return;
      const el = document.createElement('style');
      el.id = STYLE_ID;
      el.textContent = CSS_TEXT;
      document.head.appendChild(el);
    }

    function normalizeStepsPayload(raw) {
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.steps)) return null;
      const steps = raw.steps
        .slice(0, 3)
        .filter((s) => s && typeof s === 'object' && typeof s.title === 'string')
        .map((s, i) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `N${i + 1}`,
          title: s.title,
          detail: typeof s.detail === 'string' ? s.detail : '',
          heavy: Boolean(s.heavy),
        }));
      if (steps.length === 0) return null;
      return {
        context: typeof raw.context === 'string' ? raw.context : '',
        steps,
        initialParkedCount: typeof raw.parkedCount === 'number' ? raw.parkedCount : 0,
      };
    }

    function parseJsonArgs(argsRaw) {
      if (typeof argsRaw !== 'string' || !argsRaw) return null;
      try {
        return normalizeStepsPayload(JSON.parse(argsRaw));
      } catch {
        return null;
      }
    }

    function parseToolBlock(phase, block) {
      if (phase === 'preparing' || !block) {
        return { preparing: true, context: '', steps: [], initialParkedCount: 0 };
      }
      const settled = 'kind' in block;
      if (settled && block.meta) {
        const fromMeta = normalizeStepsPayload(block.meta);
        if (fromMeta) return { preparing: false, ...fromMeta };
      }
      const argsRaw = (settled ? block.call?.argsRaw : block.argsRaw) ?? '';
      const fromArgs = parseJsonArgs(argsRaw);
      if (fromArgs) return { preparing: false, ...fromArgs };
      return { preparing: !settled, context: '', steps: [], initialParkedCount: 0 };
    }

    /**
     * Turn-scoped ConversationNodeDefinition: accumulates `propose_next_steps`
     * calls in each Turn and publishes the latest valid payload onto Turn data
     * (`turn.data.get('next-steps-ui')`) for `conversation.chat.turnTail`.
     */
    const nextStepsTurnDefinition = {
      kind: 'next-steps-ui',
      match(event) {
        if (!event || !event.data) return null;
        if (event.type === 'turn/start') {
          return { id: String(event.data.turn), role: 'start' };
        }
        if (event.type === 'tool/call' && event.data.name === 'propose_next_steps') {
          return { id: String(event.data.turn), role: 'update' };
        }
        if (
          event.type === 'tool/result' &&
          (event.surfaceOp === undefined || event.surfaceOp === 'append')
        ) {
          return { id: String(event.data.turn), role: 'update' };
        }
        return null;
      },
      start(_context, match) {
        return {
          turn: match.event.data.turn,
          calls: new Map(),
          latest: null,
        };
      },
      update(context, match) {
        const ev = match.event;
        if (ev.type === 'tool/call') {
          if (ev.data.name !== 'propose_next_steps') return context.state;
          const parsed = parseJsonArgs(ev.data.arguments);
          const calls = new Map(context.state.calls);
          calls.set(String(ev.data.callId), parsed);
          return {
            ...context.state,
            calls,
            latest: parsed ?? context.state.latest,
          };
        }
        if (ev.type === 'tool/result') {
          const callId = String(ev.data.message?.source?.callId ?? '');
          if (!context.state.calls.has(callId)) return context.state;
          if (ev.data.message?.isError === true) return context.state;
          const fromMeta = normalizeStepsPayload(ev.data.meta);
          const fallback = context.state.calls.get(callId);
          const resolved = fromMeta ?? fallback ?? context.state.latest;
          if (resolved === context.state.latest) return context.state;
          return {
            ...context.state,
            latest: resolved,
          };
        }
        return context.state;
      },
      buildLocationData(context, scope, previous) {
        if (scope !== 'turn' || !context.state || !context.state.latest) return null;
        if (
          previous &&
          previous.kind === 'turn' &&
          previous.turn === context.state.turn &&
          previous.key === 'next-steps-ui' &&
          previous.value === context.state.latest
        ) {
          return previous;
        }
        return {
          kind: 'turn',
          turn: context.state.turn,
          key: 'next-steps-ui',
          value: context.state.latest,
        };
      },
    };

    class CardBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { failed: false };
      }
      static getDerivedStateFromError() {
        return { failed: true };
      }
      render() {
        if (this.state.failed) {
          return h('div', { className: 'dsh-nsu-wrap dsh-nsu-empty' }, '下一步建议卡片渲染降级');
        }
        return this.props.children;
      }
    }

    function InteractiveCard({ model, sessionId, sendPrompt, callRpc }) {
      React.useEffect(ensureStyles, []);

      const [view, setView] = React.useState('card');
      const [rowStatus, setRowStatus] = React.useState({});
      const [drafts, setDrafts] = React.useState({});
      const [busy, setBusy] = React.useState({});
      const [parked, setParked] = React.useState(null);
      const [toast, setToast] = React.useState('');

      const flash = React.useCallback((msg) => {
        setToast(msg);
      }, []);

      React.useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(''), 2400);
        return () => clearTimeout(timer);
      }, [toast]);

      const loadPool = React.useCallback(async () => {
        if (typeof callRpc !== 'function') return;
        try {
          const res = await callRpc('list', {});
          if (res && Array.isArray(res.parked)) setParked(res.parked);
        } catch (err) {
          flash(`读取挂起池失败：${err?.message || err}`);
        }
      }, [callRpc, flash]);

      const togglePool = React.useCallback(() => {
        setView((prev) => {
          const next = prev === 'pool' ? 'card' : 'pool';
          if (next === 'pool') void loadPool();
          return next;
        });
      }, [loadPool]);

      const onAdvance = async (idx, s) => {
        if (busy[idx] || typeof sendPrompt !== 'function') return;
        setBusy((b) => ({ ...b, [idx]: true }));
        try {
          const tag = s.heavy ? ' [重/费Token]' : '';
          await sendPrompt(sessionId, `推进 ${s.id} ${s.title}${tag}：${s.detail}`);
          setRowStatus((st) => ({ ...st, [idx]: 'advanced' }));
          flash(`已推进 ${s.id}`);
        } catch (err) {
          flash(`推进失败：${err?.message || err}`);
        } finally {
          setBusy((b) => ({ ...b, [idx]: false }));
        }
      };

      const onPark = async (idx, s) => {
        if (busy[idx] || typeof callRpc !== 'function') return;
        setBusy((b) => ({ ...b, [idx]: true }));
        try {
          const res = await callRpc('park', {
            id: s.id || '',
            title: s.title || '',
            detail: s.detail || '',
            context: model.context || '',
            heavy: Boolean(s.heavy),
          });
          if (res && Array.isArray(res.parked)) setParked(res.parked);
          setRowStatus((st) => ({ ...st, [idx]: 'parked' }));
          flash(`已挂起 ${s.id}`);
        } catch (err) {
          flash(`挂起失败：${err?.message || err}`);
        } finally {
          setBusy((b) => ({ ...b, [idx]: false }));
        }
      };

      const onToggleEdit = (idx, s) => {
        setDrafts((d) => ({ ...d, [idx]: d[idx] !== undefined ? d[idx] : s.detail || '' }));
        setRowStatus((st) => ({ ...st, [idx]: st[idx] === 'editing' ? '' : 'editing' }));
      };

      const onSubmitEdit = async (idx, s) => {
        const text = String(drafts[idx] ?? '').trim();
        if (!text || busy[idx] || typeof sendPrompt !== 'function') return;
        setBusy((b) => ({ ...b, [idx]: true }));
        try {
          await sendPrompt(sessionId, `修改并推进 ${s.id} ${s.title}：${text}`);
          setRowStatus((st) => ({ ...st, [idx]: 'advanced' }));
          flash(`已按修改推进 ${s.id}`);
        } catch (err) {
          flash(`发送失败：${err?.message || err}`);
        } finally {
          setBusy((b) => ({ ...b, [idx]: false }));
        }
      };

      const onUnpark = async (item, wake) => {
        if (typeof callRpc !== 'function') return;
        try {
          const res = await callRpc('unpark', { uid: item.uid });
          if (res && Array.isArray(res.parked)) setParked(res.parked);
          if (wake && typeof sendPrompt === 'function') {
            const ctx = item.context ? `（原主题：${item.context}）` : '';
            await sendPrompt(sessionId, `唤醒挂起项「${item.title}」${ctx}：${item.detail}`);
            flash(`已唤醒：${item.title}`);
          } else {
            flash('已移出挂起池');
          }
        } catch (err) {
          flash(`操作失败：${err?.message || err}`);
        }
      };

      const parkedCount = Array.isArray(parked) ? parked.length : model.initialParkedCount || 0;
      const showPool = view === 'pool';

      const body = showPool
        ? !Array.isArray(parked)
          ? h('div', { className: 'dsh-nsu-empty' }, '正在读取挂起池…')
          : parked.length === 0
            ? h('div', { className: 'dsh-nsu-empty' }, '挂起池为空（点击「⏸ 挂起」自动沉淀到这里）')
            : parked.map((item) =>
                h(
                  'div',
                  { key: item.uid, className: 'dsh-nsu-row' },
                  h(
                    'div',
                    { className: 'dsh-nsu-main' },
                    h(
                      'div',
                      { className: 'dsh-nsu-info' },
                      h(
                        'div',
                        { className: 'dsh-nsu-head' },
                        h('span', { className: 'dsh-nsu-step-title' }, item.title),
                        item.context ? h('span', { className: 'dsh-nsu-tag' }, item.context) : null,
                        item.parked_at ? h('span', { className: 'dsh-nsu-status-muted' }, item.parked_at) : null,
                      ),
                      h('div', { className: 'dsh-nsu-detail' }, item.detail),
                    ),
                    h(
                      'div',
                      { className: 'dsh-nsu-actions' },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-nsu-btn dsh-nsu-btn-primary',
                          onClick: () => onUnpark(item, true),
                        },
                        '▶ 唤醒',
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dsh-nsu-btn',
                          onClick: () => onUnpark(item, false),
                        },
                        '✕ 移除',
                      ),
                    ),
                  ),
                ),
              )
        : model.steps.map((s, idx) => {
            const st = rowStatus[idx] || '';
            const isBusy = Boolean(busy[idx]);
            const isDone = st === 'advanced' || st === 'parked';
            const actions =
              st === 'advanced'
                ? h('span', { className: 'dsh-nsu-status-ok' }, '✓ 已推进')
                : st === 'parked'
                  ? h('span', { className: 'dsh-nsu-status-muted' }, '⏸ 已挂起')
                  : [
                      h(
                        'button',
                        {
                          key: 'adv',
                          type: 'button',
                          className: 'dsh-nsu-btn dsh-nsu-btn-primary',
                          disabled: isBusy,
                          onClick: () => onAdvance(idx, s),
                        },
                        '▶ 推进',
                      ),
                      h(
                        'button',
                        {
                          key: 'park',
                          type: 'button',
                          className: 'dsh-nsu-btn',
                          disabled: isBusy,
                          onClick: () => onPark(idx, s),
                        },
                        '⏸ 挂起',
                      ),
                      h(
                        'button',
                        {
                          key: 'edit',
                          type: 'button',
                          className: 'dsh-nsu-btn',
                          disabled: isBusy,
                          onClick: () => onToggleEdit(idx, s),
                        },
                        '✎ 修改',
                      ),
                    ];

            const editRow =
              st === 'editing'
                ? h(
                    'div',
                    { className: 'dsh-nsu-edit' },
                    h('input', {
                      type: 'text',
                      className: 'dsh-nsu-input',
                      value: drafts[idx] ?? s.detail ?? '',
                      placeholder: '输入修改后的指令…',
                      autoFocus: true,
                      onChange: (e) => setDrafts((d) => ({ ...d, [idx]: e.target.value })),
                      onKeyDown: (e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void onSubmitEdit(idx, s);
                        } else if (e.key === 'Escape') {
                          setRowStatus((r) => ({ ...r, [idx]: '' }));
                        }
                      },
                    }),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-nsu-btn dsh-nsu-btn-primary',
                        disabled: isBusy,
                        onClick: () => onSubmitEdit(idx, s),
                      },
                      '发送',
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-nsu-btn',
                        onClick: () => setRowStatus((r) => ({ ...r, [idx]: '' })),
                      },
                      '取消',
                    ),
                  )
                : null;

            return h(
              'div',
              { key: s.id || idx, className: `dsh-nsu-row${isDone ? ' is-done' : ''}` },
              h(
                'div',
                { className: 'dsh-nsu-main' },
                h(
                  'div',
                  { className: 'dsh-nsu-info' },
                  h(
                    'div',
                    { className: 'dsh-nsu-head' },
                    h('span', { className: 'dsh-nsu-handle' }, s.id || `N${idx + 1}`),
                    h('span', { className: 'dsh-nsu-step-title' }, s.title),
                    s.heavy ? h('span', { className: 'dsh-nsu-warn' }, '重/费Token') : null,
                  ),
                  h('div', { className: 'dsh-nsu-detail' }, s.detail),
                ),
                h('div', { className: 'dsh-nsu-actions' }, actions),
              ),
              editRow,
            );
          });

      return h(
        'div',
        { className: 'dsh-nsu-wrap', 'data-next-steps-ui': 'turn-tail' },
        h(
          'div',
          { className: 'dsh-nsu-top' },
          h(
            'div',
            { className: 'dsh-nsu-top-left' },
            h('span', { className: 'dsh-nsu-title' }, showPool ? '挂起池' : '下一步建议'),
            !showPool && model.context ? h('span', { className: 'dsh-nsu-tag' }, model.context) : null,
            toast ? h('span', { className: 'dsh-nsu-toast' }, toast) : null,
          ),
          h(
            'button',
            { type: 'button', className: 'dsh-nsu-btn', onClick: togglePool },
            showPool ? '← 返回建议' : `挂起池 (${parkedCount})`,
          ),
        ),
        h('div', null, body),
      );
    }

    /** Compact receipt inside `tool.call.toolview` (which folds into "Worked for Xs" at turn end). */
    function NextStepsToolReceipt(props) {
      React.useEffect(ensureStyles, []);
      const model = parseToolBlock(props.phase, props.block);
      const summary = model.preparing
        ? '正在准备下一步建议…'
        : model.steps.length > 0
          ? `已生成 ${model.steps.length} 条下一步建议（${model.steps.map((s) => s.id).join(' / ')}）`
          : '下一步建议已就绪';
      return h(
        'div',
        { className: 'dsh-nsu-receipt', 'data-tool': 'propose_next_steps' },
        h('span', { className: 'dsh-nsu-handle' }, 'Next Steps'),
        h('span', null, summary),
      );
    }

    /** Compact fallback row for completed Turns that never produced next-step data. */
    function FallbackSuggest(props) {
      React.useEffect(ensureStyles, []);
      const [busy, setBusy] = React.useState(false);
      const [sent, setSent] = React.useState(false);
      const onClick = async () => {
        if (busy || sent || typeof props.sendPrompt !== 'function') return;
        setBusy(true);
        try {
          await props.sendPrompt(
            props.sessionId,
            '请基于当前进度，调用 propose_next_steps 工具给出下一步建议。',
          );
          setSent(true);
        } catch {
          setSent(false);
        } finally {
          setBusy(false);
        }
      };
      return h(
        'div',
        { className: 'dsh-nsu-receipt', 'data-next-steps-ui': 'fallback' },
        h('span', { className: 'dsh-nsu-handle' }, 'Next Steps'),
        sent
          ? h('span', { className: 'dsh-nsu-status-ok' }, '✓ 已请求生成下一步建议')
          : h('span', null, '本轮暂无下一步建议'),
        h(
          'button',
          { type: 'button', className: 'dsh-nsu-btn', disabled: busy || sent, onClick: onClick },
          busy ? '正在请求…' : '✨ 生成建议',
        ),
      );
    }

    /** Persistent interactive card mounted in `conversation.chat.turnTail` (never folded at turn end). */
    function NextStepsTurnTail(props) {
      const data = props.turn?.data?.get?.('next-steps-ui');
      if (!data || !Array.isArray(data.steps) || data.steps.length === 0) {
        return h(FallbackSuggest, {
          sessionId: props.sessionId,
          sendPrompt: props.sendPrompt,
        });
      }
      return h(
        CardBoundary,
        null,
        h(InteractiveCard, {
          model: data,
          sessionId: props.sessionId,
          sendPrompt: props.sendPrompt,
          callRpc: props.callRpc,
        }),
      );
    }

    function createActionInject(ctx, boundSessionId) {
      return {
        sendPrompt: async (propSessionId, text) => {
          const sid = propSessionId ?? boundSessionId;
          const binding = sid ? ctx.sessions.binding(sid) : undefined;
          if (!binding) throw new Error('当前会话未绑定');
          const res = await binding.session.prompt([{ type: 'text', text }], 'queue');
          if (!res.ok) throw new Error(res.error?.message || '消息提交失败');
        },
        callRpc: async (endpoint, payload) => {
          const res = await ctx.connection.rpc.call('/next-steps-ui', endpoint, payload);
          if (!res.ok) throw new Error(res.error?.message || '挂起池操作失败');
          return res.value;
        },
      };
    }

    return {
      inject: ['slots', 'sessions', 'connection', 'uiConversation'],
      nextStepsTurnDefinition,
      apply(ctx) {
        ctx.uiConversation.events.register(nextStepsTurnDefinition);

        ctx.slots.inject('conversation.chat.turnTail', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.turnTail',
              id: 'dsh-plugin-next-steps-ui',
              inject: (sessionId) => createActionInject(ctx, sessionId),
            },
            NextStepsTurnTail,
          ),
        );

        ctx.slots.inject('tool.call.toolview', () =>
          ctx.slots.register(
            {
              name: 'tool.call.toolview',
              key: 'propose_next_steps',
            },
            NextStepsToolReceipt,
          ),
        );
      },
    };
  },
});
