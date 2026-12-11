import { useEffect, useRef } from 'react';
import {
  paintWinterVillage,
  VILLAGE_HEIGHT,
  VILLAGE_WIDTH,
} from '../../game-2d/paintWinterVillage';

export function TownLobby({
  canContinue,
  message,
  onContinue,
  onNew,
}: {
  canContinue: boolean;
  message?: string;
  onContinue: () => void;
  onNew: () => void;
}) {
  const landscape = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = landscape.current?.getContext('2d');
    if (context) paintWinterVillage(context, true);
  }, []);

  return (
    <main className="town-lobby" data-testid="town-menu">
      <div className="town-lobby__snow" aria-hidden="true" />
      <div className="town-lobby__layout">
        <section className="town-lobby__intro" aria-labelledby="game-title">
          <p className="town-lobby__place">
            <span aria-hidden="true">✦</span> 冬日小镇
          </p>
          <h1 id="game-title" aria-label="第1217号礼物">
            <span>
              第<em>1217</em>号
            </span>
            <strong>礼物</strong>
          </h1>
          <p className="town-lobby__lead">雪夜里，八扇还亮着的窗，等你叩响。</p>
          <div className="town-lobby__actions">
            {canContinue && (
              <button
                className="town-button town-button--primary"
                type="button"
                onClick={onContinue}
              >
                继续游戏
              </button>
            )}
            <button
              className={`town-button${canContinue ? '' : ' town-button--primary'}`}
              type="button"
              onClick={onNew}
            >
              开始新游戏
            </button>
          </div>
          {message && (
            <p className="town-lobby__notice" role="status">
              {message}
            </p>
          )}
        </section>
        <figure className="town-lobby__postcard">
          <div className="town-lobby__landscape">
            <canvas
              ref={landscape}
              width={VILLAGE_WIDTH}
              height={VILLAGE_HEIGHT}
              aria-label="冬夜小镇的像素剪影"
              role="img"
            />
          </div>
          <figcaption>
            <span>小镇来信</span>
            <span aria-hidden="true">❄</span>
          </figcaption>
        </figure>
      </div>
      <footer className="town-lobby__footer">
        <span>电脑用方向键 / WASD 移动，E 互动。手机用摇杆和互动按钮。</span>
        {import.meta.env.VITE_CONTROLLED_DIAGNOSTICS_URL ? (
          <>
            <a href={import.meta.env.VITE_CONTROLLED_DIAGNOSTICS_URL}>
              公开设备诊断
            </a>
            <a href="/logout">退出登录</a>
          </>
        ) : (
          <a href="?view=diagnostics">设备诊断</a>
        )}
      </footer>
    </main>
  );
}
