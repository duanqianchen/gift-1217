import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { crystalStops } from '../crystal-ball/chapterStops';
import { newTownSave } from '../town/core';
import MemorialArchive from './MemorialArchive';

const videoIdsByItem = Object.fromEntries(
  crystalStops.map(({ item }) => [item.id, item.videoId]),
);
const nothing = () => {};

function archiveState() {
  const save = newTownSave({ sceneId: 'town', x: 0, y: 0 });
  save.chapter = 'crystal-ball';
  save.giftHouseUnlocked = true;
  save.passwordVerified = true;
  save.chapter3.celebrationCompleted = true;
  save.chapter3.memorialMode = true;
  for (const { item } of crystalStops) {
    save.items[item.id] = { obtained: true, delivered: true };
    save.chapter3.videos[item.videoId] = { unlocked: true, watched: true };
  }
  return save;
}

describe('memorial archive', () => {
  it('keeps all eight blessings available without preloading any video', () => {
    const html = renderToStaticMarkup(
      <MemorialArchive
        save={archiveState()}
        videoIdsByItem={videoIdsByItem}
        storageFailed={false}
        onChange={nothing}
        onReturnCrystal={nothing}
        onExit={nothing}
      />,
    );

    for (const { friend, item } of crystalStops) {
      expect(html).toContain(`data-testid="memorial-video-${item.videoId}"`);
      expect(html).toContain(friend.name);
    }
    expect(html).toContain('回访水晶球');
    expect(html).toContain('返回主菜单');
    expect(html).not.toMatch(/<video|quality-avc|\.mp4/);
  });

  it('blocks an unearned blessing and exposes a failed-storage status', () => {
    const save = archiveState();
    const missing = crystalStops[0].item.videoId;
    delete save.chapter3.videos[missing];
    const html = renderToStaticMarkup(
      <MemorialArchive
        save={save}
        videoIdsByItem={videoIdsByItem}
        storageFailed
        onChange={nothing}
        onReturnCrystal={nothing}
        onExit={nothing}
      />,
    );

    expect(html).toMatch(
      new RegExp(
        `<button(?=[^>]*data-testid="memorial-video-${missing}")(?=[^>]*disabled="")[^>]*>`,
      ),
    );
    expect(html).toContain('本机存档未能写入');
  });
});
