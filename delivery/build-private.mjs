import { cp, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { jsonFile, loadRuntime, protectedPath, repoRoot } from './runtime.mjs';

const argument = process.argv[2];
if (!argument)
  throw new Error(
    'Usage: node delivery/build-private.mjs /absolute/runtime.json',
  );
const config = loadRuntime(argument, { building: true });
const catalog = jsonFile(protectedPath(config.mediaCatalogFile));
const objects = jsonFile(protectedPath(config.objectsFile));
const rewards = jsonFile(
  join(repoRoot, 'src/features/town/content/items.json'),
);

const expected = new Set(rewards.map(({ videoId }) => videoId));
if (!Array.isArray(catalog) || catalog.length !== expected.size) {
  throw new Error('The private media catalog must match the game reward IDs.');
}
const privateRows = [];
for (const entry of catalog) {
  const { videoId, access, assetId } = entry ?? {};
  if (
    !expected.delete(videoId) ||
    access !== 'private' ||
    !/^[a-z\d][a-z\d_-]{0,79}$/i.test(assetId ?? '') ||
    !Object.hasOwn(objects, assetId)
  ) {
    throw new Error(
      'Use one private, registered asset ID per reward video ID.',
    );
  }
  privateRows.push({ videoId, access, assetId });
}
if (existsSync(config.artifactDirectory)) {
  throw new Error('Choose a new artifactDirectory for the private build.');
}

const source = join(repoRoot, 'src/features/crystal-ball/media/blessings.json');
const stage = await mkdtemp(
  join(dirname(config.artifactDirectory), '.gift-private-build-'),
);
try {
  await build({
    root: repoRoot,
    base: '/',
    publicDir: false,
    envDir: false,
    envPrefix: 'GIFT_DELIVERY_PUBLIC_',
    define: {
      'import.meta.env.VITE_CONTROLLED_DIAGNOSTICS_URL': JSON.stringify(
        'https://duanqianchen.github.io/gift-1217/?view=diagnostics',
      ),
      'import.meta.env.VITE_BLESSING_ACCESS_ENDPOINT': JSON.stringify(
        config.origin + '/api/blessings',
      ),
    },
    build: { outDir: stage, emptyOutDir: false, sourcemap: false },
    plugins: [
      {
        name: 'gift-private-blessing-catalog',
        enforce: 'pre',
        load(id) {
          if (id === source) return JSON.stringify(privateRows);
        },
      },
    ],
  });
  // Originals go to storage. The app artifact contains only the game and its art.
  await mkdir(join(stage, 'assets'), { recursive: true });
  await cp(join(repoRoot, 'public/assets/town'), join(stage, 'assets/town'), {
    recursive: true,
  });
  await rename(stage, config.artifactDirectory);
  console.log('Built the isolated delivery artifact.');
} catch (error) {
  await rm(stage, { recursive: true, force: true });
  throw error;
}
