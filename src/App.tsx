import { Component, lazy, Suspense, type ReactNode } from 'react';

const DiagnosticsPage = lazy(() => import('./DiagnosticsPage'));
const TownGame = lazy(() => import('./features/town/ui/TownGame'));
const diagnosticsAnchors = new Set([
  '#diagnostics',
  '#crystal-ball',
  '#media-quality',
  '#browser-checks',
]);

class RouteRecovery extends Component<
  { children: ReactNode; diagnostics: boolean },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main
        className="app-loading app-loading--recovery"
        data-testid="town-route-error"
      >
        <h1>{this.props.diagnostics ? '设备诊断未能加载' : '小镇未能加载'}</h1>
        <p role="status">请刷新页面后再试。原有进度仍可从主菜单继续。</p>
        <button type="button" onClick={() => window.location.reload()}>
          刷新页面
        </button>
        <a href={this.props.diagnostics ? './' : '?view=diagnostics'}>
          {this.props.diagnostics ? '返回游戏' : '设备诊断'}
        </a>
      </main>
    );
  }
}

export default function App() {
  const url = new URL(window.location.href);
  const diagnostics =
    url.searchParams.get('view') === 'diagnostics' ||
    diagnosticsAnchors.has(url.hash);
  return (
    <RouteRecovery diagnostics={diagnostics}>
      <Suspense
        fallback={
          <p className="app-loading" role="status">
            正在打开《第1217号礼物》…
          </p>
        }
      >
        {diagnostics ? <DiagnosticsPage /> : <TownGame />}
      </Suspense>
    </RouteRecovery>
  );
}
