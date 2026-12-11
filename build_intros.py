import argparse
import json
import re
import shutil
import subprocess
import wave
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

import mlx.core as mx
import numpy as np
from mlx_audio.tts.utils import load_model
from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parent
FONTS = Path('/System/Library/Fonts')
SIZE = (1280, 720)
FPS = 25
VOICE = '日常普通话男声 · Qwen3-TTS'
REFERENCE = ROOT / 'films/previews/voice-everyday.mp3'
REFERENCE_TEXT = '茉莉奶白的名字下面，有一朵黑色的四瓣花。'


@lru_cache(maxsize=1)
def film_palette():
    css = (ROOT / 'styles.css').read_text(encoding='utf-8')
    light = re.search(r'^:root\s*\{([^}]+)\}', css, re.MULTILINE)
    if not light:
        raise ValueError('缺少网站的基础配色')
    return dict(re.findall(r'--([\w-]+)\s*:\s*(#[\da-fA-F]{6})\s*;', light[1]))


def load_cases():
    script = """
    const fs = require('node:fs'), vm = require('node:vm');
    const source = ['case.js','case-library.js'].map(file=>fs.readFileSync(file,'utf8')).join('\\n');
    const cases = vm.runInNewContext(source+'\\nCOURT_CASES');
    console.log(JSON.stringify(cases.map(({title,number,materials})=>({title,number,...materials}))));
    """
    return json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))


def spoken_text(sentence):
    spoken = re.sub(r'(\d{4})年', lambda match: ''.join('零一二三四五六七八九'[int(digit)] for digit in match[1]) + '年', sentence)
    months = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split()
    spoken = re.sub(r'(?<!\d)(1[0-2]|[1-9])月', lambda match: months[int(match[1])-1] + '月', spoken)
    return spoken.replace('LV', '路易威登')


