import base64
import json
import re
import shutil
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def original_films(root):
    folder = root / 'films/originals'
    catalog = json.loads((folder / 'catalog.json').read_text(encoding='utf-8'))
    originals = {}
    for case_id, record in catalog.items():
        entry = {'title': record['title']}
        media = folder / record['file']
        if media.is_file() and media.stat().st_size:
            entry['src'] = media.relative_to(root).as_posix()
        originals[case_id] = entry
    return originals


def original_script(originals):
    return 'const COURT_ORIGINAL_FILMS = ' + json.dumps(originals, ensure_ascii=False, indent=2) + ';\n'


def embed_assets(root, page, assets):
    for filename, mime in assets.items():
        encoded = base64.b64encode((root / filename).read_bytes()).decode('ascii')
        data_url = f'data:{mime};base64,{encoded}'
        for quote in ('"', "'"):
            page = page.replace(f'{quote}{filename}{quote}', f'{quote}{data_url}{quote}')
    return page


def build():
    root = Path(__file__).resolve().parent
    output = root / 'dist'
    output.mkdir(exist_ok=True)
    page = (root / 'index.html').read_text(encoding='utf-8')
    styles = ('styles.css', 'responsive.css')
    cases = ('case.js', 'case-library.js')
    scripts = (*cases, 'films/captions.js', 'films/originals.js', 'engine.js', 'app.js')
    originals = original_films(root)
    original_assets = {entry['src']: 'video/mp4' for entry in originals.values() if 'src' in entry}
    (root / 'films/originals.js').write_text(original_script(originals), encoding='utf-8')
    case_text = '\n'.join((root / name).read_text(encoding='utf-8') for name in cases)
    film_files = sorted(set(re.findall(r'''['"](films/[^'"\n]+\.(?:mp4|webp|svg|vtt))['"]''', case_text)))
    caption_files = {name: (root / name).read_text(encoding='utf-8') for name in film_files if name.endswith('.vtt')}
    (root / 'films/captions.js').write_text('const COURT_FILM_CAPTIONS = ' + json.dumps(caption_files, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
    assets = {'courtroom.jpeg':'image/jpeg', 'evidence/judgment-excerpt.png':'image/png', 'evidence/cup-news.jpg':'image/jpeg', 'evidence/valeo-patent-figures.png':'image/png'}
    assets.update({path.relative_to(root).as_posix(): 'image/webp' for path in sorted((root / 'covers').glob('*.webp'))})
    for filename in styles:
        contents = (root / filename).read_text(encoding='utf-8')
        page = page.replace(f'<link rel="stylesheet" href="{filename}">', f'<style>\n{contents}\n</style>')
    includes = []
    for filename in scripts:
        page = page.replace(f'  <script src="{filename}" defer></script>\n','')
        contents = (root / filename).read_text(encoding='utf-8').replace('</script','<\\/script')
        includes.append(f'<script>\n{contents}\n</script>')
    page = page.replace('</body>','\n'.join(includes)+'\n</body>')
    media_types = {'.mp4':'video/mp4', '.webp':'image/webp', '.svg':'image/svg+xml'}
    assets.update({name: media_types[Path(name).suffix] for name in film_files if name not in caption_files})
    web_page = embed_assets(root, page, assets)
    standalone = output / '知识产权法模拟法庭.html'
    standalone.write_text(embed_assets(root, web_page, original_assets),encoding='utf-8')
    with ZipFile(output / '知识产权法模拟法庭-网站发布包.zip','w',compression=ZIP_DEFLATED) as archive:
        archive.writestr('index.html',web_page)
        archive.write(root / 'evidence/SOURCES.md',arcname='evidence/SOURCES.md')
        for filename in original_assets: archive.write(root / filename,arcname=filename)
    archive_path = output / '知识产权法模拟法庭-完整源码.zip'
    stills = [path.relative_to(root).as_posix() for path in sorted((root / 'films/stills').glob('*.webp'))]
    files = ['index.html', *styles, *scripts, *assets, *original_assets, *caption_files, *stills, 'films/originals/catalog.json', 'films/storyboard.json', 'films/CREDITS.md', 'films/previews/voice-everyday.mp3', 'evidence/SOURCES.md', 'serve.py', 'README.md', 'build.py', 'build_intros.py']
    with ZipFile(archive_path,'w',compression=ZIP_DEFLATED) as archive:
        for filename in dict.fromkeys(files): archive.write(root / filename,arcname=f'ip-moot-court/{filename}')
    shutil.copyfile(standalone,output / '知产研习庭.html')
    shutil.copyfile(archive_path,output / '知产研习庭-完整源码.zip')
    print(f'网页和完整源码：{output}')


if __name__ == '__main__':
    build()
