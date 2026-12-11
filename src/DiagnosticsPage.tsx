import './App.css';
import { useEffect } from 'react';
import { friends } from './config/friends';
import { CrystalBallProbe } from './features/crystal-ball/CrystalBallProbe';
import { BrowserChecks } from './features/diagnostics/BrowserChecks';
import { WinterCanvas } from './features/game-2d/WinterCanvas';
import { MediaQualityProbe } from './features/media-quality/MediaQualityProbe';

export default function DiagnosticsPage() {
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (anchor) document.getElementById(anchor)?.scrollIntoView();
  }, []);
  return (
    <div className="site" id="diagnostics">
      <header className="masthead shell">
        <div className="masthead__brand">
          <span className="masthead__mark" aria-hidden="true">
            <span className="winter-star" />
          </span>
          <span>冬日小镇</span>
        </div>
        <a className="masthead__phase" href="./">
          返回游戏
        </a>
      </header>

      <main className="shell">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero__intro">
            <h1 className="hero__title" id="page-title">
              <span className="hero__title-line">
                <span className="hero__ordinal">第</span>
                <span className="hero__number">1217</span>
              </span>
              <span className="hero__title-line">号礼物</span>
            </h1>
            <p className="hero__description">
              用手机微信打开本页，测试触控、实时 3D 和音视频。
            </p>
            <a className="hero__link" href="#browser-checks">
              前往设备测试
              <span className="hero__arrow" aria-hidden="true" />
            </a>
          </div>

          <WinterCanvas />
        </section>

        <CrystalBallProbe />

        <section
          className="checks"
          id="browser-checks"
          aria-labelledby="checks-title"
        >
          <div className="checks__heading">
            <h2 id="checks-title">设备测试</h2>
            <span className="checks__rule" aria-hidden="true" />
          </div>

          <BrowserChecks />
        </section>

        <MediaQualityProbe />
      </main>

      <footer className="site-footer shell">
        <details className="config-details">
          <summary className="config-details__summary">
            <span>人物配置</span>
            <span className="config-details__count">
              已读取 {friends.length} 位占位角色
            </span>
          </summary>
          <ul className="config-details__list">
            {friends.map((friend) => (
              <li key={friend.id}>{friend.name}</li>
            ))}
          </ul>
        </details>
      </footer>
    </div>
  );
}
