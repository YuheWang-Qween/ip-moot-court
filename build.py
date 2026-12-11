import base64
import shutil
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def build():
    root = Path(__file__).resolve().parent
    output = root / 'dist'
    output.mkdir(exist_ok=True)
    page = (root / 'index.html').read_text(encoding='utf-8')
    styles = ('styles.css', 'responsive.css')
    scripts = ('case.js', 'case-library.js', 'engine.js', 'app.js')
    assets = {'courtroom.jpeg':'image/jpeg', 'evidence/judgment-excerpt.png':'image/png', 'evidence/cup-news.jpg':'image/jpeg'}
    for filename in styles:
        contents = (root / filename).read_text(encoding='utf-8')
        page = page.replace(f'<link rel="stylesheet" href="{filename}">', f'<style>\n{contents}\n</style>')
    includes = []
    for filename in scripts:
        page = page.replace(f'  <script src="{filename}" defer></script>\n','')
        contents = (root / filename).read_text(encoding='utf-8').replace('</script','<\\/script')
        includes.append(f'<script>\n{contents}\n</script>')
    page = page.replace('</body>','\n'.join(includes)+'\n</body>')
    for filename, mime in assets.items():
        encoded = base64.b64encode((root / filename).read_bytes()).decode('ascii')
        data_url = f'data:{mime};base64,{encoded}'
        page = page.replace(f'src="{filename}"',f'src="{data_url}"').replace(f"src:'{filename}'",f"src:'{data_url}'")
    standalone = output / '知识产权法模拟法庭.html'
    standalone.write_text(page,encoding='utf-8')
    with ZipFile(output / '知识产权法模拟法庭-网站发布包.zip','w',compression=ZIP_DEFLATED) as archive:
        archive.write(standalone,arcname='index.html')
    archive_path = output / '知识产权法模拟法庭-完整源码.zip'
    files = ['index.html', *styles, *scripts, *assets, 'evidence/SOURCES.md', 'serve.py', 'README.md', 'build.py']
    with ZipFile(archive_path,'w',compression=ZIP_DEFLATED) as archive:
        for filename in files: archive.write(root / filename,arcname=f'ip-moot-court/{filename}')
    shutil.copyfile(standalone,output / '知产研习庭.html')
    shutil.copyfile(archive_path,output / '知产研习庭-完整源码.zip')
    print(f'网页和完整源码：{output}')


if __name__ == '__main__':
    build()
