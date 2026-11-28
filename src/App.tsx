import { useEffect, useState } from 'react';
import { ping } from './lib/api';
import type { AppError, PingResponse } from './lib/types';

type PingState =
  | { status: 'pending' }
  | { status: 'ok'; reply: PingResponse }
  | { status: 'error'; error: AppError };

// Temporary bridge check (C1.3); replaced by the real shell in C3.3.
function PingLine() {
  const [state, setState] = useState<PingState>({ status: 'pending' });

  useEffect(() => {
    let active = true;
    ping().then(
      (reply) => active && setState({ status: 'ok', reply }),
      (error: AppError) => active && setState({ status: 'error', error }),
    );
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'pending') return <p>Backend: checking…</p>;
  if (state.status === 'error')
    return (
      <p role="alert">
        Backend error ({state.error.kind}): {state.error.message}
      </p>
    );
  return (
    <p>
      Backend: ok · {state.reply.platform} · v{state.reply.version}
    </p>
  );
}

function App() {
  return (
    <main>
      <h1>PortSleuth</h1>
      <PingLine />
    </main>
  );
}

export default App;
