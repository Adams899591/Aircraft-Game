'use client';

import { useEffect, useRef } from 'react';

// The whole game lives in lib/game (plain three.js, no React). This component only mounts it.
export default function GameClient() {
  const ref = useRef(null);

  useEffect(() => {
    let game = null;
    let cancelled = false;
    import('../lib/game/index.js').then((m) => {
      if (!cancelled && ref.current) game = m.startGame(ref.current);
    });
    return () => {
      cancelled = true;
      if (game) game.dispose();
    };
  }, []);

  return <div ref={ref} className="game-root" />;
}
// ./3D/skyworld-flight/lib/game/index.js