def trim_pauses(samples, rate):
    window = rate // 100
    blocks = samples[:len(samples)//window*window].reshape(-1, window)
    levels = np.sqrt(np.mean(blocks**2, axis=1))
    quiet = levels < max(0.0008, np.percentile(levels, 90)*0.018)
    voiced = np.flatnonzero(~quiet)
    if not voiced.size:
        raise ValueError('旁白为空')
    cursor = max(0, (voiced[0]-5)*window)
    tail = min(len(samples), (voiced[-1]+10)*window)
    output = []
    fade = round(rate*0.005)
    ramp = np.linspace(0, 1, fade)
    for begin, end in np.flatnonzero(np.diff(np.r_[False, quiet, False])).reshape(-1, 2):
        if begin <= voiced[0] or end > voiced[-1] or end-begin < 46:
            continue
        left, right = (begin+13)*window, (end-14)*window
        part = samples[cursor:left].copy()
        part[-fade:] = part[-fade:]*(1-ramp) + samples[right:right+fade]*ramp
        output.append(part)
        cursor = right+fade
    return np.concatenate([*output, samples[cursor:tail]])


class Narrator:
    def __init__(self, folder):
        if not (folder / 'config.json').is_file():
            raise SystemExit('请用 --model 指定完整的 Qwen3-TTS-12Hz-1.7B-Base-4bit 目录。')
        self.model = load_model(str(folder))
        if self.model.config.tts_model_type != 'base' or self.model.speech_tokenizer is None or self.model.tokenizer is None:
            raise ValueError('需要支持样音参照的 Base 模型及其完整语音分词器。')
        self.sample_rate = self.model.sample_rate
        data = subprocess.check_output(['ffmpeg', '-v', 'error', '-xerror', '-i', str(REFERENCE), '-ac', '1',
                                        '-ar', str(self.sample_rate), '-f', 'f32le', '-'])
        self.reference = mx.array(np.frombuffer(data, dtype='<f4'))

    def speech(self, sentence):
        mx.random.seed(18)
        result, = self.model.generate(text=spoken_text(sentence), lang_code='chinese', ref_audio=self.reference,
                                      ref_text=REFERENCE_TEXT, temperature=0.72, top_k=40, top_p=0.92,
                                      max_tokens=max(120, 7*len(sentence)+40))
        samples = np.asarray(result.audio, dtype=np.float32).squeeze()
        if result.sample_rate != self.sample_rate or samples.ndim != 1 or samples.size < self.sample_rate//4 or not np.isfinite(samples).all():
            raise ValueError(f'旁白无效：{sentence}')
        samples = trim_pauses(samples, self.sample_rate)
        scale = 32767 / max(1, float(np.abs(samples).max()))
        return np.rint(samples*scale).astype('<i2').tobytes()


@lru_cache(maxsize=None)
def font(kind, size):
    files = {'serif':'Supplemental/Songti.ttc', 'sans':'STHeiti Light.ttc', 'strong':'STHeiti Medium.ttc', 'number':'Supplemental/DIN Alternate Bold.ttf'}
    return ImageFont.truetype(str(FONTS / files[kind]), size)


def lines(text, face, width):
    result = []
    for paragraph in text.splitlines():
        line = ''
        for char in paragraph:
            if line and face.getlength(line + char) > width and char not in '，。；：、！？）》”':
                result.append(line.rstrip())
                line = ''
            line += char
        result.append(line.strip())
    return result


def figure_plate(case, shot, palette):
    page = Image.new('RGB', SIZE, 'white')
    draw = ImageDraw.Draw(page)
    draw.rectangle((0, 0, SIZE[0], 84), fill=palette['panel'])
    draw.text((46, 41), case['title'], font=font('strong', 31), fill=palette['primary'], anchor='lm')
    draw.text((1234, 41), shot['label'], font=font('strong', 29), fill=palette['gold'], anchor='rm')
    draw.line((46, 83, 1234, 83), fill=palette['brass'], width=2)
    panels = shot['panels']
    width, height = 1188//len(panels), 428 if len(panels)==1 else 378
    with Image.open(ROOT / shot['file']) as original:
        def bounds(rect):
            return tuple(round(part*extent) for part, extent in zip(rect, original.size*2))

        for index, panel in enumerate(panels):
            picture = original.convert('RGB')
            overlay = ImageDraw.Draw(picture)
            for mark in panel.get('marks', []):
                overlay.ellipse(bounds(mark), outline=palette['brass'], width=max(2, round(original.width/420)))
            picture = ImageOps.contain(picture.crop(bounds(panel['crop'])), (width-24, height), Image.Resampling.LANCZOS)
            center = 46 + width*index + width//2
            page.paste(picture, (center-picture.width//2, 95+(height-picture.height)//2))
            if 'label' in panel:
                draw.text((center, 502), panel['label'], font=font('strong', 28), fill=palette['gold'], anchor='mm')
    draw.text((640, 570), shot['detail'], font=font('strong', 35), fill=palette['primary'], anchor='mm')
    return page


def artboard(case, story, chapter):
    shot = story['shots'][chapter]
    palette = film_palette()
    if shot['style'] == 'plate':
        return figure_plate(case, shot, palette)
    page = Image.new('RGB', SIZE, palette['panel'])
    draw = ImageDraw.Draw(page)
    draw.rectangle((0, 0, 1279, 6), fill=palette['brass'])
    draw.text((46, 38), f"知产研习庭   /   {story['type']}", font=font('strong', 24), fill=palette['gold'])
    draw.text((48, 91), 'CASE FILE   /   '+story['series'], font=font('number', 24), fill=palette['mute'])
    draw.line((48, 145, 637, 145), fill=palette['border'], width=2)
    headline = story['headline'] if chapter == 0 else case['overview'][chapter-1]['heading']
    face = font('serif', 68 if chapter == 0 else 61)
    draw.multiline_text((44, 170), '\n'.join(lines(headline, face, 572)), font=face, fill=palette['primary'], spacing=12, stroke_width=1, stroke_fill=palette['primary'])
    draw.text((48, 404), '案件导读' if not chapter else f'阅读线索   {chapter:02d} / 03', font=font('strong', 22), fill=palette['gold'])
    detail = case['title'] if not chapter else shot['detail']
    draw.multiline_text((46, 457), '\n'.join(lines(detail, font('sans', 31), 582)), font=font('sans', 31), fill=palette['fg'], spacing=10)
    draw.text((47, 565), case['number'], font=font('sans', 19), fill=palette['mute'])
    card = (684, 14, 1268, 542)
    document = shot['style'] == 'paper'
    draw.rectangle(card, fill='white' if document else palette['inner'])
    with Image.open(ROOT / shot['file']) as original:
        picture = original.convert('RGB')
    if 'crop' in shot:
        picture = picture.crop(tuple(round(value * (picture.width if index % 2 == 0 else picture.height)) for index, value in enumerate(shot['crop'])))
    width, height = card[2]-card[0], card[3]-card[1]
    if document:
        picture = ImageOps.contain(picture, (width-44, height-44), Image.Resampling.LANCZOS)
    else:
        picture = ImageOps.fit(picture, (width, height), Image.Resampling.LANCZOS, centering=(0.50, shot.get('focusY', 0.43)))
    page.paste(picture, (card[0]+(width-picture.width)//2, card[1]+(height-picture.height)//2))
    draw.text((686, 552), shot['label'], font=font('strong', 23), fill=palette['fg'])
    draw.text((686, 586), shot['credit'], font=font('sans', 17), fill=palette['mute'])
    return page


def caption_groups(sentence):
    clauses = re.findall(r'[^；]+；?', sentence)
    if len(sentence) > 39 and len(clauses) > 1:
        return [group for clause in clauses for group in caption_groups(clause)]
    groups, line = [], ''
    for part in re.findall(r'[^，、；：。！？]+[，、；：。！？]*', sentence):
        if line and len(line+part) > 39:
            groups.append(line)
            line = ''
        line += part
    if line:
        groups.append(line)
    return groups


def stamp(seconds):
    minutes, milliseconds = divmod(round(seconds * 1000), 60000)
    return f'{minutes//60:02d}:{minutes%60:02d}:{milliseconds//1000:02d}.{milliseconds%1000:03d}'


def caption_frame(base, caption):
    palette = film_palette()
    frame = base.copy()
    draw = ImageDraw.Draw(frame)
    draw.rectangle((0, 617, SIZE[0], SIZE[1]), fill=palette['primary'])
    draw.line((44, 618, 1236, 618), fill=palette['brass'], width=2)
    face = font('strong', 35)
    rows = lines(caption, face, 1140)
    if len(rows) > 2:
        raise ValueError(f'字幕超过两行：{caption}')
    for index, row in enumerate(rows):
        draw.text((640, 670+(index-(len(rows)-1)/2)*42), row, font=face, fill=palette['on-primary'], anchor='mm')
    return frame


def picture_filter(photo_intervals):
    if not photo_intervals:
        return 'fps=25,format=yuv420p'
    visible = '+'.join(f'between(t,{start:.3f},{end-.02:.3f})' for start, end in photo_intervals)
    return ("fps=25,split[base][image];[image]crop=584:528:684:14,scale=1168:1056,"
            "zoompan=z='1+.018*(1-cos(2*PI*on/500))':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=1:s=584x528:fps=25[detail];"
            f"[base][detail]overlay=684:14:enable='{visible}',format=yuv420p")


def media_credits(story):
    sections = re.split(r'^## ', (ROOT / 'films/CREDITS.md').read_text(encoding='utf-8'), flags=re.MULTILINE)[1:]
    heads = [story['type']+'：', '声音\n']
    if any('WIPO' in shot['credit'] for shot in story['shots']):
        heads.append('案例集许可\n')
    return VOICE+'\n\n'+'\n\n'.join(part.strip() for part in sections if part.startswith(tuple(heads)))


def build(case, story, engine):
    media, captions, poster = (ROOT / case['film'][key] for key in ['src', 'captions', 'poster'])
    if 'narration' in story['shots'][0]:
        chapters = [re.findall(r'[^。！？]+[。！？]?', shot['narration']) for shot in story['shots']]
    else:
        chapters = [[story['lead']]] + [re.findall(r'[^。！？]+[。！？]?', part['text']) for part in case['overview']]
    if len(story['shots']) != len(chapters):
        raise ValueError(f'分镜不完整：{media.name}')
    if engine.sample_rate % FPS:
        raise ValueError('旁白采样率与视频帧率不匹配')
    with TemporaryDirectory() as work:
        folder = Path(work)
        sound, frames, cues, photo_intervals = bytearray(), ['ffconcat version 1.0'], ['WEBVTT\n'], []
        frame_count, rate = 0, engine.sample_rate
        for chapter, sentences in enumerate(chapters):
            chapter_start = len(sound) / (2 * rate)
            base = artboard(case, story, chapter)
            if chapter == 0:
                base.save(folder / 'poster.webp', quality=86, method=6)
            for sentence in sentences:
                for caption in caption_groups(sentence):
                    pcm = engine.speech(caption)
                    start = len(sound) / (2 * rate)
                    sound.extend(pcm)
                    end = len(sound) / (2 * rate)
                    cues.append(f'{stamp(start)} --> {stamp(end)}\n{caption}\n')
                    pause = 0.26 if caption.endswith(('。','！','？')) else 0.12
                    sound.extend(bytes(2 * round(rate * pause)))
                    sound.extend(bytes(-len(sound) % (2*rate//FPS)))
                    stop = len(sound) / (2 * rate)
                    frame = f'frame-{frame_count:02d}.png'
                    caption_frame(base, caption).save(folder / frame)
                    frames.extend([f"file '{frame}'", f'duration {stop-start:.3f}'])
                    frame_count += 1
            if story['shots'][chapter]['style'] == 'photo':
                photo_intervals.append((chapter_start, stop))
        frames.append(f"file '{frame}'")
        (folder / 'frames.txt').write_text('\n'.join(frames)+'\n', encoding='utf-8')
        (folder / 'captions.vtt').write_text('\n'.join(cues), encoding='utf-8')
        with wave.open(str(folder / 'voice.wav'), 'wb') as track:
            track.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
            track.writeframes(sound)
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0',
                        '-i', 'frames.txt', '-i', 'voice.wav', '-vf', picture_filter(photo_intervals),
                        '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'stillimage', '-crf', '23',
                        '-af', 'loudnorm=I=-19:TP=-1.5:LRA=8', '-ar', str(rate), '-c:a', 'aac', '-b:a', '80k',
                        '-metadata', f'title={case["title"]}', '-metadata', 'artist=知产研习庭', '-metadata', 'comment='+media_credits(story),
                        '-metadata:s:a:0', 'language=zho', '-movflags', '+faststart', '-t', f'{stop:.3f}', 'intro.mp4'], cwd=folder, check=True)
        for source, target in [('intro.mp4', media), ('captions.vtt', captions), ('poster.webp', poster)]:
            shutil.copyfile(folder / source, target)
        print(f'{media.name} · {stop:.1f} 秒 · {frame_count} 条字幕', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='用公开资料、普通话男声重新制作本地案件导读')
    parser.add_argument('--model', required=True, type=Path)
    parser.add_argument('--case', dest='slug', help='只制作指定案卷，例如 qiongyao')
    args = parser.parse_args()
    board = json.loads((ROOT / 'films/storyboard.json').read_text(encoding='utf-8'))
    local_cases = {Path(case['film']['src']).stem: case for case in load_cases() if case['film'].get('src')}
    if args.slug and args.slug not in local_cases:
        parser.error('可制作的本地导读：' + '、'.join(local_cases))
    engine = Narrator(args.model.resolve())
    for slug, case in local_cases.items():
        if not args.slug or args.slug == slug:
            build(case, board[slug], engine)
