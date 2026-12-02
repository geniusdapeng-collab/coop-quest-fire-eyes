#!/usr/bin/env python3
import asyncio
import json
import sys
from pathlib import Path

import edge_tts

async def main() -> None:
    payload = json.loads(sys.argv[1])
    output = Path(payload['output'])
    communicate = edge_tts.Communicate(
        payload['text'],
        payload['voice'],
        rate=payload['rate'],
        volume=payload['volume'],
        pitch=payload['pitch'],
    )
    await communicate.save(str(output))
    if not output.exists() or output.stat().st_size < 1000:
        raise RuntimeError('edge-tts returned an empty or invalid audio file')
    print(json.dumps({'ok': True, 'size': output.stat().st_size}))

if __name__ == '__main__':
    asyncio.run(main())
