/**
 * dsh-plugin-next-steps-ui — Browser Client plugin (zero build dependencies).
 *
 * Registers `propose_next_steps` in `tool.call.toolview` (`scope: 'session'`),
 * providing one-click Advance (`session.prompt`), zero-token Park (`connection.rpc`),
 * inline Edit, and a collapsible Parked Pool with Wake / Remove actions.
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
  margin: 6px 0;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, currentColor 4%, transparent);
  overflow: hidden;
  font-size: 13px;
  line-height: 1.45;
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

    function parsePayload(phase, block) {
      if (phase === 'preparing' || !block) {
        return { preparing: true, context: '', steps: [], initialParkedCount: 0 };
      }
      const settled = 'kind' in block;
      const meta = settled && block.meta && typeof block.meta === 'object' ? block.meta : null;
      if (meta && Array.isArray(meta.steps)) {
        return {
          preparing: false,
          context: typeof meta.context === 'string' ? meta.context : '',
          steps: meta.steps.slice(0, 3),
          initialParkedCount: typeof meta.parkedCount === 'number' ? meta.parkedCount : 0,
        };
      }
      const argsRaw = (settled ? block.call?.argsRaw : block.argsRaw) ?? '';
      try {
        const parsed = JSON.parse(argsRaw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.steps)) {
          return {
            preparing: false,
            context: typeof parsed.context === 'string' ? parsed.context : '',
            steps: parsed.steps.slice(0, 3),
            initialParkedCount: 0,
          };
        }
      } catch {
        // Partial streaming JSON while arguments are arriving
      }
      return { preparing: !settled, context: '', steps: [], initialParkedCount: 0 };
    }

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

    function NextStepsInner(props) {
      React.useEffect(ensureStyles, []);

      const model = parsePayload(props.phase, props.block);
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
        if (typeof props.callRpc !== 'function') return;
        try {
          const res = await props.callRpc('list', {});
          if (res && Array.isArray(res.parked)) setParked(res.parked);
        } catch (err) {
          flash(`读取挂起池失败：${err?.message || err}`);
        }
      }, [props.callRpc, flash]);

      const togglePool = React.useCallback(() => {
        setView((prev) => {
          const next = prev === 'pool' ? 'card' : 'pool';
          if (next === 'pool') void loadPool();
          return next;
        });
      }, [loadPool]);

      const onAdvance = async (idx, s) => {
        if (busy[idx] || typeof props.sendPrompt !== 'function') return;
        setBusy((b) => ({ ...b, [idx]: true }));
        try {
          const tag = s.heavy ? ' [重/费Token]' : '';
          await props.sendPrompt(`推进 ${s.id} ${s.title}${tag}：${s.detail}`);
          setRowStatus((st) => ({ ...st, [idx]: 'advanced' }));
          flash(`已推进 ${s.id}`);
        } catch (err) {
          flash(`推进失败：${err?.message || err}`);
        } finally {
          setBusy((b) => ({ ...b, [idx]: false }));
        }
      };

      const onPark = async (idx, s) => {
        if (busy[idx] || typeof props.callRpc !== 'function') return;
        setBusy((b) => ({ ...b, [idx]: true }));
        try {
          const res = await props.callRpc('park', {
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
        if (!text || busy[idx] || typeof props.sendPrompt !== 'function') return;
        setBusy((b) => ({ ...b, [idx]: true }));
        try {
          await props.sendPrompt(`修改并推进 ${s.id} ${s.title}：${text}`);
          setRowStatus((st) => ({ ...st, [idx]: 'advanced' }));
          flash(`已按修改推进 ${s.id}`);
        } catch (err) {
          flash(`发送失败：${err?.message || err}`);
        } finally {
          setBusy((b) => ({ ...b, [idx]: false }));
        }
      };

      const onUnpark = async (item, wake) => {
        if (typeof props.callRpc !== 'function') return;
        try {
          const res = await props.callRpc('unpark', { uid: item.uid });
          if (res && Array.isArray(res.parked)) setParked(res.parked);
          if (wake && typeof props.sendPrompt === 'function') {
            const ctx = item.context ? `（原主题：${item.context}）` : '';
            await props.sendPrompt(`唤醒挂起项「${item.title}」${ctx}：${item.detail}`);
            flash(`已唤醒：${item.title}`);
          } else {
            flash('已移出挂起池');
          }
        } catch (err) {
          flash(`操作失败：${err?.message || err}`);
        }
      };

      if (model.preparing && model.steps.length === 0) {
        return h('div', { className: 'dsh-nsu-wrap dsh-nsu-empty' }, '正在生成下一步建议…');
      }

      const parkedCount = Array.isArray(parked) ? parked.length : model.initialParkedCount;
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
        : model.steps.length === 0
          ? h('div', { className: 'dsh-nsu-empty' }, '暂无下一步建议')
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
        { className: 'dsh-nsu-wrap', 'data-tool': 'propose_next_steps' },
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

    function NextStepsCard(props) {
      return h(CardBoundary, null, h(NextStepsInner, props));
    }

    return {
      inject: ['slots', 'sessions', 'connection'],
      apply(ctx) {
        ctx.slots.inject('tool.call.toolview', () =>
          ctx.slots.register(
            {
              name: 'tool.call.toolview',
              key: 'propose_next_steps',
              inject: (sessionId) => ({
                sendPrompt: async (text) => {
                  const binding = ctx.sessions.binding(sessionId);
                  if (!binding) throw new Error('当前会话未绑定');
                  const res = await binding.session.prompt([{ type: 'text', text }], 'queue');
                  if (!res.ok) throw new Error(res.error?.message || '消息提交失败');
                },
                callRpc: async (endpoint, payload) => {
                  const res = await ctx.connection.rpc.call('/next-steps-ui', endpoint, payload);
                  if (!res.ok) throw new Error(res.error?.message || '挂起池操作失败');
                  return res.value;
                },
              }),
            },
            NextStepsCard,
          ),
        );
      },
    };
  },
});
