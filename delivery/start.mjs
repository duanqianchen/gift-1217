import { readFileSync } from 'node:fs';
import { createS3ObjectStore } from './object-store.mjs';
import { jsonFile, loadRuntime, protectedPath } from './runtime.mjs';
import { createDeliveryServer } from './server.mjs';

const argument = process.argv[2];
if (!argument)
  throw new Error('Usage: node delivery/start.mjs /absolute/runtime.json');
const config = loadRuntime(argument);
const store = createS3ObjectStore();
const server = createDeliveryServer({
  origin: config.origin,
  tls: {
    cert: readFileSync(protectedPath(config.tlsCertificate)),
    key: readFileSync(protectedPath(config.tlsPrivateKey)),
  },
  staticRoot: config.artifactDirectory,
  users: jsonFile(protectedPath(config.usersFile)),
  objects: jsonFile(protectedPath(config.objectsFile)),
  signingKey: readFileSync(protectedPath(config.signingKeyFile)),
  sessionTtlSeconds: config.sessionTtlSeconds,
  signatureTtlSeconds: config.signatureTtlSeconds,
  store,
});

server.listen(config.port, config.bindAddress, () => {
  console.log('Delivery gateway listening at ' + config.origin);
});

function close() {
  server.close(() => store.close());
  server.closeAllConnections();
}
process.once('SIGINT', close);
process.once('SIGTERM', close);
