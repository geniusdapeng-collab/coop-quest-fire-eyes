#!/usr/bin/env python3
"""Rebuild product cues and explicitly bound dialogue MP3s from the Vite data model.

Usage:
  node scripts/export-audio-manifest.mjs /tmp/coop-audio-manifest.json
  python3 scripts/generate-audio-assets.py /tmp/coop-audio-manifest.json

Requires numpy, ffmpeg, and edge-tts only when rebuilding speech.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import os
from pathlib import Path
import random
import subprocess
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_RATE = 24000


def midi(note: float) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


def envelope(length: int, attack: float = 0.02, release: float = 0.12) -> np.ndarray:
    env = np.ones(length)
    a = min(length, max(1, int(SAMPLE_RATE * attack)))
    r = min(length, max(1, int(SAMPLE_RATE * release)))
    env[:a] = np.linspace(0, 1, a)
    env[-r:] *= np.linspace(1, 0, r)
    return env


class SoundDesign:
    def __init__(self, index: int):
        self.index = index
        self.random = random.Random(7919 + index * 104729)
        self.duration = 1.25 + (index % 5) * 0.11
        self.track = np.zeros(int(SAMPLE_RATE * self.duration), dtype=np.float64)

    def segment(self, start: float, duration: float) -> tuple[slice, np.ndarray]:
        begin = max(0, int(start * SAMPLE_RATE))
        length = min(int(duration * SAMPLE_RATE), len(self.track) - begin)
        return slice(begin, begin + length), np.arange(length) / SAMPLE_RATE

    def tone(self, start: float, duration: float, frequency: float, amp: float = 0.15, timbre: int = 0) -> None:
        region, t = self.segment(start, duration)
        if not len(t):
            return
        phase = 2 * np.pi * frequency * t
        wave_data = np.sin(phase)
        wave_data += (0.16 + 0.04 * (timbre % 3)) * np.sin(phase * (2 + timbre % 2))
        if timbre % 4 == 3:
            wave_data += 0.07 * np.sin(phase * 3)
        self.track[region] += amp * wave_data * envelope(len(t), 0.012, min(0.18, duration * 0.55))

    def chirp(self, start: float, duration: float, low: float, high: float, amp: float = 0.12) -> None:
        region, t = self.segment(start, duration)
        if not len(t):
            return
        sweep = low + (high - low) * (t / max(t[-1], 1 / SAMPLE_RATE))
        phase = np.cumsum(sweep) * (2 * np.pi / SAMPLE_RATE)
        self.track[region] += amp * np.sin(phase) * envelope(len(t), 0.008, duration * 0.5)

    def noise(self, start: float, duration: float, amp: float = 0.035, smooth: int = 7) -> None:
        region, t = self.segment(start, duration)
        if not len(t):
            return
        data = np.array([self.random.uniform(-1, 1) for _ in range(len(t))])
        kernel = np.ones(max(1, smooth)) / max(1, smooth)
        data = np.convolve(data, kernel, mode='same')
        self.track[region] += amp * data * envelope(len(t), 0.015, duration * 0.45)

    def knock(self, start: float, pitch: float = 180, amp: float = 0.16) -> None:
        self.chirp(start, 0.09, pitch * 1.7, pitch * 0.65, amp)
        self.noise(start, 0.045, amp * 0.18, 2)

    def bubble(self, start: float, pitch: float, amp: float = 0.09) -> None:
        self.chirp(start, 0.075, pitch * 0.55, pitch * 1.35, amp)

    def melody(self, start: float = 0.7, amp: float = 0.095) -> None:
        scales = [
            [0, 4, 7, 12], [0, 3, 7, 10], [0, 5, 9, 12], [0, 2, 7, 9],
            [0, 4, 9, 14], [0, 3, 8, 12], [0, 5, 7, 14], [0, 2, 9, 16],
        ]
        notes = scales[self.index % len(scales)]
        base = 60 + (self.index % 5) * 2
        spacing = 0.11 + (self.index % 3) * 0.025
        for position, note in enumerate(notes):
            self.tone(start + position * spacing, 0.28, midi(base + note), amp, self.index + position)

    def recipe(self, name: str, key: str, theme: str) -> None:
        i = self.index
        if any(word in name for word in ['汤包', '肥牛', '关东煮', '冬阴功']):
            for n in range(6):
                self.bubble(0.08 + n * 0.105, 380 + ((i + n * 3) % 7) * 75)
            self.noise(0.05, 0.65, 0.022, 18 + i % 8)
            self.knock(0.63, 520 + i % 4 * 45, 0.08)
        elif any(word in name for word in ['年糕', '芒果冻']):
            for n in range(3):
                self.chirp(0.08 + n * 0.17, 0.14, 180 + i * 3, 90 + n * 35, 0.12)
                self.tone(0.13 + n * 0.17, 0.2, 640 + n * 120 + i * 4, 0.07, i)
        elif any(word in name for word in ['鸡翅', '羊排', '烧肉', '叉烧', '炸鸡', '冒菜']):
            for n in range(3):
                self.noise(0.06 + n * 0.19, 0.12, 0.03, 3 + (i + n) % 5)
                self.knock(0.09 + n * 0.19, 130 + n * 50 + i * 2, 0.075)
            self.tone(0.6, 0.22, 300 + i * 7, 0.07, i)
        elif any(word in name for word in ['拌面', '汤面', '盖饭', '咖喱', '牛肉']):
            self.knock(0.08, 720 + i * 4, 0.09)
            self.knock(0.29, 940 + i * 3, 0.07)
            self.noise(0.18, 0.4, 0.025, 13 + i % 6)
            self.bubble(0.52, 440 + i * 5)
        elif any(word in name for word in ['拿铁', '奶茶', '椰奶', '热红酒', '手冲', '补水']):
            self.noise(0.08, 0.48, 0.035, 10 + i % 7)
            for n in range(4):
                self.bubble(0.12 + n * 0.13, 480 + n * 100 + i * 4)
            self.tone(0.62, 0.28, 900 + i * 6, 0.085, i)
        elif any(word in name for word in ['米酒', '可乐']):
            self.knock(0.05, 1100 + i * 5, 0.08)
            for n in range(9):
                self.bubble(0.08 + n * 0.062, 700 + ((i + n) % 6) * 110, 0.055)
        elif any(word in name for word in ['袜', '围巾', '大衣', '外套', '帆布']):
            for n in range(3):
                self.noise(0.07 + n * 0.2, 0.17, 0.03, 24 + (i + n) % 9)
            self.knock(0.58, 420 + i * 3, 0.06)
        elif any(word in name for word in ['香氛', '发膜', '沐浴', '按摩', '颈枕', '眼罩', '温泉']):
            for n in range(4):
                self.tone(0.08 + n * 0.15, 0.36, midi(60 + (i % 4) + [0, 4, 7, 12][n]), 0.075, i + n)
            self.bubble(0.55, 540 + i * 4)
        elif any(word in name for word in ['盲盒', '收纳']):
            self.knock(0.08, 210 + i * 2, 0.14)
            self.noise(0.15, 0.24, 0.03, 8)
            self.knock(0.39, 390 + i * 2, 0.09)
        elif '地铁' in name:
            self.tone(0.06, 0.24, 660 + i * 3, 0.12, i)
            self.tone(0.29, 0.32, 880 + i * 3, 0.12, i + 1)
            for n in range(4):
                self.knock(0.48 + n * 0.09, 160 + n * 20, 0.055)
        elif any(word in name for word in ['单车', '骑行']):
            for n in range(2):
                self.tone(0.07 + n * 0.19, 0.26, 1250 + i * 7 + n * 230, 0.11, i)
            for n in range(5):
                self.knock(0.38 + n * 0.08, 120 + n * 15, 0.04)
            self.noise(0.25, 0.5, 0.018, 20)
        elif '雨伞' in name:
            for n in range(8):
                self.bubble(0.05 + n * 0.07, 800 + (n % 4) * 180, 0.04)
            self.noise(0.16, 0.25, 0.055, 3)
            self.knock(0.42, 540, 0.08)
        elif any(word in name for word in ['桌游', '灯谜']):
            for n in range(5):
                self.knock(0.07 + n * 0.105, 260 + ((i + n) % 5) * 70, 0.085)
        elif '游戏币' in name:
            for n in range(7):
                self.tone(0.05 + n * 0.075, 0.19, 950 + ((i + n * 2) % 8) * 135, 0.08, n)
        elif any(word in name for word in ['拍照', '夜拍']):
            self.knock(0.06, 900 + i * 4, 0.13)
            self.knock(0.19, 520 + i * 3, 0.11)
            self.chirp(0.32, 0.42, 170 + i, 420 + i * 2, 0.055)
        elif any(word in name for word in ['漫画', '贴纸']):
            for n in range(3):
                self.noise(0.06 + n * 0.16, 0.12, 0.032, 4 + n)
                self.tone(0.1 + n * 0.16, 0.16, 740 + n * 180 + i * 3, 0.05, i)
        elif '盖章' in name:
            for n in range(3):
                self.knock(0.08 + n * 0.2, 190 + n * 65 + i * 2, 0.15)
                self.tone(0.14 + n * 0.2, 0.15, 800 + n * 100, 0.05, i)
        elif '皮具' in name:
            for n in range(4):
                self.knock(0.07 + n * 0.14, 330 + n * 30, 0.1)
                self.noise(0.1 + n * 0.14, 0.07, 0.018, 16)
        elif '风扇' in name:
            self.chirp(0.05, 0.7, 90 + i, 145 + i, 0.075)
            self.tone(0.08, 0.12, 740, 0.08, i)
            self.tone(0.24, 0.12, 980, 0.08, i + 1)
        elif '陶艺' in name:
            self.chirp(0.06, 0.62, 110 + i, 135 + i, 0.07)
            for n in range(3):
                self.knock(0.16 + n * 0.18, 420 + n * 70, 0.065)
        elif any(word in name for word in ['Live', '演出', '乐团']):
            for n in range(9):
                self.noise(0.05 + n * 0.065, 0.045, 0.07, 2 + n % 2)
            self.tone(0.58, 0.3, 520 + i * 4, 0.09, i)
        elif '投影' in name:
            self.chirp(0.05, 0.7, 75 + i, 105 + i, 0.05)
            for n in range(3):
                self.tone(0.08 + n * 0.17, 0.15, 520 * (1.25 ** n), 0.1, i + n)
        elif '私厨' in name:
            for n in range(4):
                self.tone(0.07 + n * 0.13, 0.28, 680 + n * 160 + i * 3, 0.08, i + n)
            self.knock(0.55, 480, 0.06)
        elif '滑雪' in name:
            self.noise(0.06, 0.65, 0.045, 14 + i % 5)
            self.chirp(0.12, 0.52, 700 + i * 3, 220 + i, 0.065)
        elif '支架' in name:
            for n in range(3):
                self.knock(0.08 + n * 0.17, 440 + n * 140 + i * 3, 0.09)
        elif '保温杯' in name:
            self.knock(0.07, 840 + i * 4, 0.09)
            self.noise(0.18, 0.32, 0.025, 15)
            self.tone(0.48, 0.32, 990 + i * 4, 0.08, i)
        else:
            theme_base = {'eat': 62, 'drink': 64, 'wear': 60, 'live': 65, 'move': 67, 'play': 69, 'learn': 71, 'beauty': 72}
            base = theme_base.get(theme, 60) + i % 4
            for n in range(4):
                self.tone(0.08 + n * 0.14, 0.24, midi(base + [0, 3, 7, 12][n]), 0.085, i + n)
            self.knock(0.55, 240 + i * 3, 0.055)
        self.melody(0.72, 0.07 + (i % 3) * 0.01)

    def render(self, destination: Path) -> None:
        peak = max(0.001, float(np.max(np.abs(self.track))))
        data = self.track * (0.78 / peak)
        fade = min(int(SAMPLE_RATE * 0.025), len(data) // 2)
        data[:fade] *= np.linspace(0, 1, fade)
        data[-fade:] *= np.linspace(1, 0, fade)
        pcm = (np.clip(data, -1, 1) * 32767).astype('<i2')
        destination.parent.mkdir(parents=True, exist_ok=True)
        wav_path = destination.with_suffix('.wav')
        with wave.open(str(wav_path), 'wb') as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(SAMPLE_RATE)
            output.writeframes(pcm.tobytes())
        try:
            subprocess.run([
                'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(wav_path),
                '-ac', '1', '-ar', str(SAMPLE_RATE), '-b:a', '80k', str(destination),
            ], check=True)
        finally:
            wav_path.unlink(missing_ok=True)


def generate_cues(manifest: dict) -> None:
    for position, cue in enumerate(manifest['cues']):
        destination = ROOT / 'public' / 'audio' / 'cues' / f"{cue['sound']}.mp3"
        design = SoundDesign(position)
        design.recipe(cue['name'], cue['key'], cue['theme'])
        design.render(destination)
        print(f"CUE {position + 1:02d}/{len(manifest['cues'])} {cue['name']} -> {cue['sound']}")


async def generate_speech(manifest: dict, jobs: int) -> None:
    import edge_tts

    entries = manifest['tts']
    semaphore = asyncio.Semaphore(jobs)
    completed = 0

    async def worker(entry: dict) -> None:
        nonlocal completed
        destination = ROOT / 'public' / 'audio' / 'tts' / f"{entry['key']}.mp3"
        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary = destination.with_suffix('.tmp.mp3')
        async with semaphore:
            last_error: Exception | None = None
            for attempt in range(4):
                try:
                    communicate = edge_tts.Communicate(
                        entry['text'], entry['voice'], rate=entry['rate'], pitch=entry['pitch'], volume='+0%',
                    )
                    await communicate.save(str(temporary))
                    if temporary.stat().st_size < 1000:
                        raise RuntimeError('Generated speech is unexpectedly small')
                    temporary.replace(destination)
                    completed += 1
                    print(f"TTS {completed:02d}/{len(entries)} {entry['key']}")
                    return
                except Exception as error:  # network retries are reported, never replaced with wrong audio
                    last_error = error
                    temporary.unlink(missing_ok=True)
                    await asyncio.sleep(1.2 * (attempt + 1))
            raise RuntimeError(f"Failed to generate {entry['key']}: {last_error}")

    await asyncio.gather(*(worker(entry) for entry in entries))


def validate_manifest(manifest: dict) -> None:
    sounds = [cue['sound'] for cue in manifest['cues']]
    voices = [entry['key'] for entry in manifest['tts']]
    if len(sounds) != len(set(sounds)):
        raise ValueError('Duplicate product cue IDs in manifest')
    if len(voices) != len(set(voices)):
        raise ValueError('Duplicate dialogue voice IDs in manifest')
    for product in manifest['products']:
        if product['sound'] not in sounds or product['voiceKey'] not in voices:
            raise ValueError(f"Unbound product audio: {product['name']}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--cues-only', action='store_true')
    parser.add_argument('--tts-only', action='store_true')
    parser.add_argument('--jobs', type=int, default=4)
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    validate_manifest(manifest)
    if not args.tts_only:
        generate_cues(manifest)
    if not args.cues_only:
        asyncio.run(generate_speech(manifest, max(1, args.jobs)))
    digest = hashlib.sha256(args.manifest.read_bytes()).hexdigest()[:12]
    print(f'Audio build complete; manifest {digest}')


if __name__ == '__main__':
    main()
