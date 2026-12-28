# Writes disk.js: the pictures of the raid summary image as text.
#
# When the site is opened from a folder, the browser doesn't let a page save an image that has pictures from files in it. The raid tab then takes them
# from disk.js instead. The live site never loads that file. Run this again after adding or changing a hero, a weapon or anything in raid/:
#   python disk.py        (needs Pillow: pip install pillow)
import base64, io, json
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
WIDE, HIGH = 326, 264          # what js/raid-image.js shows of a portrait, at its largest size

def portrait(path):
    im = Image.open(path).convert('RGB')
    high = im.width * HIGH / WIDE
    top = (im.height - high) * .2
    out = io.BytesIO()
    im.resize((WIDE, HIGH), Image.LANCZOS, box=(0, top, im.width, top + high)).save(out, 'WEBP', quality=74, method=6)
    return out.getvalue()

files = sorted([*HERE.glob('card/*.webp'), *HERE.glob('weapon/*.webp'), *HERE.glob('raid/*/*.webp')])
data = {'images/' + p.relative_to(HERE).as_posix(): 'data:image/webp;base64,' + base64.b64encode(portrait(p) if p.parent.name == 'card' else p.read_bytes()).decode() for p in files}
text = '/* Made by disk.py: the pictures of the raid summary image, for when the site is opened from a folder. */\nwindow.GT_DISK = ' + json.dumps(data, indent=0) + ';\n'
(HERE / 'disk.js').write_text(text, encoding='utf-8', newline='\n')
print(len(data), 'pictures,', round(len(text) / 1e6, 1), 'MB')
