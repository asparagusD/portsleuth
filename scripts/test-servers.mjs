// Disposable TCP listeners for manual checks of PortSleuth: 127.0.0.1:3000, 0.0.0.0:8080 and
// [::1]:5173, all in this one process. Prints "port → PID" for each and stays alive until
// Ctrl+C. Plain Node, no dependencies. Safe to terminate from PortSleuth (termination-safety).
import net from 'node:net';

const TARGETS = [
  { host: '127.0.0.1', port: 3000 },
  { host: '0.0.0.0', port: 8080 },
  { host: '::1', port: 5173 },
];

function listen({ host, port }) {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => socket.end());
    server.once('error', (err) => reject(new Error(`${host}:${port}: ${err.message}`)));
    server.listen({ host, port, ipv6Only: host.includes(':') }, () => resolve(server));
  });
}

const display = (host, port) => (host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`);

try {
  const servers = await Promise.all(TARGETS.map(listen));
  for (const { host, port } of TARGETS) console.log(`${display(host, port)} → PID ${process.pid}`);
  console.log('Listening. Press Ctrl+C to stop.');
  process.on('SIGINT', () => {
    for (const server of servers) server.close();
    console.log('Stopped.');
    process.exit(0);
  });
} catch (err) {
  console.error(`Could not start the test servers: ${err.message}`);
  process.exit(1);
}
